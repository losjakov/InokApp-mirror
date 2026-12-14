import type { Lang } from '@/i18n';
import type { NewQuote, Quote } from '@/data/repo/quotes';
import { chapterSiteUrl, refLabel } from '@/data/bible/refs';
import type { BibleBook, BibleManifest, TextKey, Verse } from '@/data/bible/types';
import { siteUrl } from '@/native/intents';
import { fragmentIn } from '@/components/quoteRange';

/**
 * cloud_49 T18 / T19: a chapter's verses (or a fragment of one) -> a quote: the COPY of the words with their stress marks (`text`, never the
 * plain form), the text's name as the reader shows it, the place «Мф. 5:4-5» (the manifest's label), the exact site link with `?r=` (+ `?lang=`
 * for ru / en, the 1.0.21 share rule) and the book-order key (book index · chapter · first verse).
 */
export const verseWords = (v: Verse): string => v.parts.map((p) => p.text).join(' ');
export function chapterQuote(m: BibleManifest, book: BibleBook, k: TextKey, ch: number, verses: Verse[], v1: number, v2: number, lang: Lang,
  fragment?: { text: string; from: number; to: number }): NewQuote | null {
  const vs = verses.filter((v) => v.v >= v1 && v.v <= v2);
  if (!vs.length) return null;
  const text = fragment?.text ?? vs.map(verseWords).join(' ');
  const pad = (n: number, w: number) => String(n).padStart(w, '0');
  return {
    anchor: { kind: 'scripture', text: k, book: book.code, slug: book.slug, ch, v1, v2, ...(fragment ? { from: fragment.from, to: fragment.to } : {}) },
    text, title: m.texts.find((x) => x.key === k)?.name ?? k, lang, textKey: k,
    place: refLabel(book, lang, ch, [[v1, v2]]),
    url: siteUrl(`${chapterSiteUrl(book.slug, ch)}?r=${v1}-${v2}`, lang),
    sort: `${pad(m.books.indexOf(book), 2)}${pad(ch, 3)}${pad(v1, 3)}`,
  };
}

/** A-248: one saved quote's mark in a verse - [from, to) of the verse's SHOWN words (parts joined by one space; to == from = ❝ only: the
 *  fragment's words are gone), `start` = ❝ before it (the quote's first word) */
export interface QMark { id: number; from: number; to: number; start: boolean }
/** this chapter's saved quotes by verse (the first text's): whole verses, or the fragment's words inside one verse (nearest its stored place) */
export function savedMarks(qs: Quote[], code: string, ch: number, k: TextKey, verses: Verse[], shown: (v: Verse) => string): Map<number, QMark[]> {
  const out = new Map<number, QMark[]>();
  const put = (v: number, m: QMark) => out.set(v, [...(out.get(v) ?? []), m]);
  for (const q of qs) {
    const a = q.anchor;
    if (a.kind !== 'scripture' || a.book !== code || a.ch !== ch || a.text !== k) continue;
    for (const v of verses) {
      if (v.v < a.v1 || v.v > a.v2) continue;
      const s = shown(v);
      if (a.v1 === a.v2 && a.from != null) { const r = fragmentIn(s, q.text, a.from); put(v.v, { id: q.id, from: r ? r[0] : 0, to: r ? r[1] : 0, start: true }); }
      else put(v.v, { id: q.id, from: 0, to: s.length, start: v.v === a.v1 });
    }
  }
  return out;
}

/** «2 вірші» / «2 стиха» / «2 verses» (the plural of the app's language) */
export const pickedRange = (picked: number[]): [number, number] | null => (picked.length ? [Math.min(...picked), Math.max(...picked)] : null);
