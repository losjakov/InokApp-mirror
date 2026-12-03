import type { Article } from '@/data/api/types';
import type { Lang } from '@/i18n';
import { dataSource } from '@/data/source';

/**
 * R-54 (A-130) + R-74 (cloud_47, T6; InokSite 576 (2)-(3)): the two blocks under ONE opened item - «Схожі матеріали» (the site's similar set)
 * and «Читайте також» / «Дивіться також» (its random set). Order of requests: `similar` first; it answered (200, even empty) -> `related`
 * WITH `with_similar=1` (the server leaves the similar ids out); it did not -> `related` without the parameter (the 1.0.19 request). The
 * client never repeats an id between the two blocks either. The site's sets are the same within a UTC hour: kept in memory until the hour
 * ends; a failure is not kept. Never stored on the device: offline there is no block (A-130).
 */
const HOUR = 3_600_000;
export const READ_ALSO_MAX: Record<Article['kind'], number> = { publication: 3, video: 3, news: 4 };
export const SIMILAR_MAX = 3;
export interface AlsoBlocks { similar: Article[]; related: Article[] }
const kept = new Map<string, { until: number; blocks: AlsoBlocks }>();
/** Test seam. */
export const _clearReadAlso = (): void => kept.clear();

/** the contract's own promise, kept here too: the opened item's kind, never itself, never an id already shown above, at most `max` */
const trim = (items: Article[] | undefined, a: Pick<Article, 'id' | 'kind'>, max: number, skip: ReadonlySet<number> = new Set()): Article[] =>
  (items ?? []).filter((x) => x && x.id !== a.id && x.kind === a.kind && !skip.has(x.id)).slice(0, max);

export async function alsoBlocks(a: Pick<Article, 'id' | 'kind'>, lang: Lang, now = Date.now()): Promise<AlsoBlocks> {
  const k = `${a.id}|${lang}`;
  const c = kept.get(k);
  if (c && now < c.until) return c.blocks;
  const sim = await dataSource().similar(a.id, lang).then((r) => trim(r.items, a, SIMILAR_MAX), () => null);
  const rel = await dataSource().related(a.id, lang, sim !== null).then((r) => trim(r.items, a, READ_ALSO_MAX[a.kind], new Set((sim ?? []).map((x) => x.id))), (e) => {
    if (sim === null) throw e; // nothing answered: nothing kept, no block
    return null;
  });
  const blocks = { similar: sim ?? [], related: rel ?? [] };
  if (sim !== null && rel !== null) kept.set(k, { until: (Math.floor(now / HOUR) + 1) * HOUR, blocks }); // a half answer is asked again next time
  return blocks;
}
/** R-54: «Читайте також» alone (the second block) */
export const readAlso = async (a: Pick<Article, 'id' | 'kind'>, lang: Lang, now = Date.now()): Promise<Article[]> => (await alsoBlocks(a, lang, now)).related;
