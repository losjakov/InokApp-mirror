import { describe, expect, it, vi, afterEach } from 'vitest';
import { articleOrder, keptScore, ratingScore, sortArticles } from '@/data/repo/articleOrder';
import { fetchQuery, keptPrior, localQuery, parseArticles } from '@/data/repo/articles';
import { dataSource } from '@/data/source';
import { freshDb, serveFixtures } from './helpers';
import type { Article } from '@/data/api/types';

// A-179 / R-64 (cloud_46): the rating order with confidence - the SAME five examples as the site's unit (InokSite ruling 424)
const C = { mean: 4.84, weight: 5 };
const it_ = (id: number, value: number, count: number) => ({ id, kind: 'publication', title: `t${id}`, published_at: '2026-11-01T00:00:00Z', rating: { value, count }, views: 0 }) as never;
const FIVE = [it_(5, 4.8, 6), it_(4, 5.0, 1), it_(3, 5.0, 2), it_(2, 4.9, 20), it_(1, 5.0, 21)];
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('rating with confidence (A-179)', () => {
  it('the site\'s five at C 4.84: 21x5.0 (4.969) > 20x4.9 (4.888) > 2x5.0 (4.886) > 1x5.0 (4.867) > 6x4.8 (4.818)', () => {
    expect(sortArticles(FIVE, 'rating', C).map((a: { id: number }) => a.id)).toEqual([1, 2, 3, 4, 5]);
    expect([[5, 21], [4.9, 20], [5, 2], [5, 1], [4.8, 6]].map(([value, count]) => Math.round(ratingScore({ value, count }, C) * 1000) / 1000))
      .toEqual([4.969, 4.888, 4.886, 4.867, 4.818]);
  });
  it('no prior ever received = the old rule (value as shown, then count) - never a client guess', () => {
    expect(sortArticles(FIVE, 'rating').map((a: { id: number }) => a.id)).toEqual([1, 3, 4, 2, 5]);
    expect(articleOrder('rating', null)).not.toBeNull();
  });
  it('the answer\'s `rating_prior` is parsed (R-64); an old answer without it parses as before; a broken one is ignored', () => {
    expect(parseArticles({ items: [], next: null, rating_prior: { mean: 4.8367, weight: 5 } }).rating_prior).toEqual({ mean: 4.8367, weight: 5 });
    expect(parseArticles({ items: [], next: null })).toEqual({ items: [], next: null });
    expect(parseArticles({ items: [], next: null, rating_prior: { mean: 'x', weight: 5 } }).rating_prior).toBeUndefined();
  });
  it('the C received is kept per language; OFFLINE = online for the same data and C', async () => {
    serveFixtures();
    const { db } = await freshDb();
    expect(await keptPrior(db, 'uk')).toBeNull();
    const online = await fetchQuery(db, 'uk', null, '', 'rating', null);
    expect(online.rating_prior?.weight).toBe(5);
    const kept = await keptPrior(db, 'uk');
    expect(kept).toEqual(online.rating_prior);
    // the whole rated list (all pages) from the server vs the phone's own order of the same items with the kept C
    const all = [...online.items]; let next = online.next;
    while (next) { const p = await fetchQuery(db, 'uk', null, '', 'rating', next); all.push(...p.items); next = p.next; }
    const shuffled = [...all].reverse();
    const ratedIds = (xs: typeof all) => xs.filter((a) => (a.rating?.count ?? 0) > 0).map((a) => a.id); // the unrated: full ties keep the list's own order
    expect(ratedIds(localQuery(shuffled, '', 'rating', kept))).toEqual(ratedIds(all));
    expect(ratedIds(all).length).toBeGreaterThan(3);
    vi.spyOn(dataSource(), 'articles').mockRejectedValue(new TypeError('offline'));
    expect(await keptPrior(db, 'uk'), 'offline: the last C received').toEqual(online.rating_prior);
  });
});

// R-67 (cloud_47, T4): the OFFLINE «за рейтингом» by the kept votes `rating_sort`; the shown stars stay `rating`
describe('rating order by the kept votes (R-67)', () => {
  const P = { mean: 4.868, weight: 20 }; // the live prior of 26.11 15:41 (any value works: always as sent)
  const k = (id: number, value: number, count: number, rs: { avg: number; count: number } | null | undefined, views = 0) =>
    ({ id, kind: 'publication', title: `t${id}`, published_at: '2026-11-01T00:00:00Z', rating: { value, count }, views, ...(rs !== undefined ? { rating_sort: rs } : {}) }) as Article;
  const ids = (xs: { id: number }[]) => xs.map((a) => a.id);
  it('the contract\'s case: 2869 (4.8 shown, 20 votes incl. a «1» -> 19 kept, 5.0) BEFORE 1821 (4.8 shown, 4 votes, 4.75 kept); R-64 on the shown value put 1821 first', () => {
    const a2869 = k(2869, 4.8, 20, { avg: 5, count: 19 }), a1821 = k(1821, 4.8, 4, { avg: 4.75, count: 4 });
    expect(ids(sortArticles([a1821, a2869], 'rating', P))).toEqual([2869, 1821]);
    expect(ids(sortArticles([k(2869, 4.8, 20, undefined), k(1821, 4.8, 4, undefined)], 'rating', P)), 'the old copies (no rating_sort) = R-64').toEqual([1821, 2869]);
  });
  it('`rating_sort` null = unrated for the order (after every rated item, by views) - even with shown stars', () => {
    expect(ids(sortArticles([k(1, 5, 3, null, 900), k(2, 3, 1, { avg: 3, count: 1 }, 0)], 'rating', P))).toEqual([2, 1]);
  });
  it('the kept sum rebuilt as round(avg x count); no prior = the kept average itself', () => {
    expect(keptScore({ avg: 4.888899999999, count: 9 }, null)).toBeCloseTo(44 / 9, 10);
    expect(keptScore({ avg: 4.75, count: 4 }, P)).toBeCloseTo((19 + 20 * 4.868) / 24, 10);
    expect(ids(sortArticles([k(1, 4.9, 9, { avg: 4.888899999, count: 9 }), k(2, 4.9, 9, { avg: 4.8889, count: 9 }, 5)], 'rating', null)), 'equal sums: the views').toEqual([2, 1]);
  });
  it('ties between two R-67 items: kept count, views, then the list\'s order (no date key)', () => {
    const a = { ...k(1, 5, 2, { avg: 5, count: 2 }, 3), published_at: '2026-01-01T00:00:00Z' }, b = { ...k(2, 5, 2, { avg: 5, count: 2 }, 3), published_at: '2026-12-01T00:00:00Z' };
    expect(ids(sortArticles([a, b], 'rating', P))).toEqual([1, 2]);
    expect(ids(sortArticles([b, a], 'rating', P))).toEqual([2, 1]);
  });
  it('the site\'s five (A-179 set) still in order when they carry rating_sort equal to their shown votes', () => {
    const five = (FIVE as Article[]).map((a) => ({ ...a, rating_sort: { avg: a.rating!.value, count: a.rating!.count } }));
    expect(ids(sortArticles(five, 'rating', C))).toEqual([1, 2, 3, 4, 5]);
  });
  it('the cache keeps `rating_sort` (the item\'s own json)', async () => {
    const { db } = await freshDb();
    const { storeArticles, listArticles } = await import('@/data/repo/articles');
    await storeArticles(db, 'uk', [{ ...k(7, 4.8, 20, { avg: 5, count: 19 }), published_at: '2026-11-02T00:00:00Z', site_url: 'x' }]);
    expect((await listArticles(db, 'uk')).find((a) => a.id === 7)?.rating_sort).toEqual({ avg: 5, count: 19 });
  });
});
