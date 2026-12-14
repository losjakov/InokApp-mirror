import { useEffect } from 'react';
import { keptCal, loadCal, addDays, addMonths, type CalAnswer, type CalKind } from '@/data/repo/calendar';
import { useApp } from '@/state/AppContext';
import { online } from '@/native/network';
import { useSwap, type Swap } from './useSwap';

/**
 * cloud_49 T6 + A-250 (cloud_50): a calendar part for a screen - from memory at once (a prefetched neighbour), else the kept one (offline-
 * first), then the server's. Built on `useSwap`: while the next key is read the OLD part stays (its own key in `vkey` - the date line changes
 * WITH the content, never the raw ISO date); one commit swaps it. The neighbours (days ±3, months ±1, years ±1) are read ahead into memory:
 * from the kept months first (A-219), else ONE request per day at the edge (never a loop; the 240 / 10 min bucket).
 */
const mem = new Map<string, CalAnswer<CalKind>>();
const MEM_MAX = 120;
const remember = (id: string, a: CalAnswer<CalKind>) => { if ('data' in a) { mem.delete(id); mem.set(id, a); if (mem.size > MEM_MAX) mem.delete(mem.keys().next().value as string); } };
/** unit seam */
export const clearCalMemory = (): void => mem.clear();
const idOf = (kind: CalKind, key: string, lang: string) => `${kind}|${key}|${lang}`;
const near = (kind: CalKind, key: string): string[] => kind === 'day' ? [1, -1, 2, -2, 3, -3].map((n) => addDays(key, n))
  : kind === 'month' ? [1, -1].map((n) => addMonths(key, n)) : [1, -1].map((n) => String(Number(key) + n));

export function useCal<K extends CalKind>(kind: K, key: string | null): Swap<CalAnswer<K>> {
  const { db, lang } = useApp();
  const id = key ? idOf(kind, key, lang) : null;
  const sw = useSwap<CalAnswer<K>>(id, (emit) => {
    let on = true;
    void keptCal(db, kind, key!, lang).then((d) => { if (on && d && !mem.has(id!)) emit({ data: d } as CalAnswer<K>); });
    void loadCal(db, kind, key!, lang).then((a) => { if (!on) return; remember(id!, a as CalAnswer<CalKind>); emit(a); });
    return () => { on = false; };
  }, (k) => mem.get(k) as CalAnswer<K> | undefined);
  // the neighbours, after the shown one is ready: kept -> memory; not kept + online -> the server, one at a time (sequential)
  useEffect(() => {
    if (!key || !sw.ready) return undefined;
    let on = true;
    void (async () => {
      for (const k of near(kind, key)) {
        if (!on) return;
        const nid = idOf(kind, k, lang);
        if (mem.has(nid)) continue;
        const d = await keptCal(db, kind, k, lang);
        if (d) { remember(nid, { data: d } as CalAnswer<CalKind>); continue; }
        if (!(await online())) return;
        const a = await loadCal(db, kind, k, lang);
        if (!on) return;
        if (!('data' in a)) return; // offline / outside the range: stop here, no retry loop
        remember(nid, a as CalAnswer<CalKind>);
      }
    })();
    return () => { on = false; };
  }, [db, kind, key, lang, sw.ready]);
  return sw;
}
