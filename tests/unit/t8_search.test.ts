import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { buildIndex, markRanges, parseQuery, search, typedQuery, setTitla, wordRow, type SIndex, type SVerse } from '@/data/bible/search';
import type { TextKey } from '@/data/bible/types';
import { highlightRanges } from '@/data/search/highlight';
import { normalize, tokens } from '@/data/search/normalize';
import { matchesQuery, queryText } from '@/data/repo/articles';

// cloud_52 T8 (A-279, A-280). RED on v1.0.24: the marks one place off in the Church Slavonic text, a phrase stopped by a comma, «Павел» not found.
const gz = <T>(f: string): T => (existsSync(f) ? JSON.parse(gunzipSync(readFileSync(f)).toString()) as T : {} as T);
const TITLA = gz<Record<string, string>>('fixtures/bible_titla.json.gz'); setTitla(TITLA);
const families = (k: TextKey) => gz<{ families: string[] }>(`fixtures/bible_forms_${k}.json.gz`).families;
const MAN = existsSync('fixtures/bible_manifest.json') ? JSON.parse(readFileSync('fixtures/bible_manifest.json', 'utf8')) as { texts: { key: string; version: string }[] } : { texts: [] };
type Pack = { books: Record<string, Record<string, { verses: { v: number; parts: { text: string; text_plain?: string }[] }[] }>> };
const packs = new Map<TextKey, SIndex>();
const idx = (k: TextKey): SIndex => {
  if (!packs.has(k)) {
    const p = JSON.parse(gunzipSync(readFileSync(`fixtures/bible_${k}.json.gz`)).toString()) as Pack; const vs: SVerse[] = [];
    for (const [code, chs] of Object.entries(p.books)) for (const [c, ch] of Object.entries(chs)) for (const v of ch.verses)
      vs.push({ code, ch: Number(c), v: v.v, raw: v.parts.map((x) => (k === 'uk' ? x.text_plain ?? x.text : x.text)).join(' ') });
    packs.set(k, buildIndex(k, vs, families(k)));
  }
  return packs.get(k)!;
};
const lab = (x: SIndex, i: number) => `${x.verses[i].code} ${x.verses[i].ch}:${x.verses[i].v}`;
const lit = (raw: string, k: TextKey, q: string) => { const p = parseQuery(q, k); return markRanges(raw, k, p.words, p.phrases).map(([a, b]) => raw.slice(a, b)); };
const LETTER = /[\p{L}\p{N}\p{M}]/u;

describe.skipIf(!existsSync('fixtures/bible_uk.json.gz'))('A-279 the search of the Scripture', () => {
  for (const k of ['cs', 'csg', 'uk', 'ru', 'en', 'grc'] as TextKey[]) it(`${k}: every word is lit whole and alone, every two neighbours are found as a phrase`, () => {
    const bad: string[] = []; let words = 0;
    for (const v of idx(k).verses) {
      const row = wordRow(v.raw, k); const key = ([a, b]: [number, number]) => `${a}-${b}`;
      const one = new Set(markRanges(v.raw, k, row.map((x) => x.w)).map(key)); // the words alone
      const two = new Set(markRanges(v.raw, k, [], row.slice(1).map((x, i) => `${row[i].w} ${x.w}`)).map(key)); // two in a row
      if (one.size !== row.length || two.size !== Math.max(0, row.length - 1)) bad.push(`${v.code} ${v.ch}:${v.v} ${row.length} words, ${one.size} lit, ${two.size} pairs`);
      row.forEach((x, i) => {
        words++;
        const back = wordRow(v.raw.slice(x.a, x.b), k);
        if (!one.has(key([x.a, x.b])) || back.length !== 1 || back[0].w !== x.w || LETTER.test(v.raw[x.a - 1] ?? ' ') || LETTER.test(v.raw[x.b] ?? ' ')) bad.push(`${v.code} ${v.ch}:${v.v} «${x.w}»`);
        const next = row[i + 1];
        if (next && !two.has(key([x.a, next.b]))) bad.push(`${v.code} ${v.ch}:${v.v} «${x.w} ${next.w}»`);
      });
    }
    expect(words).toBeGreaterThan(100_000);
    expect(bad.slice(0, 10)).toEqual([]);
  });
  it('Hebrews 13 «вам» in Church Slavonic: verses 17 and 19 (and 7, 22), the word itself', () => {
    const x = idx('cs'); const r = search(x, '«Вам»'); // in quotes: the word as typed (A-286: without them = every form, «вас», «вы»)
    const here = r.tier1.map((i) => x.verses[i]).filter((v) => v.code === 'Hebr' && v.ch === 13);
    expect(here.map((v) => v.v)).toEqual([7, 17, 19, 22]);
    for (const v of here) for (const m of lit(v.raw, 'cs', '«вам»')) expect(wordRow(m, 'cs').map((w) => w.w)).toEqual(['вам']);
  });
  it('«Христос» in Hebrews 13: six places over the Slavonic and the Russian text', () => {
    let n = 0;
    for (const k of ['cs', 'ru'] as TextKey[]) for (const v of idx(k).verses) if (v.code === 'Hebr' && v.ch === 13) {
      const r = search(idx(k), 'Христос'); n += markRanges(v.raw, k, r.marks).length;
    }
    expect(n).toBe(6);
  });
  it('signs between the words of a phrase are nothing', () => {
    const ru = idx('ru'); const f = (q: string) => search(ru, q).tier1.map((i) => lab(ru, i));
    expect(f('«покорны, ибо»')).toHaveLength(1);
    expect(f('«покорны ибо»')).toEqual(f('«покорны, ибо»'));
    expect(f('«В начале было Слово, и Слово было у Бога»')).toEqual(['Jn 1:1']);
    expect(f('«В начале было Слово и Слово было у Бога»')).toEqual(['Jn 1:1']);
  });
  it('names under a titlo or with an izhitsa: found by today\'s spelling as in the civil print', () => {
    for (const q of ['Павел', 'Савл', 'Евангелие', 'Бог', 'Господь']) {
      const a = search(idx('cs'), q).tier1.length, b = search(idx('csg'), q).tier1.length;
      expect(a, q).toBeGreaterThan(0); expect(Math.abs(a - b), `${q}: cs ${a}, csg ${b}`).toBeLessThanOrEqual(Math.ceil(b * 0.02));
    }
  });
  it('every word under a titlo is in the table (the ones it lacks stay as printed)', () => {
    const lack = new Set<string>();
    for (const v of idx('cs').verses) for (const x of wordRow(v.raw, 'cs')) if (/[\u0483\u0487\u2de0-\u2dff]/.test(v.raw.slice(x.a, x.b)) && !Object.values(TITLA).includes(x.w)) lack.add(x.w);
    expect([...lack].sort()).toMatchInlineSnapshot(`[]`);
  });
  // A-286 (T9). The numbers = BACKLOG S1, measured by CD on the packs of 27.12.2026 (T-1889); RED on v1.0.24 (the stem rule): «Бог» 285, «вера» 456
  const COUNT: [TextKey, string, number][] = [['ru', 'Бог', 785], ['ru', 'спасти', 81], ['ru', 'Кана', 4], ['ru', 'вера', 230], ['ru', 'любовь', 109], ['uk', 'любов', 113], ['uk', 'Бог', 878],
    ['cs', 'павел', 154], ['cs', 'сердце', 150], ['cs', 'христос', 439], ['cs', 'бог', 762], ['grc', 'πιστις', 229], ['en', 'love', 198]];
  for (const [k, q, n] of COUNT) it(`${k} «${q}»: ${n} verses, in all its forms`, () => { const r = search(idx(k), q); expect(r.tier1).toHaveLength(n); expect(r.tier2).toEqual([]); });
  it('any form of a word finds the same verses; a typed dictionary form the text lacks is known; no stranger with the same beginning', () => {
    const f = (k: TextKey, q: string) => search(idx(k), q).tier1;
    expect(f('ru', 'любви')).toEqual(f('ru', 'любовью')); expect(f('uk', 'ісус').length).toBeGreaterThan(500); expect(f('uk', 'ісус')).toEqual(f('uk', 'Іісус'));
    const ya = search(idx('uk'), 'якір'); expect(ya.marks.every((w) => w.startsWith('якор') || w.startsWith('якір')), ya.marks.join()).toBe(true); expect(ya.tier1.length).toBeLessThan(10);
    expect(search(idx('ru'), 'вера').marks.some((w) => w.startsWith('верб'))).toBe(false);
    for (const q of ['павел', 'христос', 'бог']) expect(Math.abs(f('cs', q).length - f('csg', q).length), `${q}: ${f('cs', q).length} / ${f('csg', q).length}`).toBeLessThanOrEqual(3);
  });
  it('a word not finished: the words that begin with it, whole as typed; a typo: the similar words; a phrase: as typed, no forms', () => {
    const r = search(idx('ru'), 'благовеств'); expect(r.tier1).toEqual([]); expect(r.similarMarks.length).toBeGreaterThan(3); const all = [...idx('ru').vocab.keys()].filter((w) => w.startsWith('благовеств')); expect(all.length).toBeGreaterThan(10); expect(r.similarMarks).toEqual(expect.arrayContaining(all));
    expect(search(idx('ru'), 'апостал').similarMarks).toContain('апостол');
    const ph = search(idx('ru'), '«в вере»'); expect(ph.tier1.every((i) => ` ${idx('ru').norm[i]} `.includes(' в вере '))).toBe(true);
  });
  it('every word of a text is in its table (or finds itself)', () => {
    for (const k of ['ru', 'en', 'grc', 'uk', 'cs', 'csg'] as TextKey[]) {
      const x = idx(k); const lost = [...x.vocab.keys()].filter((w) => !x.fam.has(w));
      const same = gz<{ pack_sha256: string }>(`fixtures/bible_forms_${k}.json.gz`).pack_sha256 === MAN.texts.find((t) => t.key === k)!.version;
      if (same) expect(lost, k).toEqual([]); else expect(lost.length, `${k}: ${lost.join()}`).toBeLessThan(x.vocab.size / 200); // the text and its table of different days (A-289 HOW 5): the site mended words since
      for (const w of lost) expect(search(x, w).tier1.length, w).toBeGreaterThan(0);
    }
  });
  it('signs alone are no query', () => {
    for (const q of ['—', ' «», ', '...', '']) expect(typedQuery(q)).toBe('');
    expect(typedQuery(' а, б ')).toBe('а, б');
  });
});

describe('A-280 the signs in the other searches', () => {
  const lines = readFileSync('tests/fixtures/search_fold_cases.txt', 'utf8').split('\n');
  it('the site\'s table: the same words of a text (our own fold of letters over both sides)', () => {
    let n = 0;
    for (const l of lines) {
      const m = /^ok {2}("(?:[^"\\]|\\.)*") -> ("(?:[^"\\]|\\.)*")/.exec(l); if (!m) continue;
      const [a, b] = [JSON.parse(m[1]) as string, JSON.parse(m[2]) as string]; n++;
      expect(normalize(a), l).toBe(normalize(b));
    }
    expect(n).toBe(39);
  });
  it('the site\'s table: the places lit', () => {
    let n = 0;
    for (const l of lines) {
      const m = /^ok {2}lit ("(?:[^"\\]|\\.)*") (.*) (\[.*\])\s*$/.exec(l); if (!m) continue;
      n++; const text = JSON.parse(m[1]) as string;
      expect(highlightRanges(text, m[2]).map(([a, b]) => text.slice(a, b)), l).toEqual(JSON.parse(m[3]));
    }
    expect(n).toBe(8);
  });
  it('«я монах» finds and lights «Я — монах»; signs alone = the whole list', () => {
    expect(matchesQuery({ title: 'Я — монах', subtitle: null }, 'я монах')).toBe(true);
    expect(highlightRanges('Я — монах', 'я монах')).toEqual([[0, 9]]);
    for (const q of ['—', '«»', ' , . ', 'а —']) expect(queryText(q)).toBe('');
    expect(tokens('— «»')).toEqual([]);
  });
});
