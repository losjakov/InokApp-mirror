import type { Db } from '@/data/db/types';
import type { Article, ArticlesPage, NewsTheme, TagFacets, TagIndexItem, TagRef } from '@/data/api/types';
import { dataSource, tagFacetsQuery, type ArticleKind } from '@/data/source';
import type { Lang } from '@/i18n';
import { inPeriod, type Period } from '@/data/period';
import { cacheGet, cacheSet } from './cache';
import { listArticles, queryPage } from './articles';
import { rememberTags } from './tagSlugs';
import type { ArticleSort } from './articleOrder';

/**
 * R-77 (cloud_48, A-193 / A-201): the «Теги» picker and result. A tag is the site's tag of ONE section; several tags = the items carrying ALL
 * of them, so a choice never spans two sections (the API answers 400) - the first chosen chip fixes the section.
 */
export const TAGS_MAX = 20; // the API's limit of `tags=`
const indexKey = (lang: Lang, byName: boolean) => `tags:index:${lang}${byName ? ':name' : ''}`;
/** the kept index (shown at once); null = never received */
export const keptIndex = async (db: Db, lang: Lang, byName: boolean): Promise<TagIndexItem[] | null> =>
  (await cacheGet<TagIndexItem[]>(db, indexKey(lang, byName)))?.value ?? null;
/** the server's index, kept per language and order */
export async function fetchIndex(db: Db, lang: Lang, byName: boolean): Promise<TagIndexItem[]> {
  const ans = await dataSource().tagIndex(lang, byName);
  const items = ans.items.filter((t) => t && typeof t.id === 'number' && !!t.name);
  await cacheSet(db, indexKey(lang, byName), items);
  const themes = validThemes(ans.themes);
  if (themes) await cacheSet(db, themesKey(lang), themes); // R-79: kept beside the index (an old server without `themes` keeps the last ones)
  return items;
}

/** R-79 (cloud_49 T5, A-213 ... A-215): the news themes (site order), kept per language from the `tags` answer; null = never received */
const themesKey = (lang: Lang) => `tags:themes:${lang}`;
const validThemes = (v: unknown): NewsTheme[] | null => (Array.isArray(v)
  ? v.filter((x): x is NewsTheme => !!x && typeof x.code === 'string' && typeof x.name === 'string' && typeof x.count === 'number' && x.count > 0 && typeof x.site_url === 'string')
  : null);
export const keptThemes = async (db: Db, lang: Lang): Promise<NewsTheme[] | null> => (await cacheGet<NewsTheme[]>(db, themesKey(lang)))?.value ?? null;
/** A-215 / A-213: news tags grouped by theme in the site's order (each group keeps the given order); a tag without a known theme = the last
 *  group, `theme` null (printed without a heading); empty groups dropped */
export function byTheme<T extends { theme?: string | null }>(items: readonly T[], themes: readonly NewsTheme[] | null): { theme: NewsTheme | null; items: T[] }[] {
  const known = themes ?? [];
  const groups: { theme: NewsTheme | null; items: T[] }[] = known.map((th) => ({ theme: th, items: items.filter((x) => x.theme === th.code) }));
  groups.push({ theme: null, items: items.filter((x) => !known.some((th) => th.code === x.theme)) });
  return groups.filter((g) => g.items.length > 0);
}
/** A-214: an item's themes = the themes of its tags (derived, nobody sets them), in the site's order */
export const itemThemes = (tags: readonly Pick<TagRef, 'theme'>[], themes: readonly NewsTheme[] | null): NewsTheme[] =>
  (themes ?? []).filter((th) => tags.some((t) => t.theme === th.code));
/** «А–Я» without the server's answer: the app language's alphabet (`Intl.Collator`) */
export const byName = (items: TagIndexItem[], lang: Lang): TagIndexItem[] => {
  const c = new Intl.Collator(lang, { sensitivity: 'base' });
  return [...items].sort((a, b) => c.compare(a.name, b.name));
};

/** the facets of a choice (+ period); `signal` aborts the previous one - ONE request per change of the choice, never one per chip */
export const fetchFacets = (lang: Lang, ids: number[], p?: Pick<Period, 'start' | 'end'>, signal?: AbortSignal): Promise<TagFacets> =>
  dataSource().tagFacets(tagFacetsQuery(lang, ids, p?.start, p?.end), signal);

/** the state of a chip in the picker (A-193 (3), A-201 (1)) */
export type ChipState = 'chosen' | 'free' | 'other' | 'zero' | 'cap';
export function chipState(tag: Pick<TagIndexItem, 'id' | 'kind'>, chosen: readonly TagIndexItem[], facets: TagFacets | null): ChipState {
  if (chosen.some((c) => c.id === tag.id)) return 'chosen';
  if (chosen.length === 0) return 'free';
  if (tag.kind !== chosen[0].kind) return 'other';
  if (chosen.length >= TAGS_MAX) return 'cap';
  const f = facets?.tags.find((x) => x.id === tag.id);
  return f && f.count === 0 ? 'zero' : 'free'; // facets not answered (offline, error): nothing extra is greyed
}
/** the count a not-chosen chip shows: the facets' (the choice + this tag), else its own index count */
export const chipCount = (tag: TagIndexItem, chosen: readonly TagIndexItem[], facets: TagFacets | null): number =>
  (chosen.length && !chosen.some((c) => c.id === tag.id) ? facets?.tags.find((x) => x.id === tag.id)?.count : undefined) ?? tag.count;

/** the result's list: `articles?tags=` (+ period, sort) - THE list request; pages only on «Показати більше» (a page is heavy) */
export async function taggedPage(db: Db, lang: Lang, ids: number[], p: Pick<Period, 'start' | 'end'>, sort: ArticleSort, cursor: string | null, signal?: AbortSignal): Promise<ArticlesPage> {
  const page = await queryPage(db, lang, { tags: ids, start: p.start, end: p.end, ...(sort !== 'published' ? { sort } : {}) }, cursor, signal);
  rememberTags(page.items);
  return page;
}
/** offline: the saved items that carry ALL the ids and fall into the period (the Kyiv day), newest first */
export async function savedTaggedAll(db: Db, lang: Lang, ids: readonly number[], p: Pick<Period, 'start' | 'end'> = { start: null, end: null }): Promise<Article[]> {
  return (await listArticles(db, lang, null)).filter((a) => ids.every((id) => a.tags?.some((t) => t.id === id)) && inPeriod(a.published_at, p));
}

/** «Поділитися» of the result (A-201 (2)): ONE tag = its site page; SEVERAL = only the selection's own page (`tags/facets` `site_url`, R-78) */
export function shareOf(ids: readonly number[], oneTagUrl: string | null | undefined, facets: TagFacets | null): string | null {
  if (ids.length === 1) return oneTagUrl || null;
  return ids.length > 1 && typeof facets?.site_url === 'string' && facets.site_url ? facets.site_url : null;
}

/** the kind of a result (all chosen tags share it) - the count line's word, the sort rule (news: no rating order) */
export const kindOfChoice = (chosen: readonly Pick<TagIndexItem, 'kind'>[]): ArticleKind =>
  (['publication', 'video', 'news'].includes(chosen[0]?.kind ?? '') ? chosen[0].kind : 'publication') as ArticleKind;

