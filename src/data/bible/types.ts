import type { Lang } from '@/i18n';

/** R-81 (contract §3, cloud_49 T8 / T9): the site reader's texts. `csg` = cs in the civil script (offered false, `civil_of` "cs"). */
export type TextKey = 'uk' | 'ru' | 'en' | 'cs' | 'csg' | 'grc';
export const TEXT_KEYS: readonly TextKey[] = ['uk', 'ru', 'en', 'cs', 'csg', 'grc'];
export interface BibleText {
  key: TextKey; lang: string; name: string; edition: string | null; source_line: string | null; offered: boolean; civil_of: TextKey | null;
  /** sha256 of the pack gz */ version: string; bytes: number; raw_bytes: number;
  /** `"<code>.<ch>"` -> the chapter's hash (a site correction moves exactly the chapters it touched) */ chapters: Record<string, string>;
}
export type BookGroup = 'gospel' | 'apostol' | 'rev';
export interface BibleBook {
  code: string; ord: number; slug: string; group: BookGroup; chapters: number; verses: number[];
  names: Record<Lang, { long: string; short: string; label: string }>;
}
/** A-289: the lists beside the texts - the search's word forms per text, the titla, the parallel places (R-81 `data`) */
export type ListKey = `forms_${TextKey}` | 'titla' | 'parallels';
export interface Forms { families: string[]; pack_sha256?: string }
export type Titla = Record<string, string>;
/** a place = [book, ch, v, ch2, v2]; per verse [the other Gospels, near in meaning] */
export type Place = [code: string, c1: number, v1: number, c2: number, v2: number];
export interface Parallels { places: Record<string, [Place[], Place[]]> }
export interface BibleManifest { format: number; data?: { key: ListKey; version: string; bytes: number }[]; texts: BibleText[]; intro: { version: string; bytes: number; raw_bytes: number }; books: BibleBook[]; version: string }
export type Span = [kind: string, from: number, to: number];
export interface Heading { text: string; spans?: Span[] }
export interface Part { ch: number; v: number; text: string; text_plain: string; spans: Span[]; pilcrows: number[]; headings: Heading[] }
/** `v` = the canonical number (the reader's numbering); `parts` = the native verse(s); `supplied` = a verse absent from this text */
export interface Verse { v: number; rule: string; parts: Part[]; supplied?: string }
export interface Chapter { verses: Verse[]; zachala: Record<string, string> }
export interface Pack { text: TextKey; books: Record<string, Record<string, Chapter>> }
/** `bible/chapter?text=&book=&ch=` */
export interface ChapterAnswer extends Chapter { text: TextKey; book: string; chapter: number; hash: string; site_url: string }
/** the intro pack: `{code: {lang: {paras, src, sha256}}}` */
export type IntroPack = Record<string, Partial<Record<Lang, { paras: string[]; src?: string | null }>>>;
/** the Scripture folder (Directory.Data): the unpacked texts - re-derivable from the bundled packs, never in a backup (T1: Android include-only
 *  rules; iOS `isExcludedFromBackup`, src/native/noBackup.ts) */
export const SCRIPTURE_DIR = 'scripture';
