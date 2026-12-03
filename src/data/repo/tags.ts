import type { Db } from '@/data/db/types';
import type { Article, ArticlesPage, TagInfo, TagRef } from '@/data/api/types';
import { dataSource, type ArticleKind } from '@/data/source';
import type { Lang } from '@/i18n';
import { cacheGet, cacheSet } from './cache';
import { listArticles, queryPage } from './articles';
import type { ArticleSort } from './articleOrder';

/**
 * R-66 / R-69 (cloud_47, T5; InokSite 438 (6), 596 (1)): the tags. An item carries its tags `{id, slug, name}` (its own kind, the request
 * language); the app asks a tag BY ID (`tags/<id>` - a slug answers 404). A site link names a tag by kind + slug: the app knows the id from
 * every tag it has seen (items in memory, the saved copies, the kept tag answers) - unknown = null (the link opens in the browser).
 */
const KINDS: ArticleKind[] = ['publication', 'video', 'news'];
import { rememberTags, seenTags as seen, slugKey } from './tagSlugs';
export { rememberTags };
const rememberRelated = (t: TagInfo) => { seen.set(slugKey(t.kind, t.slug), t.id); for (const r of t.related) if (r.type === 'tag') seen.set(slugKey(r.kind, r.slug), r.id); };

/** a site link's tag -> its id: the memory, else the saved copies' tags, else the kept tag answers; null = never seen */
export async function tagIdOf(db: Db, kind: ArticleKind, slug: string): Promise<number | null> {
  const k = slugKey(kind, slug);
  if (seen.has(k)) return seen.get(k)!;
  for (const r of await db.query<{ json: string }>("SELECT json FROM article WHERE kind = ?", [kind])) rememberTags([JSON.parse(r.json) as Article]);
  if (!seen.has(k)) for (const r of await db.query<{ json: string }>("SELECT json FROM cache WHERE key LIKE 'tag:%'", [])) rememberRelated(JSON.parse(r.json) as TagInfo);
  return seen.get(k) ?? null;
}

const tagKey = (id: number, lang: Lang) => `tag:${id}:${lang}`;
/** the tag page's head: the server's (kept per id + language), offline the kept one; null = never received (the screen: the name only) */
export async function fetchTag(db: Db, id: number, lang: Lang): Promise<TagInfo | null> {
  try {
    const t = await dataSource().tag(id, lang);
    rememberRelated(t);
    await cacheSet(db, tagKey(id, lang), t);
    return t;
  } catch (e) {
    const kept = await cachedTag(db, id, lang);
    if (kept) return kept;
    throw e;
  }
}
export const cachedTag = async (db: Db, id: number, lang: Lang): Promise<TagInfo | null> => (await cacheGet<TagInfo>(db, tagKey(id, lang)))?.value ?? null;

/** the tag page's list (R-69: THE list request with `tag`; the order / paging as every list) */
export async function tagPage(db: Db, lang: Lang, id: number, sort: ArticleSort, cursor: string | null, signal?: AbortSignal): Promise<ArticlesPage> {
  const p = await queryPage(db, lang, { tag: id, ...(sort !== 'published' ? { sort } : {}) }, cursor, signal);
  rememberTags(p.items);
  return p;
}
/** offline: the saved items that carry the tag, newest first */
export async function savedTagged(db: Db, lang: Lang, id: number): Promise<Article[]> {
  return (await listArticles(db, lang, null)).filter((a) => a.tags?.some((t) => t.id === id));
}
/** the kind word of a tag page link (`/articles/<publications|video|news>/tag/<slug>/`) */
export const kindOfSection = (s: string): ArticleKind | null => (s === 'publications' ? 'publication' : s === 'video' ? 'video' : s === 'news' ? 'news' : null);
export const tagRefs = (a: Pick<Article, 'tags'>): TagRef[] => (Array.isArray(a.tags) ? a.tags.filter((t) => t && typeof t.id === 'number' && !!t.name) : []);
export { KINDS as TAG_KINDS };
