import { useIonViewDidEnter, useIonViewWillLeave } from '@ionic/react';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { holdScreen } from '@/native/keepAwake';
import { isNative } from '@/native/platform';
import { useApp } from './AppContext';
import { awakeIdle, type AwakeIdle } from './awakeIdle';
import { placeOf, useReadAloud } from './readAloud';

/**
 * A-309 (cloud_54): «Екран не гасне» - THE hook of the two screens with a text, a chapter (A-242) and a publication. The screen is held while the
 * text at `home` is the one in FRONT (the rule of `useReadable`: `placeOf`; and its page not left) and the choice of «Налаштування» / the reader's
 * panel is on; let go after AWAKE_IDLE_MS without a scroll / swipe / tap / key, taken again by the next one. Read aloud of THIS text: each
 * paragraph / verse is such an act, so it lasts to its end; paused = the 20 minutes run. Two pages may hold at once - `keepAwake.ts` counts.
 */
export function useAwake(home: string): void {
  const { settings } = useApp();
  const { cur } = useReadAloud();
  const loc = useLocation();
  const [entered, setEntered] = useState(true);
  useIonViewDidEnter(() => setEntered(true));
  useIonViewWillLeave(() => setEntered(false));
  const place = placeOf(home);
  const on = isNative() && settings.awake && entered && placeOf(loc.pathname + loc.search) === place;
  const idle = useRef<AwakeIdle | null>(null);
  useEffect(() => {
    if (!on) return;
    const i = awakeIdle(() => { void holdScreen(true); }, () => { void holdScreen(false); });
    idle.current = i;
    const ev = ['scroll', 'touchstart', 'pointerdown', 'keydown', 'wheel'] as const;
    const act = () => i.act();
    ev.forEach((e) => document.addEventListener(e, act, { capture: true, passive: true }));
    i.act();
    return () => { ev.forEach((e) => document.removeEventListener(e, act, { capture: true })); i.stop(); idle.current = null; };
  }, [on]);
  const step = cur?.state === 'playing' && placeOf(cur.doc.home) === place ? cur.index : null;
  useEffect(() => { if (step != null) idle.current?.act(); }, [step]);
}
