import type { Lang, Translate } from '@/i18n';
import { SITE_URL } from '@/data/api/client';
import type { BibleBook, BibleManifest, Part, TextKey } from './types';

/**
 * cloud_49 T8 / T11: the reader's addresses - the SITE's forms (contract R-81: a chapter's `site_url` = /bible/<slug>/<ch>/, `?r=<v1>-<v2>` =
 * the reading block, InokSite 780) are the app's routes too: /bible, /bible/<slug>, /bible/<slug>/<ch>[?r=][&lang=].
 */
export const BIBLE_ROOT = '/bible';
export const bookPath = (slug: string): string => `${BIBLE_ROOT}/${slug}`;
export const chapterPath = (slug: string, ch: number, r?: string | null): string => `${BIBLE_ROOT}/${slug}/${ch}${r ? `?r=${r}` : ''}`;

/**
 * cloud_52 T4 (A-275): a reading may stand in two or more chapters, so inside the reader a verse is named by chapter AND verse in ONE number, its
 * KEY (`chapter * 1000 + verse`; the longest chapter has 80): ranges, picked verses, quotes' marks, ribbons, found places, the place - all compare
 * keys, never the verse alone. The page's elements carry both (`data-ch`, `data-v`), `keyAt` reads them.
 */
export const vkey = (ch: number, v: number): number => ch * 1000 + v;
export const chOf = (key: number): number => Math.floor(key / 1000);
export const vOf = (key: number): number => key % 1000;
export const keyAt = (el: HTMLElement): number => vkey(Number(el.dataset.ch), Number(el.dataset.v));
export const keyCss = (key: number): string => `[data-ch="${chOf(key)}"][data-v="${vOf(key)}"]`;

/** one part of a reading: from chapter, verse to chapter, verse */
export type Part4 = [c1: number, v1: number, c2: number, v2: number];
/**
 * `?r=` -> the parts of a reading = the SITE's one grammar (S7 (3)): parts by «,»; a part = `[c:]v[-[c:]v]`; a part without a chapter stands in the
 * chapter where the part before it ENDED (the first: the address's `ch`). «28-29», «37-22:8», «38-42,11:27-28», «8-7:5,47-60». Backward / else = null
 */
export function parseR(r: string | null | undefined, ch: number): Part4[] | null {
  if (!r) return null;
  const out: Part4[] = [];
  let c = ch;
  for (const part of r.split(',')) {
    const m = /^\s*(?:(\d{1,3}):)?(\d{1,3})(?:\s*[-–]\s*(?:(\d{1,3}):)?(\d{1,3}))?\s*$/.exec(part);
    if (!m) return null;
    const c1 = m[1] ? Number(m[1]) : c, v1 = Number(m[2]), c2 = m[3] ? Number(m[3]) : c1, v2 = m[4] ? Number(m[4]) : v1;
    if (c1 < 1 || v1 < 1 || vkey(c2, v2) < vkey(c1, v1)) return null;
    out.push([c1, v1, c2, v2]); c = c2;
  }
  return out;
}
/** the chapters a reading touches, in order: those of each part, never those BETWEEN two parts (Mt 10:32-33,37-38,19:27-30 = 10 and 19) */
export const chaptersIn = (rs: Part4[]): number[] =>
  [...new Set(rs.flatMap(([c1, , c2]) => Array.from({ length: c2 - c1 + 1 }, (_, i) => c1 + i)))].sort((a, b) => a - b);
/** A-292 (3): the page's address + the kept place -> the state that opens it at the verse: only a chapter the page really shows, else nothing */
export function placeState(address: string, p: { slug: string; ch: number; v: number }): { v?: number; c?: number } {
  const m = /^\/bible\/([^/?]+)\/(\d+)(?:\?(.*))?$/.exec(address);
  if (!m || m[1] !== p.slug) return {};
  const ch = Number(m[2]);
  const rs = parseR(new URLSearchParams(m[3] ?? '').get('r'), ch);
  return (rs ? chaptersIn(rs) : [ch]).includes(p.ch) ? { v: p.v, c: p.ch } : {};
}
export const inRanges = (key: number, rs: Part4[] | null): boolean => !!rs && rs.some(([c1, v1, c2, v2]) => key >= vkey(c1, v1) && key <= vkey(c2, v2));
/** A-243: what a book is CALLED on the chapter screen (header, line, arrows, reading block) = `names[lang].label` (en: SBL, from the
 *  site); `long` only for the Scripture list and as the accessible name of every short one - never typed */
export const bookLabel = (book: BibleBook, lang: Lang): string => book.names[lang].label;
export const bookLong = (book: BibleBook, lang: Lang): string => book.names[lang].long;
/** «Мф. 11:28-29» (766: the manifest's label, never typed) */
export const refLabel = (book: BibleBook, lang: Lang, ch: number, rs?: [number, number][] | null): string =>
  (rs ? partsLabel(book, lang, rs.map(([a, b]): Part4 => [ch, a, ch, b])) : `${bookLabel(book, lang)} ${ch}`);
/** a reading as the calendar prints it: «Лк. 21:37-22:8», «Лк. 10:38-42,11:27-28» - a chapter is said where it changes */
export function partsLabel(book: BibleBook, lang: Lang, rs: Part4[]): string {
  let c = 0;
  return `${bookLabel(book, lang)} ${rs.map(([c1, v1, c2, v2]) => {
    const from = `${c1 === c ? '' : `${c1}:`}${v1}`; c = c2;
    return c1 === c2 ? (v1 === v2 ? from : `${from}-${v2}`) : `${from}-${c2}:${v2}`;
  }).join(',')}`;
}
/** picked verses (keys of ONE chapter) */
export const keysLabel = (book: BibleBook, lang: Lang, [a, b]: [number, number]): string => refLabel(book, lang, chOf(a), [[vOf(a), vOf(b)]]);

export const bookBySlug = (m: BibleManifest, slug: string): BibleBook | undefined => m.books.find((b) => b.slug === slug.toLowerCase());
export const bookByCode = (m: BibleManifest, code: string): BibleBook | undefined => m.books.find((b) => b.code === code);
/** the chapter before / after - across books in the canon order; null at the ends */
export function neighbour(m: BibleManifest, book: BibleBook, ch: number, dir: 1 | -1): { book: BibleBook; ch: number } | null {
  if (ch + dir >= 1 && ch + dir <= book.chapters) return { book, ch: ch + dir };
  const order = [...m.books].sort((a, b) => a.ord - b.ord);
  const next = order[order.indexOf(book) + dir];
  return next ? { book: next, ch: dir === 1 ? 1 : next.chapters } : null;
}
/** the words a part prints: uk without «Наголоси» = `text_plain` (the site's default); every other text its `text` (as the site) */
export const partText = (p: Part, key: TextKey, stress: boolean): string => (key === 'uk' && !stress ? p.text_plain : p.text);
/** the `lang` attribute of a text (the screen reader's voice, the face): cs = church script */
export const LANG_ATTR: Record<TextKey, string> = { uk: 'uk', ru: 'ru', en: 'en', cs: 'cu-Cyrs', csg: 'cu', grc: 'grc' };
/** S5 (cloud_52): the manifest's line is one Ukrainian string per text («Джерело: blagovist.info»): the word before the source = the interface's
 *  own (`calendar.source`), the source as it stands after the colon; a line without a colon = as it is */
export const sourceText = (line: string, word: string): string => { const m = /^[^:]*:(?!\/\/)\s*(\S.*)$/.exec(line); return m ? word + m[1] : line; };
/** «Джерело: blagovist.info» -> the site it names (a link opened in the browser) */
export const sourceUrl = (line: string): string | null => { const m = /([a-z0-9.-]+\.[a-z]{2,})\s*$/i.exec(line); return m ? `https://${m[1]}/` : null; };
/** Q18 (A-268): ONE name of a Scripture text in the INTERFACE's language - the quote's row, its card, the verse menu's head (csg = the same
 *  text in civil letters: `name_cs`) */
export const textName = (t: Translate, k: TextKey): string => t(`scripture.name_${k === 'csg' ? 'cs' : k}`);
/** Q18: share / copy / PDF - the short name AND the source the text names («Українська (blagovist.info)»; the attribution stays), the host
 *  from the manifest's `source_line` (never typed); a text without a source line = the name alone */
export function textWithSource(t: Translate, k: TextKey, m: Pick<BibleManifest, 'texts'> | null | undefined): string {
  const line = m?.texts.find((x) => x.key === k)?.source_line;
  const u = line ? sourceUrl(line) : null;
  return u ? `${textName(t, k)} (${u.replace(/^https:\/\/|\/$/g, '')})` : textName(t, k);
}
/** the chapter's page on inok.info (contract R-81 `site_url` form: /bible/<slug>/<ch>/) - «Поділитися» */
export const chapterSiteUrl = (slug: string, ch: number): string => `${SITE_URL}bible/${slug}/${ch}/`;
/** «Про текст»: the manifest's `edition` as a reader sees it - the named edition, never the build's note («not named by the source…») */
export const editionOf = (e: string | null): string | null => { if (!e) return null; const m = /names it:\s*(.+)$/.exec(e); return m ? m[1] : e.startsWith('not named') ? null : e; };
