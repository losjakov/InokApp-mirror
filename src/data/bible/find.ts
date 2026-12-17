import { markRanges } from './search';
import type { TextKey } from './types';

/**
 * cloud_51 T8 (A-259): the find in a chapter - THE search engine (`search.ts`: its found word forms / phrases), drawn on the verses shown.
 * A STOP = one found place: neighbouring found words with only spaces / punctuation between them (one phrase) are one stop.
 * Stops run in the verses' order; in a verse the first text, then the second.
 */
export interface FindWords { words: string[]; phrases: string[] }
export interface FindStop { from: number; to: number; id: number }

/** the [from, to) found places of one shown verse text, neighbours joined */
export function stopsIn(text: string, k: TextKey, w: FindWords): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [a, b] of markRanges(text, k, w.words, w.phrases)) {
    const last = out[out.length - 1];
    if (last && (a <= last[1] || !/[\p{L}\p{N}]/u.test(text.slice(last[1], a)))) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** every stop of the chapter, numbered in reading order: per text key, per verse */
export function chapterStops(rows: Array<{ v: number; texts: Array<{ k: TextKey; text: string } | null> }>, words: Map<TextKey, FindWords>):
  { at: Map<TextKey, Map<number, FindStop[]>>; n: number } {
  const at = new Map<TextKey, Map<number, FindStop[]>>();
  let n = 0;
  for (const r of rows) for (const x of r.texts) {
    const w = x && words.get(x.k);
    if (!x || !w) continue;
    const ss = stopsIn(x.text, x.k, w).map(([from, to]) => ({ from, to, id: n++ }));
    if (!ss.length) continue;
    if (!at.has(x.k)) at.set(x.k, new Map());
    at.get(x.k)!.set(r.v, ss);
  }
  return { at, n };
}

/** ︿ / ﹀ / Enter: the next stop, round the end */
export const stepStop = (cur: number, n: number, d: 1 | -1): number => (n ? (cur + d + n) % n : 0);
