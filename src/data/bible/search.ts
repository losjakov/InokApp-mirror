import type { TextKey } from './types';

/**
 * A-247 (cloud_50): THE Scripture search - pure (the worker, the main-thread fallback and the unit table `tests/fixtures/bsearch_cases.json`
 * use it; the site's twin InokSite T-1765 shares the table). Normalisation: lower case; Unicode NFD with the combining marks stripped (accents,
 * Greek breathings / iota subscript, Church Slavonic titla and superscripts) - except the letters that ARE letters (й ї ё keep their marks:
 * uk і / ї and г / ґ stay distinct, folded only in the typo tier); apostrophes ʼ ' ’ = one; cs / csg old letters folded to modern ones; Greek
 * ς -> σ. Words in any order (all must be in the verse); «…» / "…" = an exact phrase; a word of 4+ letters also matches the words that start
 * with its stem (minus its last 1-2 letters) - only for a word the texts know; an unknown word goes to the typo tier (Damerau-Levenshtein 1
 * for 4-7 letters, 2 for 8+; at most 5 candidates, closest then most frequent). Words of 1-2 letters are ignored unless in quotes.
 */
const KEEP: Record<string, string> = { 'й': '\u0001', 'ї': '\u0002', 'ё': '\u0003', 'Й': '\u0001', 'Ї': '\u0002', 'Ё': '\u0003' };
const BACK: Record<string, string> = { '\u0001': 'й', '\u0002': 'ї', '\u0003': 'е' };
const MARKS = /[̀-ͯ҃-҉᷀-᷿ⷠ-ⷿ꙯-ꙿꚞꚟ҅҆]/g;
const OLD: Record<string, string> = { 'ѣ': 'е', 'ѵ': 'и', 'ѡ': 'о', 'ѿ': 'от', 'ꙋ': 'у', 'ѹ': 'у', 'ѕ': 'з', 'ѯ': 'кс', 'ѱ': 'пс', 'ѳ': 'ф', 'ꙗ': 'я', 'ѧ': 'я', 'ѫ': 'у', 'є': 'е', 'ѻ': 'о', 'ꙁ': 'з', 'ѽ': 'о', 'ꙑ': 'ы' };
const OLD_I: Record<string, string> = { 'і': 'и', 'ї': 'и' }; // cs / csg only (uk keeps і / ї)
export const isOld = (k: TextKey): boolean => k === 'cs' || k === 'csg';

/** one char -> its normalized chars ('' = dropped) */
function normChar(ch: string, old: boolean): string {
  const lc = ch.toLowerCase();
  if (/['ʼ’`]/.test(lc)) return "'";
  if (lc === 'ς') return 'σ';
  let s = old ? (OLD[lc] ?? OLD_I[lc] ?? lc) : lc;
  if (old && (lc === 'й' || lc === 'ї')) return lc === 'ї' ? 'и' : 'й';
  if (KEEP[s]) return BACK[KEEP[s]];
  s = s.normalize('NFD').replace(MARKS, '').normalize('NFC');
  return old ? s.split('').map((c) => OLD[c] ?? OLD_I[c] ?? c).join('') : s;
}
/** the normalized text + for each of its chars the index of the raw char it came from (the marks cover the original letters) */
export function normMapOf(raw: string, k: TextKey): { norm: string; at: number[] } {
  const old = isOld(k);
  let norm = ''; const at: number[] = [];
  const chars = Array.from(raw.normalize('NFC'));
  let i = 0;
  for (const ch of chars) {
    const n = normChar(ch, old);
    for (const c of n) { norm += c; at.push(i); }
    i += ch.length;
  }
  if (!old) return { norm, at };
  // cs / csg: a word-final ъ is no letter of today's spelling («миръ» = «мир»)
  let n2 = ''; const at2: number[] = [];
  for (let j = 0; j < norm.length; j++) {
    if (norm[j] === 'ъ' && !/[\p{L}\p{N}]/u.test(norm[j + 1] ?? '')) continue;
    n2 += norm[j]; at2.push(at[j]);
  }
  return { norm: n2, at: at2 };
}
export const normalize = (s: string, k: TextKey): string => normMapOf(s, k).norm;
/** uk і / ї, г / ґ folded (the typo tier only) */
export const foldUk = (w: string): string => w.replace(/ї/g, 'і').replace(/ґ/g, 'г');

const WORD = /[\p{L}\p{N}]+(?:'[\p{L}]+)*/gu;
export const wordsOf = (norm: string): string[] => norm.match(WORD) ?? [];
export const stemOf = (w: string): string | null => (w.length >= 4 ? w.slice(0, w.length >= 6 ? -2 : -1) : null);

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
export interface SIndex { key: TextKey; verses: SVerse[]; norm: string[]; vocab: Map<string, number>; inv: Map<string, number[]>; sorted: string[] }
export function buildIndex(key: TextKey, verses: SVerse[]): SIndex {
  const norm: string[] = []; const vocab = new Map<string, number>(); const inv = new Map<string, number[]>();
  verses.forEach((v, i) => {
    const n = normalize(v.raw, key); norm.push(n);
    for (const w of new Set(wordsOf(n))) {
      vocab.set(w, (vocab.get(w) ?? 0) + 1);
      const l = inv.get(w); if (l) l.push(i); else inv.set(w, [i]);
    }
  });
  return { key, verses, norm, vocab, inv, sorted: [...vocab.keys()].sort() };
}

export interface Query { words: string[]; phrases: string[]; ignoredOnly: boolean }
export function parseQuery(q: string, k: TextKey): Query {
  const phrases: string[] = [];
  const rest = q.replace(/[«"“„]([^«»"“”„]+)[»"”]/g, (_, p: string) => { const n = wordsOf(normalize(p, k)).join(' '); if (n) phrases.push(n); return ' '; });
  const all = wordsOf(normalize(rest, k));
  const words = [...new Set(all.filter((w) => w.length >= 3))];
  return { words, phrases, ignoredOnly: !words.length && !phrases.length && all.length > 0 };
}

/** the vocabulary words a KNOWN query word matches: itself + the words starting with its stem (sorted-list range scan) */
function forms(idx: SIndex, w: string): string[] {
  const st = stemOf(w);
  if (!st) return idx.vocab.has(w) ? [w] : [];
  const out: string[] = [];
  let lo = 0, hi = idx.sorted.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (idx.sorted[m] < st) lo = m + 1; else hi = m; }
  for (let i = lo; i < idx.sorted.length && idx.sorted[i].startsWith(st); i++) out.push(idx.sorted[i]);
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

const hasPhrase = (norm: string, p: string): boolean => {
  let at = norm.indexOf(p);
  while (at >= 0) {
    const pre = norm[at - 1], post = norm[at + p.length];
    if ((!pre || !/[\p{L}\p{N}]/u.test(pre)) && (!post || !/[\p{L}\p{N}]/u.test(post))) return true;
    at = norm.indexOf(p, at + 1);
  }
  return false;
};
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
  const known = pq.words.filter((w) => idx.vocab.has(w));
  const unknown = pq.words.filter((w) => !idx.vocab.has(w));
  const keep = (xs: number[]) => (allow ? xs.filter(allow) : xs);
  const knownSets = known.map((w) => forms(idx, w));
  const tier1 = unknown.length ? [] : keep(versesOf(idx, knownSets, pq.phrases));
  const marks = [...knownSets.flat(), ...pq.phrases];
  let tier2: number[] = []; let did: string | null = null; let simMarks: string[] = [];
  if (tier1.length < 3) {
    const cands = new Map(unknown.map((w) => [w, similar(idx, w)] as const));
    const unkSets = unknown.map((w) => { const st = stemOf(w); const pre = st ? idx.sorted.filter((x) => x.startsWith(st)) : []; return [...new Set([...(cands.get(w) ?? []), ...pre])]; });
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
  const { norm, at } = normMapOf(raw, k);
  const out: Array<[number, number]> = [];
  const rawEnd = (ni: number) => { let e = at[ni] + 1; while (e < raw.length && /[̀-ͯ҃-҉ⷠ-ⷿ꙯-ꙿ]/.test(raw[e])) e++; return e; };
  const set = new Set(words);
  for (const m of norm.matchAll(WORD)) if (set.has(m[0])) out.push([at[m.index!], rawEnd(m.index! + m[0].length - 1)]);
  for (const p of phrases) { let i = norm.indexOf(p); while (i >= 0) { out.push([at[i], rawEnd(i + p.length - 1)]); i = norm.indexOf(p, i + 1); } }
  return out.sort((a, b) => a[0] - b[0]);
}
