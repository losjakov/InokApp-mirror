import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { chapterStops, stepStop, stopsIn } from '@/data/bible/find';
import { buildIndex, search, type SVerse } from '@/data/bible/search';
import type { Part, TextKey } from '@/data/bible/types';
import { partText } from '@/data/bible/refs';

type Pack = { books: Record<string, Record<string, { verses: Array<{ v: number; supplied?: boolean; parts: Part[] }> }>> };
const pack = (k: string) => JSON.parse(gunzipSync(readFileSync(`fixtures/bible_${k}.json.gz`)).toString('utf8')) as Pack;
/** as the app reads a text for its search (scriptureSearch.ts versesOf): the shown words of each part */
const versesOf = (k: TextKey): SVerse[] => Object.entries(pack(k).books).flatMap(([code, chs]) => Object.entries(chs).flatMap(([ch, c]) =>
  c.verses.filter((v) => !v.supplied).map((v) => ({ code, ch: Number(ch), v: v.v, raw: v.parts.map((p) => partText(p, k, false)).join(' ') }))));
/** the chapter's find as the page runs it: the engine over the whole text, this chapter's hits, their word forms drawn as stops */
const find = (k: TextKey, q: string, code: string, ch: number) => {
  const vs = versesOf(k); const idx = buildIndex(k, vs); const r = search(idx, q);
  const mine = (a: number[]) => a.filter((i) => vs[i].code === code && vs[i].ch === ch);
  const t1 = mine(r.tier1), t2 = mine(r.tier2);
  const ws = t1.length ? r.marks : t2.length ? r.similarMarks : [];
  const rows = vs.filter((v) => v.code === code && v.ch === ch).map((v) => ({ v: v.v, texts: [{ k, text: v.raw }] }));
  return { ...chapterStops(rows, new Map([[k, { words: ws.filter((w) => !w.includes(' ')), phrases: ws.filter((w) => w.includes(' ')) }]])), similar: !t1.length && t2.length > 0 };
};

describe('A-259 the find in a chapter', () => {
  it('neighbouring words of one phrase = one stop; others apart', () => {
    expect(stopsIn('бо тих є Царство Небесне. І Царство', 'uk', { words: ['царство', 'небесне'], phrases: [] })).toEqual([[9, 24], [28, 35]]);
  });
  it('the typo «блажены» (ru): the similar words of Mt 5 are the stops (9 verses)', () => {
    const f = find('ru', 'блажены', 'Mt', 5);
    expect(f.similar).toBe(true);
    expect(f.n).toBe(9);
  });
  it('a quoted phrase is one stop per place', () => {
    const f = find('ru', '"Царство Небесное"', 'Mt', 5);
    expect(f.n).toBeGreaterThanOrEqual(2);
    for (const m of f.at.get('ru')!.values()) for (const s of m) expect(s.to - s.from).toBeGreaterThanOrEqual('Царство Небесное'.length);
  });
  it('cs typed in plain letters (no ъ, no ꙋ) and grc without accents find', () => {
    expect(find('cs', 'духом', 'Mt', 5).n).toBeGreaterThan(0);
    expect(find('grc', 'μακαριοι', 'Mt', 5).n).toBe(9);
  });
  it('both texts: stops in the verses\' order, the first text then the second', () => {
    const rows = [{ v: 1, texts: [{ k: 'uk' as TextKey, text: 'світло і світло' }, { k: 'ru' as TextKey, text: 'свет' }] }, { v: 2, texts: [{ k: 'uk' as TextKey, text: 'світло' }, null] }];
    const r = chapterStops(rows, new Map([['uk', { words: ['світло'], phrases: [] }], ['ru', { words: ['свет'], phrases: [] }]]));
    expect(r.n).toBe(4);
    expect(r.at.get('uk')!.get(1)!.map((s) => s.id)).toEqual([0, 1]);
    expect(r.at.get('ru')!.get(1)!.map((s) => s.id)).toEqual([2]);
    expect(r.at.get('uk')!.get(2)!.map((s) => s.id)).toEqual([3]);
  });
  it('︿ ﹀ wrap round', () => {
    expect([stepStop(8, 9, 1), stepStop(0, 9, -1), stepStop(0, 0, 1)]).toEqual([0, 8, 0]);
  });
});
