import type { Db } from '@/data/db/types';
import { rulePair, type Bookmark, type Place, type Scope } from '@/data/bible/bookmarks';

/**
 * cloud_51 T10 (A-264 (1)): the bookmarks - table `bookmark` of «inok_user» (born there like `quote`: schema.ts userDdl, not in
 * USER_TABLES; kept by the reset: resetData.ts KEPT_TABLES). Only on the phone, restored with the system backup and the copy file.
 */
interface Row { id: number; name: string; color: number; scope: string | null; book: string; ch: number; v: number; created: number; moved_at: number;
  prev: string | null; portion: number; rule: string | null; day: string | null; day_from: string | null }
const json = <T,>(s: string | null): T | null => { if (!s) return null; try { return JSON.parse(s) as T; } catch { return null; } };
const toBm = (r: Row): Bookmark => ({ id: r.id, name: r.name, color: r.color, scope: (r.scope as Scope | null) ?? null, code: r.book, ch: r.ch, v: r.v,
  created: r.created, moved: r.moved_at, prev: json(r.prev), portion: r.portion, rule: r.rule === 'optina' ? 'optina' : null, day: r.day, from: json<Place>(r.day_from) });

/** every bookmark, the last moved first */
export async function listBookmarks(db: Db): Promise<Bookmark[]> {
  return (await db.query<Row>('SELECT * FROM bookmark ORDER BY moved_at DESC, id DESC')).map(toBm);
}
/** writes the bookmark whole (a new one, a move, an undo, a row written back after «Скасувати») */
export const putBookmark = (db: Db, b: Bookmark): Promise<void> => db.run(
  `INSERT OR REPLACE INTO bookmark(id, name, color, scope, book, ch, v, created, moved_at, prev, portion, rule, day, day_from) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [b.id, b.name, b.color, b.scope, b.code, b.ch, b.v, b.created, b.moved, b.prev ? JSON.stringify(b.prev) : null, b.portion, b.rule, b.day, b.from ? JSON.stringify(b.from) : null]);
export const dropBookmark = (db: Db, id: number): Promise<void> => db.run('DELETE FROM bookmark WHERE id = ?', [id]);

/** cloud_52 T1 (A-270): THE write of the screens - some rows put, some dropped, all or nothing (the rule's two bookmarks never stand half) */
export async function writeBookmarks(db: Db, put: Bookmark[], drop: number[] = []): Promise<void> {
  if (put.length + drop.length === 1) return put.length ? putBookmark(db, put[0]) : dropBookmark(db, drop[0]);
  await db.transaction(async () => { for (const b of put) await putBookmark(db, b); for (const id of drop) await dropBookmark(db, id); });
}

/** the copy file's `bookmarks` (A-264 (12)): optional, version stays 1 - 1.0.22 / 1.0.23 ignore the key */
export type CopyBookmark = Omit<Bookmark, 'id' | 'prev'>;
export const toCopyBookmarks = (bs: Bookmark[]): CopyBookmark[] => bs.map(({ id: _i, prev: _p, ...b }) => b);
export const goodCopyBookmark = (b: unknown): b is CopyBookmark => {
  const x = b as Partial<CopyBookmark> | null;
  return !!x && typeof x.name === 'string' && !!x.name.trim() && typeof x.code === 'string' && Number.isInteger(x.ch) && Number.isInteger(x.v) && Number.isInteger(x.color);
};
/** restore MERGES: the same name + scope on the phone stays as it is; the others are added (T1, A-270: one Optina rule - a pair here keeps it) */
export function planBookmarks(have: Bookmark[], file: CopyBookmark[]): CopyBookmark[] {
  const key = (b: Pick<Bookmark, 'name' | 'scope'>) => `${b.name.trim().toLowerCase()}\u0000${b.scope ?? ''}`;
  const seen = new Set(have.map(key));
  const ruled = rulePair(have) !== null;
  return file.filter((b) => { const k = key(b); if (seen.has(k)) return false; seen.add(k); return true; }).map((b) => (ruled && b.rule ? { ...b, rule: null } : b));
}
export async function addCopyBookmarks(db: Db, fresh: CopyBookmark[], now: number = Date.now()): Promise<number> {
  const top = Number((await db.query<{ n: number | null }>('SELECT MAX(id) AS n FROM bookmark'))[0]?.n ?? 0);
  let id = Math.max(top + 1, now);
  // CD S406 Q2 test: a file from elsewhere (older / hand-made) may lack the optional fields - one NOT NULL lost the whole restore silently
  const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
  await db.transaction(async () => { for (const b of fresh) await putBookmark(db, { ...b, id: id++, prev: null, scope: b.scope ?? null,
    created: num(b.created, now), moved: num(b.moved, now), portion: num(b.portion, 0), rule: b.rule === 'optina' ? 'optina' : null, day: b.day ?? null, from: b.from ?? null }); });
  return fresh.length;
}
