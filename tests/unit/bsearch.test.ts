import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { buildIndex, dl, markRanges, normalize, search, type SIndex, type SVerse } from '@/data/bible/search';
import { setTitla } from '@/data/bible/search';
import type { TextKey } from '@/data/bible/types';

// A-247 (cloud_50): the shared case table (tests/fixtures/bsearch_cases.json, InokSite T-1765's twin) on the bundled packs. RED on b0245a59.
const T = JSON.parse(readFileSync('tests/fixtures/bsearch_cases.json', 'utf8')) as { cases: { text: TextKey; q: string; first?: string[]; did?: string; tier1?: number; tier1_min?: number; tier2_min?: number; ignored?: boolean; phrase_only?: string; same_as?: string }[] };
if (existsSync('fixtures/bible_titla.json.gz')) setTitla(JSON.parse(gunzipSync(readFileSync('fixtures/bible_titla.json.gz')).toString()) as Record<string, string>);
const packs = new Map<TextKey, SIndex>();
const idx = (k: TextKey): SIndex => {
  if (!packs.has(k)) {
    const p = JSON.parse(gunzipSync(readFileSync(`fixtures/bible_${k}.json.gz`)).toString()) as { books: Record<string, Record<string, { verses: { v: number; parts: { text: string }[] }[] }>> };
    const vs: SVerse[] = [];
    for (const [code, chs] of Object.entries(p.books)) for (const [c, ch] of Object.entries(chs)) for (const v of ch.verses) vs.push({ code, ch: Number(c), v: v.v, raw: v.parts.map((x) => x.text).join(' ') });
    packs.set(k, buildIndex(k, vs, (JSON.parse(gunzipSync(readFileSync(`fixtures/bible_forms_${k}.json.gz`)).toString()) as { families: string[] }).families));
  }
  return packs.get(k)!;
};
const lab = (x: SIndex, i: number) => `${x.verses[i].code} ${x.verses[i].ch}:${x.verses[i].v}`;
describe.skipIf(!existsSync('fixtures/bible_uk.json.gz'))('A-247 the case table', () => {
  for (const c of T.cases) {
    it(`${c.text} «${c.q}»`, () => {
      const x = idx(c.text); const r = search(x, c.q);
      if (c.ignored) { expect(r.ignoredOnly).toBe(true); expect(r.tier1.length + r.tier2.length).toBe(0); return; }
      const shown = (r.tier1.length ? r.tier1 : r.tier2).map((i) => lab(x, i));
      if (c.first) expect(shown.slice(0, c.first.length)).toEqual(c.first);
      if (c.tier1 != null) expect(r.tier1.length).toBe(c.tier1);
      if (c.tier1_min != null) expect(r.tier1.length).toBeGreaterThanOrEqual(c.tier1_min);
      if (c.tier2_min != null) expect(r.tier2.length).toBeGreaterThanOrEqual(c.tier2_min);
      if (c.did !== undefined) expect(r.didYouMean).toBe(c.did);
      if (c.phrase_only) for (const i of r.tier1) expect(x.norm[i]).toContain(c.phrase_only);
      if (c.same_as) expect(search(x, c.same_as).tier1).toEqual(r.tier1);
    });
  }
  it('exact results are never hidden by the typo tier (tier 1 first, tier 2 never repeats them)', () => {
    const x = idx('uk'); const r = search(x, 'Царство');
    expect(r.tier1.length).toBeGreaterThan(3); expect(r.tier2).toEqual([]);
  });
});
describe('A-247 normalisation and marks', () => {
  it('accents / titla / breathings stripped; й ї kept; cs old letters and the final ъ folded; ς = σ', () => {
    expect(normalize('Блаже́нні убо́гі', 'uk')).toBe('блаженні убогі');
    expect(normalize('їх й ґ', 'uk')).toBe('їх й ґ');
    expect(normalize('Бл҃же́ни ни́щїи дꙋ́хомъ: ꙗ҆́кѡ тѣ́хъ', 'cs')).toBe('блжени нищии духом: яко тех');
    expect(normalize('μακάριοι οἱ πτωχοὶ ἡμᾶς', 'grc')).toBe('μακαριοι οι πτωχοι ημασ');
  });
  it('Damerau-Levenshtein: a swap = 1', () => { expect(dl('блаженні', 'блаженін', 2)).toBe(1); expect(dl('вбогі', 'убогі', 1)).toBe(1); expect(dl('abc', 'xyz', 1)).toBe(2); });
  it('the marks cover the ORIGINAL letters (with their accents)', () => {
    const raw = 'Блаже́нні убо́гі ду́хом';
    const r = markRanges(raw, 'uk', ['убогі']);
    expect(r.map(([a, b]) => raw.slice(a, b))).toEqual(['убо́гі']);
  });
});
