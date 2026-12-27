import type { Titla, TextKey } from './types';

/**
 * A-247 (cloud_50): THE Scripture search - pure (the worker, the main-thread fallback and the unit table `tests/fixtures/bsearch_cases.json`
 * use it; the site's twin InokSite T-1765 shares the table). Normalisation: lower case; Unicode NFD with the combining marks stripped (accents,
 * Greek breathings / iota subscript, Church Slavonic titla and superscripts) - except the letters that ARE letters (й ї ё keep their marks:
 * uk і / ї and г / ґ stay distinct, folded only in the typo tier); apostrophes ʼ ' ’ = one; cs / csg old letters folded to modern ones; Greek
 * ς -> σ. Words in any order (all must be in the verse); «…» / "…" = an exact phrase as typed; a word = all its FORMS by the text's
 * table (A-286, `forms_<text>`; a word the table lacks = itself), never the words that only begin alike; a word neither the text nor the table
 * holds goes to the typo tier (Damerau-Levenshtein 1 for 4-7 letters, 2 for 8+; at most 5 candidates, closest then most frequent) with the
 * words that begin with it (not finished yet). Words of 1-2 letters are ignored unless in quotes.
 * cloud_52 T8 (A-279, A-280): ONE row of words per text (`wordRow`: the word + its place in the text AS STORED) serves the index, the query,
 * the phrases and the marks; a Church Slavonic word under a titlo is read in full (the list `titla`, made by scripts/bible_titla.mjs); a phrase
 * = its words in a row, whatever signs stand between.
 */
const KEEP: Record<string, string> = { 'й': '\u0001', 'ї': '\u0002', 'ё': '\u0003', 'Й': '\u0001', 'Ї': '\u0002', 'Ё': '\u0003' };
const BACK: Record<string, string> = { '\u0001': 'й', '\u0002': 'ї', '\u0003': 'е' };
const MARKS = /[̀-ͯ҃-҉᷀-᷿ⷠ-ⷿ꙯-ꙿꚞꚟ҅҆\u00ad]/g; // + the soft hyphen: no sign of a word
const OLD: Record<string, string> = { 'ѣ': 'е', 'ѵ': 'и', 'ѡ': 'о', 'ѿ': 'от', 'ꙋ': 'у', 'ѹ': 'у', 'ѕ': 'з', 'ѯ': 'кс', 'ѱ': 'пс', 'ѳ': 'ф', 'ꙗ': 'я', 'ѧ': 'я', 'ѫ': 'у', 'є': 'е', 'ѻ': 'о', 'ꙁ': 'з', 'ѽ': 'о', 'ꙑ': 'ы', 'ᲂ': 'о' };
const OLD_I: Record<string, string> = { 'і': 'и', 'ї': 'и' }; // cs / csg only (uk keeps і / ї)
export const isOld = (k: TextKey): boolean => k === 'cs' || k === 'csg';

/** one char -> its normalized chars ('' = dropped) */
function normChar(ch: string, old: boolean): string {
  const lc = ch.toLowerCase();
  if (/['ʼ’‘`]/.test(lc)) return "'";
  if (lc === 'ς') return 'σ';
  let s = old ? (OLD[lc] ?? OLD_I[lc] ?? lc) : lc;
  if (old && (lc === 'й' || lc === 'ї')) return lc === 'ї' ? 'и' : 'й';
  if (KEEP[s]) return BACK[KEEP[s]];
  s = s.normalize('NFD').replace(MARKS, '').normalize('NFC');
  return old ? s.split('').map((c) => OLD[c] ?? OLD_I[c] ?? c).join('') : s;
}
const CLUSTER = /[^\p{M}]\p{M}*|\p{M}+/gu; // a letter with its marks AS STORED (the Church Slavonic pack is not NFC): the places are the raw text's own
/** the normalized text + for each of its chars the raw [start, end) of the letter it came from (the marks cover the original letters) */
export function normMapOf(raw: string, k: TextKey): { norm: string; at: number[]; end: number[] } {
  const old = isOld(k);
  let norm = ''; const at: number[] = []; const end: number[] = [];
  const add = (s: string, a: number, b: number) => { for (const c of s) { norm += c; at.push(a); end.push(b); } };
  let last = '';
  for (const m of raw.matchAll(CLUSTER)) {
    for (const ch of m[0].length > 1 ? m[0].normalize('NFC') : m[0]) {
      // the izhitsa with no kendema after а / е sounds «в» («Па́ѵелъ», «Са́ѵлъ», «є҆ѵⷢ҇лїе»), else «и» («є҆гѵ́петъ»)
      const n = old && /^ѵ$/i.test(ch) && /[ае]/.test(last) ? 'в' : normChar(ch, old);
      add(n, m.index!, m.index! + m[0].length);
      if (n) last = n[n.length - 1];
    }
  }
  if (!old) return { norm, at, end };
  // cs / csg: a word-final ъ is no letter of today's spelling («миръ» = «мир»), but it stays inside the word's mark
  let n2 = ''; const at2: number[] = [], end2: number[] = [];
  for (let j = 0; j < norm.length; j++) {
    if (norm[j] === 'ъ' && !/[\p{L}\p{N}]/u.test(norm[j + 1] ?? '')) { if (end2.length && end2[end2.length - 1] === at[j]) end2[end2.length - 1] = end[j]; continue; }
    n2 += norm[j]; at2.push(at[j]); end2.push(end[j]);
  }
  return { norm: n2, at: at2, end: end2 };
}
export const normalize = (s: string, k: TextKey): string => normMapOf(s, k).norm;
/** uk і / ї, г / ґ folded (the typo tier only) */
export const foldUk = (w: string): string => w.replace(/ї/g, 'і').replace(/ґ/g, 'г');

const WORD = /[\p{L}\p{N}]+(?:'[\p{L}]+)*/gu;
const TITLO = /[\u0483\u0487\u2de0-\u2dff]/; // the titlo, the pokrytie, the superscript letters
let FULL: Titla = {};
/** the table of the words under a titlo (`listOf(db, 'titla')`): given once to the page and once to the worker, before the first index */
export const setTitla = (t: Titla): void => { FULL = t; };
export interface RowWord { w: string; a: number; b: number }
/** THE words of a text in their row, each with its place [a, b) in the text as stored; under a titlo = the full word («бг҃ъ» = «бог») */
export function wordRow(raw: string, k: TextKey): RowWord[] {
  const { norm, at, end } = normMapOf(raw, k); const old = isOld(k);
  return [...norm.matchAll(WORD)].map((m) => {
    const a = at[m.index!], b = end[m.index! + m[0].length - 1];
    const w = old ? m[0].replace(/^оу/, 'у') : m[0];
    return { w: old && TITLO.test(raw.slice(a, b)) ? FULL[w] ?? w : w, a, b };
  });
}
const rowText = (raw: string, k: TextKey): string => wordRow(raw, k).map((x) => x.w).join(' ');
/** Damerau-Levenshtein (optimal string alignment) with an early stop above `max` */
export function dl(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let low = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      low = Math.min(low, d[i][j]);
    }
    if (low > max) return max + 1;
  }
  return d[a.length][b.length];
}

export interface SVerse { code: string; ch: number; v: number; raw: string }
/** `norm` = each verse's row of words, one space between */
export interface SIndex { key: TextKey; verses: SVerse[]; norm: string[]; vocab: Map<string, number>; inv: Map<string, number[]>; sorted: string[]; fam: Map<string, Set<string>> }
export function buildIndex(key: TextKey, verses: SVerse[], families: string[] = []): SIndex {
  const norm: string[] = []; const vocab = new Map<string, number>(); const inv = new Map<string, number[]>();
  verses.forEach((v, i) => {
    const row = wordRow(v.raw, key).map((x) => x.w); norm.push(row.join(' '));
    for (const w of new Set(row)) {
      vocab.set(w, (vocab.get(w) ?? 0) + 1);
      const l = inv.get(w); if (l) l.push(i); else inv.set(w, [i]);
    }
  });
  return { key, verses, norm, vocab, inv, sorted: [...vocab.keys()].sort(), fam: famOf(families, vocab) };
}

/** A-286: one line = one family: the text's words, then after `|` the forms a person may type that the text lacks. A word on either side -> the
 *  words of THIS text in every line that holds it */
function famOf(families: string[], vocab: Map<string, number>): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const line of families) {
    const [a, b] = line.split('|').map((x) => x.split(' ').filter(Boolean));
    const here = a.filter((w) => vocab.has(w));
    for (const w of [...a, ...(b ?? [])]) { const s = m.get(w); if (s) here.forEach((x) => s.add(x)); else m.set(w, new Set(here)); }
  }
  return m;
}

/** what was typed, or '' when it holds no letter and no digit (A-280: signs alone = no query) */
export const typedQuery = (q: string): string => (/[\p{L}\p{N}]/u.test(q) ? q.trim() : '');
export interface Query { words: string[]; phrases: string[]; ignoredOnly: boolean }
export function parseQuery(q: string, k: TextKey): Query {
  const phrases: string[] = [];
  const rest = q.replace(/[«"“„]([^«»"“”„]+)[»"”]/g, (_, p: string) => { const n = rowText(p, k); if (n) phrases.push(n); return ' '; });
  const all = wordRow(rest, k).map((x) => x.w);
  const words = [...new Set(all.filter((w) => w.length >= 3))];
  return { words, phrases, ignoredOnly: !words.length && !phrases.length && all.length > 0 };
}

/** a word the text or its table of forms holds; any other goes to the typo tier */
const knows = (idx: SIndex, w: string): boolean => idx.vocab.has(w) || idx.fam.has(w);
/** the vocabulary words a KNOWN query word matches: every form of it by the table; a word the table lacks (a renewed pack) = itself */
const forms = (idx: SIndex, w: string): string[] => [...new Set([...(idx.vocab.has(w) ? [w] : []), ...(idx.fam.get(w) ?? [])])];
/** the words that BEGIN with what was typed (a word not finished yet): a range of the sorted list */
function begins(idx: SIndex, w: string): string[] {
  const out: string[] = [];
  let lo = 0, hi = idx.sorted.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (idx.sorted[m] < w) lo = m + 1; else hi = m; }
  for (let i = lo; i < idx.sorted.length && idx.sorted[i].startsWith(w); i++) out.push(idx.sorted[i]);
  return out;
}
/** the typo tier's candidates of an UNKNOWN word: uk і/ї г/ґ folded equal (distance 0), else Damerau-Levenshtein 1 (4-7) / 2 (8+) */
export function similar(idx: SIndex, w: string, max = 5): string[] {
  const lim = w.length >= 8 ? 2 : w.length >= 4 ? 1 : 0;
  const f = foldUk(w);
  const c: { w: string; d: number; n: number }[] = [];
  for (const [x, n] of idx.vocab) {
    if (foldUk(x) === f && x !== w) { c.push({ w: x, d: 0, n }); continue; }
    if (!lim) continue;
    const d = dl(w, x, lim); if (d <= lim) c.push({ w: x, d, n });
  }
  return c.sort((a, b) => a.d - b.d || b.n - a.n).slice(0, max).map((x) => x.w);
}

/** a phrase = its words in a row (`SIndex.norm` = the row, one space between: a comma, a dash, a quote mark is nothing) */
const hasPhrase = (row: string, p: string): boolean => ` ${row} `.includes(` ${p} `);
function versesOf(idx: SIndex, sets: string[][], phrases: string[]): number[] {
  let ids: Set<number> | null = null;
  for (const set of sets) {
    const s = new Set<number>(); for (const w of set) for (const i of idx.inv.get(w) ?? []) s.add(i);
    ids = ids ? new Set([...(ids as Set<number>)].filter((i: number) => s.has(i))) : s;
    if (!ids.size) return [];
  }
  const base = ids ? [...ids] : idx.norm.map((_, i) => i);
  return base.filter((i) => phrases.every((p) => hasPhrase(idx.norm[i], p))).sort((a, b) => a - b);
}

export interface SearchResult { tier1: number[]; tier2: number[]; didYouMean: string | null; marks: string[]; similarMarks: string[]; ignoredOnly: boolean }
/** `allow` = the verse indexes of the chosen part (all / gospels / apostle); results in book order (the verses' order) */
export function search(idx: SIndex, q: string, allow?: (i: number) => boolean): SearchResult {
  const pq = parseQuery(q, idx.key);
  const none: SearchResult = { tier1: [], tier2: [], didYouMean: null, marks: [], similarMarks: [], ignoredOnly: pq.ignoredOnly };
  if (!pq.words.length && !pq.phrases.length) return none;
  const known = pq.words.filter((w) => knows(idx, w));
  const unknown = pq.words.filter((w) => !knows(idx, w));
  const keep = (xs: number[]) => (allow ? xs.filter(allow) : xs);
  const knownSets = known.map((w) => forms(idx, w));
  const tier1 = unknown.length ? [] : keep(versesOf(idx, knownSets, pq.phrases));
  const marks = [...knownSets.flat(), ...pq.phrases];
  let tier2: number[] = []; let did: string | null = null; let simMarks: string[] = [];
  if (tier1.length < 3) {
    const cands = new Map(unknown.map((w) => [w, similar(idx, w)] as const));
    const unkSets = unknown.map((w) => [...new Set([...(cands.get(w) ?? []), ...begins(idx, w)])]);
    if (unkSets.every((s) => s.length)) {
      const one = new Set(tier1);
      tier2 = keep(versesOf(idx, [...knownSets, ...unkSets], pq.phrases)).filter((i) => !one.has(i));
      simMarks = unkSets.flat();
    }
    if (!tier1.length && unknown.length && unknown.every((w) => (cands.get(w) ?? []).length)) {
      did = pq.words.map((w) => (cands.get(w)?.[0] ?? w)).join(' ');
    }
  }
  return { tier1, tier2, didYouMean: did, marks, similarMarks: simMarks, ignoredOnly: false };
}

/** the [from, to) ranges of the RAW verse to mark: each word of the verse whose normalized form is one of `words`, each phrase */
export function markRanges(raw: string, k: TextKey, words: string[], phrases: string[] = []): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const set = new Set(words); const ws = wordRow(raw, k);
  for (const x of ws) if (set.has(x.w)) out.push([x.a, x.b]);
  for (const p of phrases) {
    const pw = p.split(' ');
    for (let i = 0; i + pw.length <= ws.length; i++) if (pw.every((w, j) => ws[i + j].w === w)) out.push([ws[i].a, ws[i + pw.length - 1].b]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}
