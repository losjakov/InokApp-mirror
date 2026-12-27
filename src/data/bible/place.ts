import type { Db } from '@/data/db/types';
import type { TextKey } from './types';

/**
 * cloud_49 T13 (A-220 (1)) «Продовжити читання» of the reader: WHERE one stopped - the text, the book, the chapter, the verse at the reading
 * line - ONE row of the reading places table in «inok_user» (T1: restored with the person's data), id -2, kind `bible` (never an article:
 * the articles' «continue» skips it, `continueList`). Written while the chapter is read (at most every 0.7 s, at once on going to the background).
 * cloud_52 T1 (A-270): the id was -1 in 1.0.24 = the plugin's «failed» answer (txQueue.ts writeKept): the row was never kept on Android and every
 * single write after it was lost. At the start an old row -1 (iPhone testers) moves to -2, the newer one stays (`movePlaceRow`).
 */
export const BIBLE_PLACE_ID = -2;
export const BIBLE_KIND = 'bible';
export interface BiblePlace { text: TextKey; code: string; slug: string; ch: number; v: number; opened_at: number }

export async function saveBiblePlace(db: Db, p: Omit<BiblePlace, 'opened_at'>, now: number = Date.now()): Promise<void> {
  const snap = JSON.stringify({ id: BIBLE_PLACE_ID, kind: BIBLE_KIND, text: p.text, code: p.code, slug: p.slug, ch: p.ch });
  await db.run(`INSERT INTO reading(id, kind, snap, anchor, started, opened_at) VALUES (?, ?, ?, ?, 1, ?)
    ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, snap = excluded.snap, anchor = excluded.anchor, started = 1, opened_at = excluded.opened_at, dismissed = 0`,
  [BIBLE_PLACE_ID, BIBLE_KIND, snap, Math.max(1, Math.floor(p.v)), now]);
}

export async function getBiblePlace(db: Db): Promise<BiblePlace | null> {
  const r = await db.query<{ snap: string; anchor: number; opened_at: number; dismissed: number }>('SELECT snap, anchor, opened_at, dismissed FROM reading WHERE id = ?', [BIBLE_PLACE_ID]);
  if (!r[0] || r[0].dismissed) return null;
  try {
    const s = JSON.parse(r[0].snap) as Partial<BiblePlace>;
    if (typeof s.code !== 'string' || typeof s.slug !== 'string' || !Number.isInteger(s.ch) || typeof s.text !== 'string') return null;
    return { text: s.text, code: s.code, slug: s.slug, ch: s.ch!, v: r[0].anchor || 1, opened_at: r[0].opened_at };
  } catch { return null; }
}

/** 1.0.24's row -1 -> -2 in one transaction; UPDATE / DELETE never change `last_insert_rowid()`, an INSERT of -1 would. `schema` = where the table
 *  stands (`main.` before its move to «inok_user»). Run at every start: no old row = nothing. */
export async function movePlaceRow(db: Db, schema: string): Promise<void> {
  const r = await db.query<{ id: number; opened_at: number }>(`SELECT id, opened_at FROM ${schema}reading WHERE id IN (-1, ?)`, [BIBLE_PLACE_ID]);
  const old = r.find((x) => x.id === -1), now = r.find((x) => x.id === BIBLE_PLACE_ID);
  if (!old) return;
  const keepNew = !!now && now.opened_at >= old.opened_at;
  await db.transaction(async () => {
    await db.run(`DELETE FROM ${schema}reading WHERE id = ?`, [keepNew ? -1 : BIBLE_PLACE_ID]);
    if (!keepNew) await db.run(`UPDATE ${schema}reading SET id = ? WHERE id = -1`, [BIBLE_PLACE_ID]);
  });
  console.info(`InokBoot: the reader's place moved from -1 (${keepNew ? 'the newer row stays' : 'kept'})`);
}
