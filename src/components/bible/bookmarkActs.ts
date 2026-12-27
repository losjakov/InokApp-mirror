import { useCallback, useRef } from 'react';
import { useToast } from '@/components/toast';
import { restOfRule, type Bookmark } from '@/data/bible/bookmarks';
import { useApp } from '@/state/AppContext';
import { useBookmarks } from '@/state/bookmarks';

/**
 * cloud_52 T1 (A-270 (3)): THE act on a bookmark, for every screen (the reader's sheet, the chapter's end, «Мої закладки»): the write FIRST, then
 * `after` (the sheet closes) and the message with «Скасувати»; a refused write says «Не вдалося зберегти» and nothing closes. One act at a time
 * (a fast second tap does nothing).
 */
export interface Act { put?: Bookmark[]; drop?: number[]; after?: () => void; say?: string; undo?: { put?: Bookmark[]; drop?: number[] } }
export function useBookmarkActs(): { act: (a: Act) => Promise<boolean>; remove: (b: Bookmark, after?: () => void) => Promise<boolean> } {
  const { all, write } = useBookmarks();
  const { t } = useApp();
  const toast = useToast();
  const busy = useRef(false);
  const act = useCallback(async (a: Act): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    const kept = async (x: { put?: Bookmark[]; drop?: number[] }) => {
      try { await write(x.put ?? [], x.drop); return true; } catch { toast(t('bookmarks.save_failed'), { testId: 'bm-failed' }); return false; }
    };
    const ok = await kept(a);
    busy.current = false;
    if (!ok) return false;
    a.after?.();
    const undo = a.undo;
    if (a.say) toast(a.say, { testId: 'bm-toast', action: undo && { text: t('bookmarks.undo'), handler: () => void kept(undo) } });
    return true;
  }, [write, t, toast]);
  /** «Видалити закладку»: the other half of the Optina rule is let go in the same write; the undo gives both rows back whole */
  const remove = useCallback((b: Bookmark, after?: () => void) => {
    const rest = restOfRule(all, b.id);
    return act({ put: rest, drop: [b.id], after, say: t('bookmarks.deleted', { name: b.name }), undo: { put: [b, ...all.filter((x) => rest.some((r) => r.id === x.id))] } });
  }, [all, act, t]);
  return { act, remove };
}
