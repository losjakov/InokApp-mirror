import { useEffect, useState } from 'react';
import { useSwap } from '@/components/useSwap';
import type { Db } from '@/data/db/types';
import { bundledManifest, chapterOf, intros } from '@/data/bible/store';
import type { BibleManifest, Chapter, IntroPack, TextKey } from '@/data/bible/types';
import { useApp } from '@/state/AppContext';

/** A-250: a once-read pack stays in memory - a new chapter page (each chapter is a history entry) draws its arrows and verses in its
 * FIRST frame instead of one frame without the manifest (the walk saw a blank frame and the arrows off on every ›) */
function usePack<T>(read: () => Promise<T>, kept: { v: T | null }, loud = true): T | null {
  const [v, setV] = useState<T | null>(kept.v);
  const [bad, setBad] = useState<unknown>(null);
  useEffect(() => { if (kept.v) return; let on = true; void read().then((x) => { kept.v = x; if (on) setV(x); }, (e: unknown) => { if (on) setBad(e ?? new Error('pack')); }); return () => { on = false; }; }, [read, kept]);
  // Q8 (A-268): a broken bundled pack = the screen's own error card (A-245, RouteGuard) with its buttons, never a wait for ever
  // (not `loud`: a screen that only ADDS the text's source - the quotes - stays and shows the words without it)
  if (bad && loud) throw bad instanceof Error ? bad : new Error(String(bad));
  return v ?? kept.v;
}
const keptManifest: { v: BibleManifest | null } = { v: null };
const keptIntros: { v: IntroPack | null } = { v: null };
export const useManifest = (): BibleManifest | null => usePack(bundledManifest, keptManifest);
/** Q8: the manifest for a screen OUTSIDE the Bible (the quotes, the app-wide share host): a broken pack = null, never that screen's error */
export const useManifestQuiet = (): BibleManifest | null => usePack(bundledManifest, keptManifest, false);
export const useIntros = (): IntroPack | null => usePack(intros, keptIntros);

/**
 * one chapter of a text: undefined = being read (the first open of a text unpacks it - the standard waiting block), null = none.
 * A-250 (cloud_50): parsed chapters are kept in memory (`peek` answers in the SAME render - a prefetched neighbour opens in one frame) and
 * the reading is a `useSwap`: the previous chapter stays until the next is ready, never a blank frame.
 */
const mem = new Map<string, Chapter | null>();
const MEM_MAX = 24;
const keep = (id: string, c: Chapter | null) => { mem.delete(id); mem.set(id, c); if (mem.size > MEM_MAX) mem.delete(mem.keys().next().value as string); };
/** A-250 (3): the previous and next chapter of a text read ahead into memory (the reader calls it for each open text) */
export function prefetchChapter(db: Db, key: TextKey, code: string, ch: number): void {
  const id = `${key}|${code}|${ch}`;
  if (mem.has(id)) return;
  void chapterOf(db, key, code, ch).then((c) => keep(id, c), () => undefined);
}
export function useChapterText(key: TextKey | null, code: string | null, ch: number): Chapter | null | undefined {
  const { db } = useApp();
  const id = key && code && db ? `${key}|${code}|${ch}` : null;
  const sw = useSwap<Chapter | null>(id, (emit) => {
    let on = true;
    void chapterOf(db!, key!, code!, ch).then((c) => { keep(id!, c); if (on) emit(c); }, () => { if (on) emit(null); });
    return () => { on = false; };
  }, (k) => mem.get(k));
  if (!key || !code) return null;
  if (sw.ready) return sw.value;
  // the previous chapter of the SAME text stays on screen while the next is read (A-250); another text / the first open = the waiting block
  return sw.vkey && sw.vkey.split('|')[0] === key ? sw.value : undefined;
}
