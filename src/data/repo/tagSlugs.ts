import type { Article } from '@/data/api/types';

/** R-66 (cloud_47, T5): THE in-memory map «kind + slug -> tag id» of every tag the app has seen - fed by EVERY parsed answer of items
 *  (articles.ts `parseArticles`, one item, a tag answer's related); a site tag link is resolved by it (tags.ts `tagIdOf`). */
export const seenTags = new Map<string, number>();
export const slugKey = (kind: string, slug: string): string => `${kind}|${slug.toLowerCase()}`;
export function rememberTags(items: Pick<Article, 'kind' | 'tags'>[]): void {
  for (const a of items) for (const t of Array.isArray(a.tags) ? a.tags : []) if (t && typeof t.id === 'number' && t.slug) seenTags.set(slugKey(a.kind, t.slug), t.id);
}
