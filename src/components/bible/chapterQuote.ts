import type { Lang } from '@/i18n';
import type { NewQuote, Quote } from '@/data/repo/quotes';
import { chapterSiteUrl, refLabel } from '@/data/bible/refs';
import type { BibleBook, BibleManifest, TextKey, Verse } from '@/data/bible/types';
import { siteUrl } from '@/native/intents';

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

/** this chapter's saved quotes by verse (the ❝ mark sits on a quote's FIRST verse; the soft ground on all of its verses) */
export function savedVerses(qs: Quote[], code: string, ch: number, k: TextKey): Map<number, { id: number; first: boolean }> {
  const out = new Map<number, { id: number; first: boolean }>();
  for (const q of qs) {
    const a = q.anchor;
    if (a.kind !== 'scripture' || a.book !== code || a.ch !== ch || a.text !== k) continue;
    for (let v = a.v1; v <= a.v2; v++) if (!out.has(v) || v === a.v1) out.set(v, { id: q.id, first: v === a.v1 || out.get(v)?.first === true });
  }
  return out;
}

/** «2 вірші» / «2 стиха» / «2 verses» (the plural of the app's language) */
export const pickedRange = (picked: number[]): [number, number] | null => (picked.length ? [Math.min(...picked), Math.max(...picked)] : null);
