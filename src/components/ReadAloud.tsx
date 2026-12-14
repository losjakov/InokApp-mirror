import { IonButton, IonIcon } from '@ionic/react';
import { closeOutline, pause, play, playSkipBack, playSkipForward, settingsOutline, volumeHighOutline } from 'ionicons/icons';
import { Preferences } from '@capacitor/preferences';
import { useEffect, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { minutesOf, nextSpeed } from '@/native/speech';
import { useReadAloud, type ReadDoc } from '@/state/readAloud';
import { useApp } from '@/state/AppContext';
import { VoiceSheet } from '@/components/VoiceSheet';

const reduceMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * T15 (A-222, A-226 (3)): a page's readable text - offered to the player; while it is the one read, the paragraph / verse read carries `ra-hl`
 * and is kept in view (centre) until the person scrolls by hand: then the follow stops and «↓ До місця читання» shows (the bar). The highlight
 * is a class only - the screen reader's focus never moves; «reduce motion» = a jump. `root` holds the elements numbered `data-ra`.
 */
export function useReadable(doc: ReadDoc | null, root: RefObject<HTMLElement | null>): void {
  const ra = useReadAloud();
  const { offer } = ra;
  useEffect(() => (doc ? offer(doc) : undefined), [doc, offer]);
  const mine = !!doc && ra.cur?.doc.key === doc.key;
  const index = mine ? ra.cur!.index : -1;
  useEffect(() => {
    const box = root.current; if (!box) return;
    box.querySelectorAll('.ra-hl').forEach((e) => e.classList.remove('ra-hl'));
    if (index < 0) return;
    const el = box.querySelector<HTMLElement>(`[data-ra="${index}"]`);
    if (!el) return;
    el.classList.add('ra-hl');
    if (ra.follow) el.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' });
  }, [index, ra.follow, root, mine]);
  const playing = mine && ra.cur?.state === 'playing';
  const { setFollow } = ra;
  useEffect(() => {
    const host = root.current?.closest('ion-content'); if (!host || !playing) return;
    const hand = () => setFollow(false); // a finger / wheel / key scroll = the person reads elsewhere
    const key = (e: KeyboardEvent) => { if (['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End', ' '].includes(e.key)) hand(); };
    host.addEventListener('touchmove', hand, { passive: true }); host.addEventListener('wheel', hand, { passive: true }); host.addEventListener('keydown', key);
    return () => { host.removeEventListener('touchmove', hand); host.removeEventListener('wheel', hand); host.removeEventListener('keydown', key); };
  }, [playing, root, setFollow]);
}

/** the button at the start of the text: «▶ Слухати · ~N хв» / «▶ Слухати главу»; while this text is read: «❚❚ Пауза · абзац N / стих N» */
export function ListenButton({ doc }: { doc: ReadDoc | null }) {
  const { t } = useApp();
  const ra = useReadAloud();
  const [hint, setHint] = useState(false);
  useEffect(() => {
    if (!doc) return;
    let on = true;
    void Preferences.get({ key: 'read_aloud.hint' }).then((r) => { if (on && !r.value) { setHint(true); void Preferences.set({ key: 'read_aloud.hint', value: '1' }); } }).catch(() => undefined);
    return () => { on = false; };
  }, [doc]);
  if (!doc || !doc.paras.length) return null;
  const mine = ra.cur?.doc.key === doc.key ? ra.cur : null;
  const n = mine ? (doc.unit === 'verse' ? doc.labels?.[mine.index] ?? mine.index + 1 : mine.index + 1) : 0;
  const label = mine?.state === 'playing' ? t(doc.unit === 'verse' ? 'read.pause_verse' : 'read.pause_para', { n })
    : doc.unit === 'verse' ? t('read.listen_chapter') : t('read.listen_min', { n: minutesOf(doc.paras) });
  return (
    <div className="ra-listen-box">
      <IonButton fill="outline" className="ra-listen" onClick={() => (mine ? ra.toggle() : void ra.start(doc.key))} data-testid="ra-listen" data-state={mine?.state ?? 'idle'}>
        <IonIcon slot="start" icon={mine?.state === 'playing' ? pause : play} aria-hidden="true" />{label}
      </IonButton>
      {hint && !mine && <p className="ra-hint" data-testid="ra-hint">{t('read.hint')}</p>}
    </div>
  );
}

/** 🔊 in the header of a publication / a chapter: starts (or pauses / resumes) the page's text */
export function SpeakerButton({ docKey }: { docKey: string }) {
  const { t } = useApp();
  const ra = useReadAloud();
  const doc = ra.offered(docKey);
  if (!doc) return null;
  const mine = ra.cur?.doc.key === docKey;
  return (
    <IonButton onClick={() => (mine ? ra.toggle() : void ra.start(docKey))} aria-label={t('read.listen')} data-testid="ra-speaker">
      <IonIcon slot="icon-only" icon={volumeHighOutline} aria-hidden="true" />
    </IonButton>
  );
}

/** THE player above the tab bar (one for every text): «Читається: … · абзац N з M», ⏮ ▶❚❚ ⏭ (>= 44), the speed chip, ✕, the progress by
 *  paragraphs; «↓ До місця читання» over it while the follow is stopped */
export function ReadAloudBar() {
  const { t, lang } = useApp();
  const ra = useReadAloud();
  const [sheet, setSheet] = useState(false);
  const c = ra.cur;
  if (!c) return null;
  const verse = c.doc.unit === 'verse';
  const m = c.doc.paras.length;
  const n = verse ? c.doc.labels?.[c.index] ?? c.index + 1 : c.index + 1;
  const total = verse ? c.doc.labels?.[m - 1] ?? m : m;
  const line = t(verse ? 'read.now_verse' : 'read.now', { title: c.doc.title, n, m: total });
  const speed = `${lang === 'en' ? ra.rate : String(ra.rate).replace('.', ',')}×`;
  /* a portal into ion-app: rendered in place it sat inside ion-router-outlet (its own z-index 0 layer) and every page covered it;
   * in ion-app it is above the pages and below the alerts / sheets Ionic adds there later */
  return createPortal(
    <div className="ra-bar" role="region" aria-label={t('read.channel')} data-testid="ra-bar" data-index={c.index} data-state={c.state}>
      {!ra.follow && (
        <button type="button" className="ra-back" onClick={() => ra.setFollow(true)} data-testid="ra-back">{t('read.back')}</button>
      )}
      <div className="ra-bar__progress" aria-hidden="true"><span style={{ width: `${((c.index + 1) / m) * 100}%` }} /></div>
      <p className="ra-bar__line" data-testid="ra-line">{line}</p>
      <div className="ra-bar__ctl">
        <button type="button" className="ra-btn" onClick={() => setSheet(true)} aria-label={t('read.settings_a11y')} data-testid="ra-voice"><IonIcon icon={settingsOutline} aria-hidden="true" /></button>
        <button type="button" className="ra-btn" onClick={() => ra.step(-1)} disabled={c.index === 0} aria-label={t(verse ? 'read.prev_verse' : 'read.prev')} data-testid="ra-prev"><IonIcon icon={playSkipBack} aria-hidden="true" /></button>
        <button type="button" className="ra-btn ra-btn--main" onClick={ra.toggle} aria-label={c.state === 'playing' ? t('read.pause') : t('read.listen')} data-testid="ra-toggle">
          <IonIcon icon={c.state === 'playing' ? pause : play} aria-hidden="true" /></button>
        <button type="button" className="ra-btn" onClick={() => ra.step(1)} disabled={c.index >= m - 1} aria-label={t(verse ? 'read.next_verse' : 'read.next')} data-testid="ra-next"><IonIcon icon={playSkipForward} aria-hidden="true" /></button>
        <button type="button" className="ra-speed" onClick={() => ra.setRate(nextSpeed(ra.rate))} aria-label={`${speed} ${t('read.speed')}`} data-testid="ra-speed" data-rate={ra.rate}>{speed}</button>
        <button type="button" className="ra-btn" onClick={ra.stop} aria-label={t('read.stop')} data-testid="ra-stop"><IonIcon icon={closeOutline} aria-hidden="true" /></button>
      </div>
      <VoiceSheet open={sheet} lang={c.doc.lang} onClose={() => setSheet(false)} />
    </div>,
    document.querySelector('ion-app') ?? document.body,
  );
}
