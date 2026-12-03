import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { serveFixtures } from './helpers';
import { dataSource } from '@/data/source';
import { ApiError } from '@/data/api/client';
import { _clearReadAlso, alsoBlocks, readAlso } from '@/data/repo/readAlso';

/** cloud_40 (A-130 1, contract R-54): «Читайте також» / «Дивіться також» - the kind, never itself, 3 / 4, the hour, no stored failure. */
describe('R-54: readAlso', () => {
  beforeEach(() => { serveFixtures(); _clearReadAlso(); });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  const H = Date.UTC(2026, 10, 17, 9, 0, 0);
  const item = (id: number, kind: 'publication' | 'video' | 'news') => ({ id, kind, title: `t${id}` }) as never;

  it('the fixtures answer like the server: the opened item\'s kind, never itself, 3 (news 4)', async () => {
    const pub = await readAlso({ id: 2868, kind: 'publication' }, 'uk', H);
    expect(pub.map((a) => a.kind)).toEqual(['publication', 'publication', 'publication']);
    expect(pub.map((a) => a.id)).not.toContain(2868);
    expect((await readAlso({ id: 2870, kind: 'news' }, 'uk', H)).map((a) => a.kind)).toEqual(['news', 'news', 'news', 'news']);
    expect((await readAlso({ id: 1892, kind: 'video' }, 'uk', H)).every((a) => a.kind === 'video' && a.id !== 1892)).toBe(true);
  });

  it('asked ONCE within the UTC hour (the site\'s set is the same for the hour), again after it; per language', async () => {
    vi.spyOn(dataSource(), 'similar').mockResolvedValue({ items: [] });
    const spy = vi.spyOn(dataSource(), 'related').mockResolvedValue({ items: [item(2, 'publication'), item(3, 'publication')] });
    await readAlso({ id: 1, kind: 'publication' }, 'uk', H + 5 * 60_000);
    await readAlso({ id: 1, kind: 'publication' }, 'uk', H + 59 * 60_000);
    expect(spy).toHaveBeenCalledTimes(1);
    await readAlso({ id: 1, kind: 'publication' }, 'ru', H + 59 * 60_000);
    expect(spy).toHaveBeenCalledTimes(2);
    await readAlso({ id: 1, kind: 'publication' }, 'uk', H + 60 * 60_000); // the next hour = another set
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('a failure is not kept (the next opening asks again); the answer is trimmed to the contract (itself, another kind, more than 3)', async () => {
    vi.spyOn(dataSource(), 'similar').mockRejectedValue(new ApiError(503, 'busy')); // R-74: no similar answer either = nothing shown
    const spy = vi.spyOn(dataSource(), 'related').mockRejectedValueOnce(new ApiError(503, 'busy'))
      .mockResolvedValueOnce({ items: [item(1, 'publication'), item(5, 'news'), item(2, 'publication'), item(3, 'publication'), item(4, 'publication')] });
    await expect(readAlso({ id: 1, kind: 'publication' }, 'uk', H)).rejects.toThrow();
    expect((await readAlso({ id: 1, kind: 'publication' }, 'uk', H)).map((a) => a.id)).toEqual([2, 3, 4]);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('the component: asked after the item is shown, absent offline / on error / empty / without the flag; the stars before it, comments after', () => {
    const view = readFileSync('src/components/ArticleView.tsx', 'utf8');
    const iRate = view.indexOf('<RatingLine'); const iAlso = view.indexOf('<ReadAlso a={a} />'); const iComm = view.indexOf('<CommentsBlock'); // cloud_47: the rating = RatingLine (R-70)
    expect(iRate).toBeGreaterThan(0); expect(iAlso).toBeGreaterThan(iRate); expect(iComm).toBeGreaterThan(iAlso);
    expect(view.indexOf("{a.kind === 'news' && <ReadAlso a={a} />}")).toBeGreaterThan(view.indexOf('<ShareFooter'));
    const c = readFileSync('src/components/ReadAlso.tsx', 'utf8');
    expect(c).toMatch(/articles_related === true/);
    expect(c).toMatch(/if \(!\(await online\(\)\)\) return;/);
    expect(c).toMatch(/if \(!items\.length\) return null;/);
    expect(c).toMatch(/<ArticleRow /); // a news item's rows = THE list row (A-15)
  });
});

// R-74 (cloud_47, T6): «Схожі матеріали» first, then «Читайте також» without the similar ids
describe('R-74: similar + related', () => {
  beforeEach(() => { serveFixtures(); _clearReadAlso(); });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  const H = Date.UTC(2026, 11, 3, 9, 0, 0);
  const it_ = (id: number, kind = 'publication') => ({ id, kind, title: `t${id}` }) as never;
  it('the live fixtures of the three kinds: similar 3 of the kind, related WITH with_similar=1 = the live answer', async () => {
    const rel = vi.spyOn(dataSource(), 'related');
    const p = await alsoBlocks({ id: 2869, kind: 'publication' }, 'uk', H);
    expect(p.similar.map((a) => a.id)).toEqual([1823, 1804, 2861]);
    expect(p.related.map((a) => a.id)).toEqual([2868, 2738, 1832]); // the pool's set (fixtures keep the live related_ws for 2871 only)
    expect(rel.mock.calls[0]).toEqual([2869, 'uk', true]);
    expect((await alsoBlocks({ id: 1892, kind: 'video' }, 'uk', H)).similar.map((a) => a.id)).toEqual([1777, 1682, 1896]);
    const n = await alsoBlocks({ id: 2871, kind: 'news' }, 'uk', H);
    expect(n.similar.map((a) => a.id)).toEqual([1809, 1813, 1853]);
    expect(n.related.map((a) => a.id)).toEqual([3576, 3583, 2915, 3635]);
  });
  it('similar failed -> related WITHOUT the parameter (1.0.19 request); similar only -> no related asked twice wrongly', async () => {
    vi.spyOn(dataSource(), 'similar').mockRejectedValueOnce(new ApiError(503, 'busy'));
    const rel = vi.spyOn(dataSource(), 'related').mockResolvedValueOnce({ items: [it_(2), it_(3)] });
    expect(await alsoBlocks({ id: 1, kind: 'publication' }, 'uk', H)).toEqual({ similar: [], related: [it_(2), it_(3)] });
    expect(rel.mock.calls[0]).toEqual([1, 'uk', false]);
  });
  it('an id never repeats between the blocks (the client filters too); an empty similar = no first block', async () => {
    vi.spyOn(dataSource(), 'similar').mockResolvedValueOnce({ items: [it_(5), it_(6), it_(1)] });
    vi.spyOn(dataSource(), 'related').mockResolvedValueOnce({ items: [it_(6), it_(7), it_(5), it_(8)] });
    expect(await alsoBlocks({ id: 1, kind: 'publication' }, 'uk', H)).toEqual({ similar: [it_(5), it_(6)], related: [it_(7), it_(8)] });
  });
  it('similar answered, related failed: the similar block alone, not kept for the hour', async () => {
    vi.spyOn(dataSource(), 'similar').mockResolvedValue({ items: [it_(5)] });
    const rel = vi.spyOn(dataSource(), 'related').mockRejectedValueOnce(new ApiError(503, 'busy')).mockResolvedValueOnce({ items: [it_(7)] });
    expect(await alsoBlocks({ id: 1, kind: 'publication' }, 'uk', H)).toEqual({ similar: [it_(5)], related: [] });
    expect(await alsoBlocks({ id: 1, kind: 'publication' }, 'uk', H)).toEqual({ similar: [it_(5)], related: [it_(7)] });
    expect(rel).toHaveBeenCalledTimes(2);
  });
});
