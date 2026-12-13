import type { Db } from '@/data/db/types';
import type { TextKey } from './types';

/**
 * cloud_49 T13 (A-220 (1)) «Продовжити читання» of the reader: WHERE one stopped - the text, the book, the chapter, the verse at the reading
 * line - ONE row of the reading places table in «inok_user» (T1: restored with the person's data), id -1, kind `bible` (never an article:
 * the articles' «continue» skips it, `continueList`). Written while the chapter is read (at most every 0.7 s, at once on going to the background).
 */
export const BIBLE_PLACE_ID = -1;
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
