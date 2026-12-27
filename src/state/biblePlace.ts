import { useEffect, useState } from 'react';
import { getBiblePlace, type BiblePlace } from '@/data/bible/place';
import { useApp } from './AppContext';

/** cloud_52 T3 (A-272 (4)): the reader's place for every page that shows it - the start page and a book's page stay mounted in the stack, so
 *  each write tells them (the publications' twin: `inok-reading`, state/reading.tsx). */
const EV = 'inok-bible-place';
export const biblePlaceChanged = (): void => { window.dispatchEvent(new Event(EV)); };
export function useBiblePlace(): BiblePlace | null {
  const { db } = useApp();
  const [p, setP] = useState<BiblePlace | null>(null);
  useEffect(() => {
    if (!db) return;
    let on = true;
    const read = () => { void getBiblePlace(db).then((x) => { if (on) setP(x); }).catch(() => undefined); };
    read();
    window.addEventListener(EV, read);
    return () => { on = false; window.removeEventListener(EV, read); };
  }, [db]);
  return p;
}
