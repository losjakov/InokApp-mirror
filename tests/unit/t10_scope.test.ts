import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hitsIn } from '@/components/bible/SearchScope';
import { parallelsOf } from '@/components/bible/Parallels';
import { vkey } from '@/data/bible/refs';
import type { BibleManifest, Parallels, Place } from '@/data/bible/types';
import type { SearchResult, SVerse } from '@/data/bible/search';

/** cloud_52 T10 (A-285, A-287): a place's number = its verses in the one answer; the picked verses' places, each once */
const read = (f: string) => JSON.parse(gunzipSync(readFileSync(new URL(`../../fixtures/${f}`, import.meta.url))).toString('utf8'));
const M = JSON.parse(readFileSync(new URL('../../fixtures/bible_manifest.json', import.meta.url), 'utf8')) as BibleManifest;
const P = read('bible_parallels.json.gz') as Parallels;
const v = (code: string, ch: number, n: number) => ({ code, ch, v: n, raw: '' }) as SVerse;
const verses = [v('Mt', 5, 3), v('Mt', 6, 1), v('Lk', 1, 1), v('Rom', 1, 1), v('Apok', 1, 1)];
const r = (tier1: number[], tier2: number[] = []) => ({ tier1, tier2, didYouMean: null, marks: [], similarMarks: [], ignoredOnly: false }) as SearchResult;

describe('the numbers of the rows «Мова» / «Де»', () => {
  it('chapter, book, Gospels, Apostle, all - Revelation stands in «all» alone', () => {
    const f = { r: r([0, 1, 2, 3, 4]), verses };
    expect([hitsIn(f, { k: 'chapter', code: 'Mt', ch: 5 }, M.books), hitsIn(f, { k: 'book', code: 'Mt' }, M.books), hitsIn(f, { k: 'gospels' }, M.books), hitsIn(f, { k: 'apostle' }, M.books), hitsIn(f, { k: 'all' }, M.books)])
      .toEqual([[0], [0, 1], [0, 1, 2], [3], [0, 1, 2, 3, 4]]);
  });
  it('none exact anywhere = the similar ones; exact ones somewhere = a place without them is 0', () => {
    expect(hitsIn({ r: r([], [2]), verses }, { k: 'book', code: 'Lk' }, M.books)).toEqual([2]);
    expect(hitsIn({ r: r([3], [2]), verses }, { k: 'book', code: 'Lk' }, M.books)).toEqual([]);
  });
});
describe('the parallel places', () => {
  it('one verse = its rows of the table; none = none; two verses = the union, each place once', () => {
    expect(parallelsOf(P, 'Mt', [vkey(14, 19)]).map((x) => x.length)).toEqual([3, 6]);
    expect(parallelsOf(null, 'Mt', [vkey(14, 19)])).toEqual([[], []]);
    const both = parallelsOf(P, 'Mt', [vkey(14, 19), vkey(14, 20)]);
    for (const g of both) expect(new Set(g.map((x: Place) => x.join('.'))).size).toBe(g.length);
    const sum = [19, 20].reduce((a, n) => a + parallelsOf(P, 'Mt', [vkey(14, n)]).flat().length, 0);
    expect(both.flat().length).toBeLessThan(sum);
  });
  it('every place of the table has words in all six texts: the row\'s number is the list\'s', () => {
    const all = [...new Map(Object.values(P.places).flat(2).map((x) => [(x as unknown as Place).join('.'), x as unknown as Place])).values()];
    for (const k of ['uk', 'ru', 'en', 'cs', 'csg', 'grc']) {
      const b = (read(`bible_${k}.json.gz`) as { books: Record<string, Record<string, { verses: { v: number; parts: unknown[] }[] }>> }).books;
      const lost = all.filter(([c, c1, v1, c2, v2]) => { for (let ch = c1; ch <= c2; ch++) if (b[c]?.[ch]?.verses.some((x) => x.parts.length && vkey(ch, x.v) >= vkey(c1, v1) && vkey(ch, x.v) <= vkey(c2, v2))) return false; return true; });
      expect([k, lost.length]).toEqual([k, 0]);
    }
  });
});
