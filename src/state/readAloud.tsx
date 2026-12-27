import { Preferences } from '@capacitor/preferences';
import { useIonAlert } from '@ionic/react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Speech, VOICE_KEY, type SpeechEvent, type SpeechLang, type VoicePick } from '@/native/speech';
import { useApp } from './AppContext';

/**
 * cloud_49 T14 / T15 (A-222, A-226 (3)): ONE player for publications and Scripture chapters. A page OFFERS its readable text (`ReadDoc`: the
 * paragraphs / verses after the reading filter, the text's language); the 🔊 in its header and the button at the start of its text START it;
 * the player bar above the tabs, the highlight, the follow and «↓ До місця читання» read the state here. The speed is remembered (Preferences).
 * A text whose language has no voice on the phone is never read in another voice: the message + «Відкрити налаштування».
 */
export interface ReadDoc {
  key: string; title: string; lang: SpeechLang; paras: string[];
  /** A-283: the address the text lives at: a chapter (`?r=` where the reading alone is read, or a reading over several chapters), `/articles?id=N` */
  home: string;
  /** `verse` = a Scripture chapter (the step is a verse; `labels` = its verse numbers) */
  unit: 'para' | 'verse'; labels?: (number | string)[];
  /** a chapter's steps by verse key (refs.ts): the verse is found on the page by it, whichever text or part of the chapter stands there */
  keys?: number[];
}
/** A-283 (1): THE rule «the same text»: a chapter by its path (whichever text stands first, a reading or the whole), a publication by its id
 *  (`?id=`, in the lists of tags and the chronicle `?a=`); any other screen holds no text = null */
export const placeOf = (address: string): string | null => {
  const [path, q = ''] = address.split('?');
  if (/^\/bible\/[^/]+\/\d+\/?$/.test(path)) return path.replace(/\/$/, '');
  const p = new URLSearchParams(q);
  const id = path.startsWith('/articles') ? p.get('id') ?? p.get('a') : null;
  return id ? `publication ${id}` : null;
};
export type PlayState = 'playing' | 'paused';
export interface ReadAloud {
  cur: { doc: ReadDoc; index: number; state: PlayState } | null;
  rate: number;
  follow: boolean;
  /** A-283 (2): the paragraph / verse read stands on the page in FRONT (pages stay mounted in the stack: each says it for itself) */
  shown: boolean;
  show(page: object, on: boolean): void;
  offered(key: string): ReadDoc | undefined;
  offer(doc: ReadDoc): () => void;
  start(key: string, index?: number): Promise<void>;
  toggle(): void;
  step(dir: 1 | -1): void;
  stop(): void;
  setRate(r: number): void;
  setFollow(on: boolean): void;
  /** A-249 (4): the chosen voice per language (null = «Як у телефоні»), kept across restarts; set while reading = the paragraph restarts */
  voiceOf(lang: SpeechLang): VoicePick | null;
  setVoice(lang: SpeechLang, v: VoicePick | null): void;
}
const Ctx = createContext<ReadAloud | null>(null);
const RATE_KEY = 'read_aloud.rate';
const LANGS: SpeechLang[] = ['uk', 'ru', 'en'];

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
  const [pages, setPages] = useState<ReadonlySet<object>>(() => new Set());
  const show = useCallback((page: object, on: boolean) => setPages((s) => {
    if (s.has(page) === on) return s;
    const n = new Set(s); if (on) n.add(page); else n.delete(page);
    return n;
  }), []);
  const shown = pages.size > 0;
  useEffect(() => { void Preferences.get({ key: RATE_KEY }).then((r) => { const v = Number(r.value); if ([0.75, 1, 1.25, 1.5].includes(v)) setRateS(v); }).catch(() => undefined); }, []);
  const [voices, setVoices] = useState<Partial<Record<SpeechLang, VoicePick | null>>>({});
  const voicesRef = useRef(voices);
  useEffect(() => { voicesRef.current = voices; }, [voices]);
  useEffect(() => {
    void Promise.all(LANGS.map((l) => Preferences.get({ key: VOICE_KEY(l) }).then((r) => [l, r.value ? JSON.parse(r.value) as VoicePick : null] as const).catch(() => [l, null] as const)))
      .then((xs) => setVoices(Object.fromEntries(xs)));
  }, []);
  const keepVoice = useCallback((lang: SpeechLang, v: VoicePick | null) => {
    setVoices((cur) => ({ ...cur, [lang]: v }));
    void (v ? Preferences.set({ key: VOICE_KEY(lang), value: JSON.stringify(v) }) : Preferences.remove({ key: VOICE_KEY(lang) })).catch(() => undefined);
  }, []);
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
    const voice = voicesRef.current[doc.lang] ?? null;
    const r = await Speech.start({ paras: doc.paras, index, lang: doc.lang, rate, title: doc.title, words: words(), voice }).catch(() => { setCur(null); return undefined; });
    if (voice && r && r.voice === 'missing') keepVoice(doc.lang, null); // a removed voice: the phone's default, the pick cleared, no message
  }, [alert, rate, t, words, keepVoice]);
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
  const voiceOf = useCallback((lang: SpeechLang) => voices[lang] ?? null, [voices]);
  const setVoice = useCallback((lang: SpeechLang, v: VoicePick | null) => {
    keepVoice(lang, v);
    const c = curRef.current; if (c && c.doc.lang === lang) void Speech.setVoice({ voice: v });
  }, [keepVoice]);
  const value = useMemo<ReadAloud>(() => ({ cur, rate, follow, shown, show, offered: (k) => docs.current.get(k), offer, start, toggle, step, stop, setRate, setFollow, voiceOf, setVoice }),
    [cur, rate, follow, shown, show, offer, start, toggle, step, stop, setRate, voiceOf, setVoice]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useReadAloud(): ReadAloud {
  const r = useContext(Ctx);
  if (!r) throw new Error('useReadAloud outside ReadAloudProvider');
  return r;
}
