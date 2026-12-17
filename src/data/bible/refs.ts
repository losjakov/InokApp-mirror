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

/** `?r=` -> verse ranges [from, to] (the site's forms «28-29», «3», «3-12,15»); bad / empty = null */
export function parseR(r: string | null | undefined): [number, number][] | null {
  if (!r) return null;
  const out: [number, number][] = [];
  for (const part of r.split(',')) {
    const m = /^\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*$/.exec(part);
    if (!m) return null;
    const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
    if (a < 1 || b < a) return null;
    out.push([a, b]);
  }
  return out.length ? out : null;
}
export const inRanges = (v: number, rs: [number, number][] | null): boolean => !!rs && rs.some(([a, b]) => v >= a && v <= b);
/** A-243: what a book is CALLED on the chapter screen (header, line, arrows, reading block) = `names[lang].label` (en: SBL, from the
 *  site); `long` only for the Scripture list and as the accessible name of every short one - never typed */
export const bookLabel = (book: BibleBook, lang: Lang): string => book.names[lang].label;
export const bookLong = (book: BibleBook, lang: Lang): string => book.names[lang].long;
/** «Мф. 11:28-29» (766: the manifest's label, never typed) */
export const refLabel = (book: BibleBook, lang: Lang, ch: number, rs?: [number, number][] | null): string =>
  `${bookLabel(book, lang)} ${ch}${rs ? `:${rs.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(',')}` : ''}`;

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
