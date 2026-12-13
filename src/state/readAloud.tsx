import { Preferences } from '@capacitor/preferences';
import { useIonAlert } from '@ionic/react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Speech, type SpeechEvent, type SpeechLang } from '@/native/speech';
import { useApp } from './AppContext';

/**
 * cloud_49 T14 / T15 (A-222, A-226 (3)): ONE player for publications and Scripture chapters. A page OFFERS its readable text (`ReadDoc`: the
 * paragraphs / verses after the reading filter, the text's language); the 🔊 in its header and the button at the start of its text START it;
 * the player bar above the tabs, the highlight, the follow and «↓ До місця читання» read the state here. The speed is remembered (Preferences).
 * A text whose language has no voice on the phone is never read in another voice: the message + «Відкрити налаштування».
 */
export interface ReadDoc {
  key: string; title: string; lang: SpeechLang; paras: string[];
  /** `verse` = a Scripture chapter (the step is a verse; `labels` = its verse numbers) */
  unit: 'para' | 'verse'; labels?: number[];
}
export type PlayState = 'playing' | 'paused';
export interface ReadAloud {
  cur: { doc: ReadDoc; index: number; state: PlayState } | null;
  rate: number;
  follow: boolean;
  offered(key: string): ReadDoc | undefined;
  offer(doc: ReadDoc): () => void;
  start(key: string, index?: number): Promise<void>;
  toggle(): void;
  step(dir: 1 | -1): void;
  stop(): void;
  setRate(r: number): void;
  setFollow(on: boolean): void;
}
const Ctx = createContext<ReadAloud | null>(null);
const RATE_KEY = 'read_aloud.rate';

export function ReadAloudProvider({ children }: { children: ReactNode }) {
  const { t } = useApp();
  const [alert] = useIonAlert();
  const docs = useRef(new Map<string, ReadDoc>());
  const [, setDocsTick] = useState(0);
  const [cur, setCur] = useState<ReadAloud['cur']>(null);
  const curRef = useRef(cur);
  useEffect(() => { curRef.current = cur; }, [cur]);
  const [rate, setRateS] = useState(1);
  const [follow, setFollow] = useState(true);
  useEffect(() => { void Preferences.get({ key: RATE_KEY }).then((r) => { const v = Number(r.value); if ([0.75, 1, 1.25, 1.5].includes(v)) setRateS(v); }).catch(() => undefined); }, []);
  useEffect(() => {
    const h = Speech.addListener('state', (e: SpeechEvent) => {
      setCur((c) => {
        if (!c) return c;
        if (e.state === 'stopped' || e.state === 'ended') return null;
        return { ...c, index: e.index, state: e.state === 'playing' ? 'playing' : 'paused' };
      });
    });
    return () => { void h.then((x) => x.remove()); };
  }, []);
  // the body knows a player is shown (the pages keep their last lines above it)
  useEffect(() => { document.body.classList.toggle('ra-on', !!cur); }, [cur]);

  const offer = useCallback((doc: ReadDoc) => {
    docs.current.set(doc.key, doc); setDocsTick((n) => n + 1);
    return () => { if (docs.current.get(doc.key) === doc) { docs.current.delete(doc.key); setDocsTick((n) => n + 1); } };
  }, []);
  const words = useCallback(() => ({ channel: t('read.channel'), app: t('app.name'), play: t('read.listen'), pause: t('read.pause'), prev: t('read.prev'), next: t('read.next'), stop: t('read.stop') }), [t]);
  const start = useCallback(async (key: string, index = 0) => {
    const doc = docs.current.get(key);
    if (!doc || !doc.paras.length) return;
    const ok = await Speech.hasVoice({ lang: doc.lang }).then((r) => r.ok, () => false);
    if (!ok) {
      void alert({ cssClass: 'inok-dialog', message: t('read.no_voice', { lang: t(`read.lang_${doc.lang}`) }),
        buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t('read.open_settings'), handler: () => { void Speech.openSettings(); } }] });
      return;
    }
    setFollow(true);
    setCur({ doc, index, state: 'playing' });
    await Speech.start({ paras: doc.paras, index, lang: doc.lang, rate, title: doc.title, words: words() }).catch(() => setCur(null));
  }, [alert, rate, t, words]);
  const toggle = useCallback(() => {
    const c = curRef.current; if (!c) return;
    if (c.state === 'playing') { setCur({ ...c, state: 'paused' }); void Speech.pause(); }
    else { setCur({ ...c, state: 'playing' }); void Speech.resume(); }
  }, []);
  const step = useCallback((dir: 1 | -1) => {
    const c = curRef.current; if (!c) return;
    const i = Math.max(0, Math.min(c.doc.paras.length - 1, c.index + dir));
    setCur({ ...c, index: i, state: 'playing' }); setFollow(true);
    void Speech.seek({ index: i });
  }, []);
  const stop = useCallback(() => { setCur(null); void Speech.stop(); }, []);
  const setRate = useCallback((r: number) => { setRateS(r); void Speech.setRate({ rate: r }); void Preferences.set({ key: RATE_KEY, value: String(r) }); }, []);
  const value = useMemo<ReadAloud>(() => ({ cur, rate, follow, offered: (k) => docs.current.get(k), offer, start, toggle, step, stop, setRate, setFollow }),
    [cur, rate, follow, offer, start, toggle, step, stop, setRate]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useReadAloud(): ReadAloud {
  const r = useContext(Ctx);
  if (!r) throw new Error('useReadAloud outside ReadAloudProvider');
  return r;
}
