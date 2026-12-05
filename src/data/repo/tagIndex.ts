import type { Db } from '@/data/db/types';
import type { Article, ArticlesPage, ChronicleSummary, TagFacets, TagIndexItem } from '@/data/api/types';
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
/** «НОВЕ» on the «Теги» card of «Інші розділи» - THIS version only (A-193): delete the constant (and its use) in the next one */
export const TAGS_NEW_BADGE = true;

const indexKey = (lang: Lang, byName: boolean) => `tags:index:${lang}${byName ? ':name' : ''}`;
/** the kept index (shown at once); null = never received */
export const keptIndex = async (db: Db, lang: Lang, byName: boolean): Promise<TagIndexItem[] | null> =>
  (await cacheGet<TagIndexItem[]>(db, indexKey(lang, byName)))?.value ?? null;
/** the server's index, kept per language and order */
export async function fetchIndex(db: Db, lang: Lang, byName: boolean): Promise<TagIndexItem[]> {
  const items = (await dataSource().tagIndex(lang, byName)).items.filter((t) => t && typeof t.id === 'number' && !!t.name);
  await cacheSet(db, indexKey(lang, byName), items);
  return items;
}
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

const summaryKey = (lang: Lang) => `chron:summary:${lang}`;
/** R-72 `chronicle/summary` for the «Інші розділи» card: the server's, kept; offline the kept one; null = never received */
export async function chronicleSummary(db: Db, lang: Lang, online = true): Promise<ChronicleSummary | null> {
  if (online) {
    try {
      const s = await dataSource().chronicleSummary(lang);
      if (typeof s?.count === 'number' && typeof s.year === 'number') { await cacheSet(db, summaryKey(lang), s); return s; }
    } catch { /* the kept one */ }
  }
  return (await cacheGet<ChronicleSummary>(db, summaryKey(lang)))?.value ?? null;
}
