import { useEffect, useState } from 'react';
import { bundledManifest, chapterOf, intros } from '@/data/bible/store';
import type { BibleManifest, Chapter, IntroPack, TextKey } from '@/data/bible/types';
import { useApp } from '@/state/AppContext';

/** the manifest built into the app (null while it is read; the books, names and texts never need the network) */
export function useManifest(): BibleManifest | null {
  const [m, setM] = useState<BibleManifest | null>(null);
  useEffect(() => { let on = true; void bundledManifest().then((x) => { if (on) setM(x); }, () => undefined); return () => { on = false; }; }, []);
  return m;
}

export function useIntros(): IntroPack | null {
  const [i, setI] = useState<IntroPack | null>(null);
  useEffect(() => { let on = true; void intros().then((x) => { if (on) setI(x); }, () => undefined); return () => { on = false; }; }, []);
  return i;
}

/** one chapter of a text: undefined = being read (the first open of a text unpacks it - the standard waiting block), null = none */
export function useChapterText(key: TextKey | null, code: string | null, ch: number): Chapter | null | undefined {
  const { db } = useApp();
  const id = key && code ? `${key}|${code}|${ch}` : '';
  const [got, setGot] = useState<{ id: string; c: Chapter | null } | null>(null);
  useEffect(() => {
    if (!id || !db) return;
    let on = true;
    void chapterOf(db, key!, code!, ch).then((c) => { if (on) setGot({ id, c }); }, () => { if (on) setGot({ id, c: null }); });
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `id` is the key, the code and the chapter
  }, [db, id]);
  if (!id) return null;
  return got?.id === id ? got.c : undefined;
}
