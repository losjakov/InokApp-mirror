import { normalize } from '@/data/search/normalize';
import type { Db } from '@/data/db/types';
import { noPil } from '@/data/bible/pilcrow';
import { textName, textWithSource } from '@/data/bible/refs';
import type { BibleManifest, TextKey } from '@/data/bible/types';
import { goodCopyBookmark, toCopyBookmarks, type CopyBookmark } from '@/data/repo/bookmarks';
import type { Bookmark } from '@/data/bible/bookmarks';
import type { Lang, Translate } from '@/i18n';

/**
 * cloud_49 T18 (A-232 (1), A-233 (5)): THE person's own quotes - ONLY on the phone («inok_user», restored with the system backup; nothing is
 * sent). A quote keeps a COPY of the words as they were (stress marks kept), never only a link; its place = an anchor:
 *  - scripture: the text key + the book code + chapter + verse range (+ character offsets of a fragment inside the first verse);
 *  - publication: id + lang + the paragraph's index + a W3C TextQuoteSelector (exact + ~32 chars of prefix / suffix) - found again after an edit.
 * Comments: an UNLIMITED dated list per quote. The copy file («Зберегти копію в файл») is ONE versioned JSON for Android and iPhone alike;
 * «Відновити з файлу» MERGES: the same anchor + the same words = the same quote (its comments merged by text + date), nothing replaced.
 */
export interface ScriptureAnchor { kind: 'scripture'; text: string; book: string; slug: string; ch: number; v1: number; v2: number; from?: number; to?: number }
export interface PublicationAnchor { kind: 'publication'; id: number; lang: Lang; para: number; exact: string; prefix: string; suffix: string }
export type Anchor = ScriptureAnchor | PublicationAnchor;
export interface QuoteComment { id: number; created: number; edited: number | null; text: string }
export interface Quote {
  id: number; kind: Anchor['kind']; created: number; anchor: Anchor; text: string; title: string; lang: Lang; textKey: string | null;
  removed: boolean; place: string; url: string; sort: string; comments: QuoteComment[];
  /** A-316 (3): the words as they lie in the row, only when `text` shows them without the paragraph sign (the copy file writes these) */
  stored?: string;
}
export type NewQuote = Pick<Quote, 'anchor' | 'text' | 'title' | 'lang' | 'place' | 'url' | 'sort'> & { textKey?: string | null };

export const QUOTE_FORMAT = 'inok-quotes';
export const QUOTE_FILE_VERSION = 1;
export const PREFIX_LEN = 32;

/** the anchor's identity (the merge key with the words): never the comments, never the date */
export function anchorKey(a: Anchor): string {
  return a.kind === 'scripture' ? `s|${a.text}|${a.book}|${a.ch}|${a.v1}|${a.v2}|${a.from ?? ''}|${a.to ?? ''}` : `p|${a.id}|${a.lang}|${a.para}|${a.prefix}|${a.suffix}`;
}

/** W3C TextQuoteSelector for a selection inside a paragraph's text */
export function textQuote(para: string, start: number, end: number): Pick<PublicationAnchor, 'exact' | 'prefix' | 'suffix'> {
  return { exact: para.slice(start, end), prefix: para.slice(Math.max(0, start - PREFIX_LEN), start), suffix: para.slice(end, end + PREFIX_LEN) };
}

/** Where the quote is now in (possibly edited) paragraphs: the exact words with the best prefix / suffix fit (+ where in the paragraph);
 *  null = not found (-> the nearest place = the saved index, with the «змінився» note). A-248: the ONE matcher of the mark and the light. */
export function locateQuote(paras: string[], a: Pick<PublicationAnchor, 'exact' | 'prefix' | 'suffix' | 'para'>): { i: number; at: number } | null {
  let best: { i: number; at: number; score: number } | null = null;
  if (!a.exact) return null;
  paras.forEach((p, i) => {
    let at = p.indexOf(a.exact);
    while (at >= 0) {
      const pre = p.slice(Math.max(0, at - a.prefix.length), at), suf = p.slice(at + a.exact.length, at + a.exact.length + a.suffix.length);
      const score = (pre === a.prefix ? 2 : 0) + (suf === a.suffix ? 2 : 0) + (i === a.para ? 1 : 0);
      if (!best || score > best.score) best = { i, at, score };
      at = p.indexOf(a.exact, at + 1);
    }
  });
  return best ? { i: (best as { i: number }).i, at: (best as { at: number }).at } : null;
}
export const findQuote = (paras: string[], a: Pick<PublicationAnchor, 'exact' | 'prefix' | 'suffix' | 'para'>): number | null => locateQuote(paras, a)?.i ?? null;

type QRow = { id: number; kind: string; created: number; anchor: string; quoted_text: string; source_title: string; lang: string; text_key: string | null;
  removed_mark: number; place: string; site_url: string; sort_key: string };
type CRow = { id: number; quote_id: number; created: number; edited: number | null; text: string };

/** ONE place: every screen, the share, the PDF, the search and the marks in the text read the words through here */
const wordsOf = (r: QRow): Pick<Quote, 'text' | 'stored'> => {
  const text = r.kind === 'scripture' ? noPil(r.quoted_text) : r.quoted_text;
  return text === r.quoted_text ? { text } : { text, stored: r.quoted_text };
};
const toQuote = (r: QRow, cs: QuoteComment[]): Quote => ({
  id: r.id, kind: r.kind as Quote['kind'], created: r.created, anchor: JSON.parse(r.anchor) as Anchor, ...wordsOf(r), title: r.source_title,
  lang: r.lang as Lang, textKey: r.text_key, removed: !!r.removed_mark, place: r.place, url: r.site_url, sort: r.sort_key, comments: cs,
});

/** every quote with its comments (oldest comment first); the list screen sorts / filters (one place: `viewQuotes`) */
export async function listQuotes(db: Db): Promise<Quote[]> {
  const qs = await db.query<QRow>('SELECT * FROM quote ORDER BY created DESC, id DESC');
  const cs = await db.query<CRow>('SELECT * FROM quote_comment ORDER BY created, id');
  const by = new Map<number, QuoteComment[]>();
  for (const c of cs) { const l = by.get(c.quote_id) ?? []; l.push({ id: c.id, created: c.created, edited: c.edited, text: c.text }); by.set(c.quote_id, l); }
  return qs.map((q) => toQuote(q, by.get(q.id) ?? []));
}
export const countQuotes = async (db: Db): Promise<number> => Number((await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM quote'))[0]?.n ?? 0);
export const getQuote = async (db: Db, id: number): Promise<Quote | null> => (await listQuotes(db)).find((q) => q.id === id) ?? null;

/** A-316 (3): the English Scripture as 1.0.22 - 1.0.25 kept it carries «¶ », and a fragment's places counted it: there the same = the same verses
 *  and the same words without the sign, whatever the places (`from` / `to`); every other quote = its anchor and its words */
const signed = (a: Anchor): a is ScriptureAnchor => a.kind === 'scripture' && a.text === 'en';
const versesKey = (a: ScriptureAnchor): string => anchorKey({ ...a, from: undefined, to: undefined }).slice(0, -1);
export const sameKey = (a: Anchor, text: string): string => (signed(a) ? `${versesKey(a)}\u0000${noPil(text)}` : `${anchorKey(a)}\u0000${text}`);
async function findSame(db: Db, a: Anchor, text: string): Promise<number | null> {
  if (signed(a)) {
    const k = versesKey(a);
    const rows = await db.query<{ id: number; quoted_text: string }>('SELECT id, quoted_text FROM quote WHERE substr(akey, 1, ?) = ? ORDER BY id', [k.length, k]);
    return rows.find((r) => noPil(r.quoted_text) === noPil(text))?.id ?? null;
  }
  const r = await db.query<{ id: number }>('SELECT id FROM quote WHERE akey = ? AND quoted_text = ?', [anchorKey(a), text]);
  return r[0]?.id ?? null;
}

/** Adds a quote; the same place + the same words already there = `{ id, existed: true }` (never a double) */
export async function addQuote(db: Db, q: NewQuote, now: number = Date.now()): Promise<{ id: number; existed: boolean }> {
  const same = await findSame(db, q.anchor, q.text);
  if (same != null) return { id: same, existed: true };
  await db.run(`INSERT INTO quote(kind, created, anchor, akey, quoted_text, source_title, lang, text_key, removed_mark, place, site_url, sort_key)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
  [q.anchor.kind, now, JSON.stringify(q.anchor), anchorKey(q.anchor), q.text, q.title, q.lang, q.textKey ?? null, q.place, q.url, q.sort]);
  return { id: (await findSame(db, q.anchor, q.text))!, existed: false };
}

export async function deleteQuote(db: Db, id: number): Promise<void> {
  await db.transaction(async () => {
    await db.run('DELETE FROM quote_comment WHERE quote_id = ?', [id]);
    await db.run('DELETE FROM quote WHERE id = ?', [id]);
  });
}
export const markRemoved = (db: Db, id: number): Promise<void> => db.run('UPDATE quote SET removed_mark = 1 WHERE id = ?', [id]);

export const addComment = (db: Db, quoteId: number, text: string, now: number = Date.now()): Promise<void> =>
  db.run('INSERT INTO quote_comment(quote_id, created, edited, text) VALUES (?, ?, NULL, ?)', [quoteId, now, text]);
export const editComment = (db: Db, id: number, text: string, now: number = Date.now()): Promise<void> =>
  db.run('UPDATE quote_comment SET text = ?, edited = ? WHERE id = ?', [text, now, id]);
export const deleteComment = (db: Db, id: number): Promise<void> => db.run('DELETE FROM quote_comment WHERE id = ?', [id]);

// ---- the list screen's ONE view (search in quotes AND comments, chips, sort)
export type QuoteFilter = 'all' | 'scripture' | 'publication' | 'comments';
export type QuoteSort = 'new' | 'books';
export function viewQuotes(qs: Quote[], o: { q: string; filter: QuoteFilter; sort: QuoteSort; book?: string | null }): Quote[] {
  // A-280: THE search's fold over the letters without their marks (stress, Greek accents, Slavonic titla): a sign between the words is nothing
  const strip = (s: string) => normalize(s.normalize('NFD').replace(/\p{M}/gu, ''));
  const n = strip(o.q);
  let out = qs.filter((x) => (o.filter === 'all' || (o.filter === 'comments' ? x.comments.length > 0 : x.kind === o.filter)));
  if (o.filter === 'scripture' && o.book) out = out.filter((x) => x.anchor.kind === 'scripture' && x.anchor.book === o.book);
  if (n) out = out.filter((x) => strip([x.text, x.place, x.title, ...x.comments.map((c) => c.text)].join(' ')).includes(n));
  if (o.sort === 'books' && o.filter === 'scripture') out = [...out].sort((a, b) => (a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : b.created - a.created));
  return out;
}
/** the PDF's order: «Святе Письмо» in book order, then «Публікації» by date (newest first) */
export const pdfOrder = (qs: Quote[]): { scripture: Quote[]; publications: Quote[] } => ({
  scripture: qs.filter((q) => q.kind === 'scripture').sort((a, b) => (a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : a.created - b.created)),
  publications: qs.filter((q) => q.kind === 'publication').sort((a, b) => b.created - a.created),
});

// ---- the copy file
export interface CopyQuote extends Omit<Quote, 'id' | 'comments'> { comments: Omit<QuoteComment, 'id'>[] }
/** cloud_51 T10 (A-264 (12)): + the optional key `bookmarks`; the version stays 1 (1.0.22 / 1.0.23 read the file and ignore the key) */
export interface CopyFile { format: typeof QUOTE_FORMAT; version: number; exported_at: string; app_version: string; quotes: CopyQuote[]; bookmarks?: CopyBookmark[] }

export function toCopyFile(qs: Quote[], appVersion: string, now: Date = new Date(), bookmarks: Bookmark[] = []): CopyFile {
  return { format: QUOTE_FORMAT, version: QUOTE_FILE_VERSION, exported_at: now.toISOString(), app_version: appVersion,
    quotes: qs.map(({ id: _i, comments, stored, ...q }) => ({ ...q, text: stored ?? q.text, comments: comments.map(({ id: _c, ...c }) => c) })),
    ...(bookmarks.length ? { bookmarks: toCopyBookmarks(bookmarks) } : {}) };
}
export const copyFileName = (now: Date = new Date()): string => `inok-quotes-${now.toISOString().slice(0, 10)}.json`;

export type ParseResult = { ok: true; file: CopyFile } | { ok: false; why: 'foreign' | 'newer' };
export function parseCopyFile(text: string): ParseResult {
  let d: Partial<CopyFile>;
  try { d = JSON.parse(text) as Partial<CopyFile>; } catch { return { ok: false, why: 'foreign' }; }
  if (!d || d.format !== QUOTE_FORMAT || !Number.isInteger(d.version) || !Array.isArray(d.quotes)) return { ok: false, why: 'foreign' };
  if (d.version! > QUOTE_FILE_VERSION) return { ok: false, why: 'newer' };
  const good = d.quotes.every((q) => q && typeof q.text === 'string' && q.anchor && (q.anchor.kind === 'scripture' || q.anchor.kind === 'publication') && Array.isArray(q.comments));
  if (!good) return { ok: false, why: 'foreign' };
  return { ok: true, file: { ...(d as CopyFile), bookmarks: Array.isArray(d.bookmarks) ? d.bookmarks.filter(goodCopyBookmark) : [] } };
}

export interface MergePlan { n: number; date: string; fresh: CopyQuote[]; known: { id: number; q: CopyQuote }[] }
export async function planMerge(db: Db, f: CopyFile): Promise<MergePlan> {
  const fresh: CopyQuote[] = [], known: MergePlan['known'] = [];
  const seen = new Set<string>();
  for (const q of f.quotes) {
    const k = sameKey(q.anchor, q.text);
    const id = await findSame(db, q.anchor, q.text);
    if (id != null) known.push({ id, q });
    else if (!seen.has(k)) { seen.add(k); fresh.push(q); }
  }
  return { n: f.quotes.length, date: f.exported_at, fresh, known };
}
/** Adds the new quotes (with their comments) and, to the quotes already here, the comments they lack (text + date) - nothing replaced */
export async function applyMerge(db: Db, p: MergePlan): Promise<number> {
  await db.transaction(async () => {
    for (const q of p.fresh) {
      await db.run(`INSERT INTO quote(kind, created, anchor, akey, quoted_text, source_title, lang, text_key, removed_mark, place, site_url, sort_key)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [q.anchor.kind, q.created, JSON.stringify(q.anchor), anchorKey(q.anchor), q.text, q.title, q.lang, q.textKey ?? null, q.removed ? 1 : 0, q.place, q.url, q.sort]);
      const id = (await db.query<{ id: number }>('SELECT id FROM quote WHERE akey = ? AND quoted_text = ?', [anchorKey(q.anchor), q.text]))[0].id;
      for (const c of q.comments) await db.run('INSERT INTO quote_comment(quote_id, created, edited, text) VALUES (?, ?, ?, ?)', [id, c.created, c.edited, c.text]);
    }
    for (const { id, q } of p.known) {
      const have = new Set((await db.query<CRow>('SELECT * FROM quote_comment WHERE quote_id = ?', [id])).map((c) => `${c.created}\u0000${c.text}`));
      for (const c of q.comments) if (!have.has(`${c.created}\u0000${c.text}`)) await db.run('INSERT INTO quote_comment(quote_id, created, edited, text) VALUES (?, ?, ?, ?)', [id, c.created, c.edited, c.text]);
    }
  });
  return p.fresh.length;
}

// ---- the reminder strip (A-233 (3)): 10+ quotes and no copy for 30 days; «Пізніше» = 30 days; only inside «Мої цитати»
export const REMIND_MIN = 10;
export const MONTH_MS = 30 * 24 * 3600 * 1000;
export function reminder(n: number, copyAt: number | null, laterAt: number | null, now: number = Date.now()): 'none' | 'never' | 'old' {
  if (n < REMIND_MIN) return 'none';
  if (laterAt != null && now - laterAt < MONTH_MS) return 'none';
  if (copyAt == null) return 'never';
  return now - copyAt >= MONTH_MS ? 'old' : 'none';
}

// ---- T22 (A-234): the shared text - «the words as in the source» + «— place, text name» (publications «— title · inok.info»); the comments
// only when ticked (each on its own line); the exact link goes on its OWN last line (intents.ts composeShare)
export function quoteShareText(q: Quote, from: string, withComments: boolean): string {
  const lines = [`«${q.text}»`, from];
  if (withComments && q.comments.length) lines.push('', ...q.comments.map((c) => c.text));
  return lines.join('\n');
}
export const quoteFrom = (q: Quote, t: Translate, m?: Pick<BibleManifest, 'texts'> | null): string =>
  q.kind === 'scripture' ? t('quotes.share_from', { place: q.place, text: quoteText(q, t, m) }) : `— ${q.title} · inok.info`;
/** Q18 (A-268): which text a Scripture quote is from, in the INTERFACE's language (the stored `title` is never rewritten: old copy files keep
 *  it, and a quote without a text key shows it); `m` given = + the source (share, copy, PDF) */
export const quoteText = (q: Pick<Quote, 'textKey' | 'title'>, t: Translate, m?: Pick<BibleManifest, 'texts'> | null): string =>
  !q.textKey ? q.title : m !== undefined ? textWithSource(t, q.textKey as TextKey, m) : textName(t, q.textKey as TextKey);
