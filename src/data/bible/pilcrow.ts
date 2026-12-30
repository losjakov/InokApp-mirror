import type { Chapter, Part } from './types';

/**
 * A-316 (3) (cloud_54): the paragraph sign of the English text is never shown, as on inok.info (`.bv-pil`). In the pack it stands first in a verse
 * with ONE space after it, in `text` and `text_plain` alike: the two characters go where a chapter is read (`store.ts`), every span moves with its
 * words, `pilcrows` stays - the reader opens a paragraph by it. Pure.
 */
const PIL = '¶ ';
const partOf = (p: Part): Part => (!p.text.startsWith(PIL) ? p : { ...p, text: p.text.slice(PIL.length), text_plain: p.text_plain.startsWith(PIL) ? p.text_plain.slice(PIL.length) : p.text_plain,
  spans: p.spans.map(([k, a, b]) => [k, Math.max(0, a - PIL.length), Math.max(0, b - PIL.length)]) });
export function withoutPilcrows(c: Chapter): Chapter {
  if (!c.verses.some((v) => v.parts.some((p) => p.text.startsWith(PIL)))) return c;
  return { ...c, verses: c.verses.map((v) => ({ ...v, parts: v.parts.map(partOf) })) };
}
/** the words of a quote kept by 1.0.22 - 1.0.25: every sign out (a range of verses holds it in the middle too) */
export const noPil = (s: string): string => s.replaceAll(PIL, '');
