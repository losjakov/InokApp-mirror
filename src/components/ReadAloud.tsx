import { IonButton, IonIcon, useIonRouter } from '@ionic/react';
import { closeOutline, pause, play, playSkipBack, playSkipForward, settingsOutline, volumeHighOutline } from 'ionicons/icons';
import { Preferences } from '@capacitor/preferences';
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { inPlaceTo } from '@/app/nav';
import { BIBLE_ROOT, keyCss } from '@/data/bible/refs';
import { holdPlace } from '@/components/quoteRange';
import { minutesOf, nextSpeed } from '@/native/speech';
import { placeOf, useReadAloud, type ReadDoc } from '@/state/readAloud';
import { useApp } from '@/state/AppContext';
import { VoiceSheet } from '@/components/VoiceSheet';

const reduceMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * T15 (A-222, A-226 (3)): a page's readable text - offered to the player; while it is the one read, the paragraph / verse read carries `ra-hl`
 * and is kept in view (centre) until the person scrolls by hand: then the follow stops and «↓ До місця читання» shows (the bar). The highlight
 * is a class only - the screen reader's focus never moves; «reduce motion» = a jump. `root` holds the elements numbered `data-ra`.
 * A-283: `home` = this page's own address; «the same text» is `placeOf`, never the doc's key. Arriving at the text followed (a tap on the way
 * back, the arrow ‹, any plain door) = a jump to what sounds NOW; `own` = the arrival has a target of its own (a quote, a found verse, a
 * bookmark): it wins, and the follow stops. `drawn` = what stands in `root` (a text that is never offered has no doc).
 */
export function useReadable(doc: ReadDoc | null, root: RefObject<HTMLElement | null>, home: string, own: () => boolean = () => false, drawn: unknown = doc): void {
  const ra = useReadAloud();
  const { offer, show, setFollow } = ra;
  const loc = useLocation();
  useEffect(() => (doc ? offer(doc) : undefined), [doc, offer]);
  const place = placeOf(home);
  const front = placeOf(loc.pathname + loc.search) === place;
  const c = ra.cur && placeOf(ra.cur.doc.home) === place ? ra.cur : null;
  const css = !c ? '' : c.doc.keys ? keyCss(c.doc.keys[c.index]) : `[data-ra="${c.index}"]`;
  const page = useRef({});
  const arrived = useRef('');
  const jump = useRef(false);
  const seen = useRef(drawn);
  useLayoutEffect(() => { // every drawing, before the paint: the way back does not flash over the text it leads to; a redrawn verse keeps its light
    const el = front && css ? root.current?.querySelector(css) : null;
    el?.classList.add('ra-hl');
    show(page.current, !!el);
  });
  useEffect(() => { const me = page.current; return () => show(me, false); }, [show]);
  useEffect(() => {
    const box = root.current; if (!box) return;
    box.querySelectorAll('.ra-hl').forEach((e) => e.classList.remove('ra-hl'));
    if (!front) { arrived.current = ''; return; }
    let follow = ra.follow;
    if (arrived.current !== loc.key) {
      arrived.current = loc.key;
      jump.current = !own();
      if (!jump.current && css && follow) { setFollow(false); follow = false; }
    }
    // cloud_54: another text drawn on the same page (Slavonic, Greek: their letters come after the words, and since 1.0.26 taller ones) = the verse
    // held in its place while the page grows, as at an arrival; one smooth scroll left it at the foot of the screen
    if (seen.current !== drawn) { seen.current = drawn; jump.current = true; }
    const el = css ? box.querySelector<HTMLElement>(css) : null;
    if (!el) return;
    el.classList.add('ra-hl');
    if (!follow) { jump.current = false; return; }
    const at = (behavior: ScrollBehavior) => el.scrollIntoView({ block: 'center', behavior });
    if (!jump.current) { at(reduceMotion() ? 'auto' : 'smooth'); return; }
    // the arrival: a page brought back from the stack is hidden until Ionic shows it - its box is waited for, then held while the page grows
    let h = 0; let stop = () => undefined as void;
    const go = (n: number) => {
      if (!el.offsetParent && n < 200) { h = window.setTimeout(() => go(n + 1), 50); return; }
      jump.current = false; at('auto'); stop = holdPlace(box, () => at('auto'));
    };
    go(0);
    return () => { window.clearTimeout(h); stop(); };
  }, [css, ra.follow, root, front, doc, drawn, loc.key, setFollow]); // eslint-disable-line react-hooks/exhaustive-deps -- `own` is asked once per arrival
  const mine = front && !!css;
  useEffect(() => { // playing or paused (A-283 (3)): a finger / wheel / key scroll = the person reads elsewhere
    const host = root.current?.closest('ion-content'); if (!host || !mine) return;
    const hand = () => setFollow(false);
    const key = (e: KeyboardEvent) => { if (['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End', ' '].includes(e.key)) hand(); };
    host.addEventListener('touchmove', hand, { passive: true }); host.addEventListener('wheel', hand, { passive: true }); host.addEventListener('keydown', key);
    return () => { host.removeEventListener('touchmove', hand); host.removeEventListener('wheel', hand); host.removeEventListener('keydown', key); };
  }, [mine, root, setFollow]);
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
 *  paragraphs; «↓ До місця читання» over it while the follow is stopped. A-283: another chapter / publication in front = «↩ До місця читання»;
 *  any other screen = the player's line itself is the button (no pill over a list or the map) */
export function ReadAloudBar() {
  const { t, lang } = useApp();
  const ra = useReadAloud();
  const [sheet, setSheet] = useState(false);
  const router = useIonRouter();
  const loc = useLocation();
  const bar = useRef<HTMLDivElement>(null);
  const c = ra.cur;
  if (!c) return null;
  const verse = c.doc.unit === 'verse';
  const m = c.doc.paras.length;
  const n = verse ? c.doc.labels?.[c.index] ?? c.index + 1 : c.index + 1;
  const total = verse ? c.doc.labels?.[m - 1] ?? m : m;
  const line = t(verse ? 'read.now_verse' : 'read.now', { title: c.doc.title, n, m: total });
  const speed = `${lang === 'en' ? ra.rate : String(ra.rate).replace('.', ',')}×`;
  const here = loc.pathname + loc.search;
  const inText = placeOf(here) != null;
  const pill = ra.shown ? (ra.follow ? null : t('read.back')) : inText ? t('read.back_to') : null;
  const words = t('read.back_to').slice(2); // the arrow is drawn, never spoken
  const toPlace = () => {
    ra.setFollow(true);
    bar.current?.focus({ preventScroll: true }); // the tapped button goes: the focus stays with the player, not at the page's start
    const { home } = c.doc;
    if (ra.shown || here === home || (placeOf(here) === placeOf(home) && !verse)) return; // on the page already (or it cannot be opened)
    if (verse && loc.pathname.startsWith(`${BIBLE_ROOT}/`) && inText) inPlaceTo(router, home); else router.push(home, 'forward', 'push');
  };
  /* a portal into ion-app: rendered in place it sat inside ion-router-outlet (its own z-index 0 layer) and every page covered it;
   * in ion-app it is above the pages and below the alerts / sheets Ionic adds there later */
  return createPortal(
    <div ref={bar} tabIndex={-1} className="ra-bar" role="region" aria-label={t('read.channel')} data-testid="ra-bar" data-index={c.index} data-state={c.state}>
      {pill && <button type="button" className="ra-back" onClick={toPlace} data-testid="ra-back"><span aria-hidden="true">{pill.slice(0, 2)}</span>{words}</button>}
      <div className="ra-bar__progress" aria-hidden="true"><span style={{ width: `${((c.index + 1) / m) * 100}%` }} /></div>
      {ra.shown || inText ? <p className="ra-bar__line" data-testid="ra-line">{line}</p> : (
        <button type="button" className="ra-go" onClick={toPlace} data-testid="ra-go">
          <span className="ra-bar__line" data-testid="ra-line">{line}</span><span className="sr-only">. {words}</span><span className="ra-go__end" aria-hidden="true">›</span>
        </button>)}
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
