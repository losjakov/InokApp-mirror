import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { addCopyBookmarks, dropBookmark, listBookmarks, putBookmark, type CopyBookmark } from '@/data/repo/bookmarks';
import { localDay, type Bookmark } from '@/data/bible/bookmarks';
import { useApp } from '@/state/AppContext';

/**
 * cloud_51 T10 (A-264): the bookmarks of this phone for every screen (the reader's ribbons and sheet, the chapter's end, «Мої закладки», the
 * start page) - ONE list from the repo, reloaded after each write. `active` = the bookmark opened in this visit (the sheet and the chapter's
 * end speak of it first). The frames' seam `inok-bookmarks-import` (like the quotes' one): only the app's own page raises it.
 */
interface BookmarksCtx { all: Bookmark[]; save(b: Bookmark): Promise<void>; drop(id: number): Promise<void>; reload(): void; active: number | null; setActive(id: number | null): void }
const Ctx = createContext<BookmarksCtx>({ all: [], save: async () => undefined, drop: async () => undefined, reload: () => undefined, active: null, setActive: () => undefined });
export const BOOKMARKS_PATH = '/more/bookmarks';

export function BookmarksProvider({ children }: { children: ReactNode }) {
  const { db } = useApp();
  const [all, setAll] = useState<Bookmark[]>([]);
  const [tick, setTick] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    if (!db) return;
    let on = true;
    void listBookmarks(db).then((l) => { if (on) setAll(l); }).catch(() => undefined);
    return () => { on = false; };
  }, [db, tick]);
  const save = useCallback(async (b: Bookmark) => { if (db) { await putBookmark(db, b); setTick((n) => n + 1); } }, [db]);
  const drop = useCallback(async (id: number) => { if (db) { await dropBookmark(db, id); setTick((n) => n + 1); } }, [db]);
  useEffect(() => {
    if (!db) return;
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ bookmarks: (CopyBookmark & { ago?: number; read?: number })[]; clear?: boolean; rel?: boolean }>).detail;
      void (async () => {
        if (d?.clear) await db.run('DELETE FROM bookmark');
        // `rel` (the frames' fixture): the last move `ago` days before now, `read` chapters read on that day - the app's own rule makes day / from
        const now = Date.now();
        const list = (d?.bookmarks ?? []).map(({ ago = 0, read = 0, ...b }) => {
          if (!d.rel) return b;
          const at = new Date(now - ago * 864e5);
          return { ...b, created: at.getTime(), moved: at.getTime(), day: read ? localDay(at) : null, from: read ? { code: b.code, ch: Math.max(1, b.ch - read), v: 1 } : null };
        });
        await addCopyBookmarks(db, list);
        (window as unknown as { __inokBookmarksSeeded?: string }).__inokBookmarksSeeded = String((await listBookmarks(db)).length);
        setTick((n) => n + 1);
      })().catch((x: unknown) => { (window as unknown as { __inokBookmarksSeeded?: string }).__inokBookmarksSeeded = `error ${String(x)}`; });
    };
    window.addEventListener('inok-bookmarks-import', on);
    return () => window.removeEventListener('inok-bookmarks-import', on);
  }, [db]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  const v = useMemo(() => ({ all, save, drop, reload, active, setActive }), [all, save, drop, reload, active]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
export const useBookmarks = (): BookmarksCtx => useContext(Ctx);
