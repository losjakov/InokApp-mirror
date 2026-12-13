import { useEffect, useState } from 'react';
import { keptCal, loadCal, type CalAnswer, type CalKind } from '@/data/repo/calendar';
import { useApp } from '@/state/AppContext';

/** cloud_49 T6: a calendar part for a screen - the kept one at once (offline-first), then the server's; `null` while nothing is known.
 *  The answer belongs to its key (another day's answer is never shown under this one's line). */
export function useCal<K extends CalKind>(kind: K, key: string | null): CalAnswer<K> | null {
  const { db, lang } = useApp();
  const [got, setGot] = useState<{ k: string; a: CalAnswer<K> } | null>(null);
  const id = `${kind}|${key}|${lang}`;
  useEffect(() => {
    if (!key) return undefined;
    let on = true;
    void keptCal(db, kind, key, lang).then((d) => { if (on && d) setGot((g) => (g?.k === id ? g : { k: id, a: { data: d } })); });
    void loadCal(db, kind, key, lang).then((a) => { if (on) setGot({ k: id, a }); });
    return () => { on = false; };
  }, [db, kind, key, lang, id]);
  return got?.k === id ? got.a : null;
}
