import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { warningOutline, closeOutline } from 'ionicons/icons';
import { defineCustomElement as defineIonIcon } from 'ionicons/components/ion-icon.js';
import { langFromTag, LANGS, makeT, type Lang, type Translate } from '@/i18n';
import { isUserCancel } from './userCancel';
import { isMapGlFailure, routeMapGlFailure } from './mapGlFailure';
import { flushReports, reportLines, reportUrl, sendAuto } from './errorReport';
import { copyText, openLink } from '@/native/intents';
import { online } from '@/native/network';
import { glInfo } from '@/data/map/webgl';
import { isNative } from '@/native/platform';

/**
 * A-48 (a) + A-245 (cloud_50, variant A): the app NEVER dies white AND an error never locks it. ONE place for every error path:
 *  - a background failure (an unhandled rejection, an uncaught exception in a handler / timer)  -> `installCrashGuard` -> THE NOTE: short,
 *    non-blocking (role="status", NOTE_MS, the code + facts + «Надіслати», closable); the screen keeps working. Code P-… / E-…
 *  - a render error inside one screen  -> `RouteGuard` (a boundary PER ROUTE) -> the error INSIDE that screen («Спробувати ще раз» re-mounts
 *    it, «На головну», «Надіслати»); the tab bar and Back keep working. Code R-…
 *  - a render error outside every route (the app shell) -> `CrashBoundary` -> THE stop screen; its «Спробувати ще раз» = Home
 *    (`location.replace('/')`), never a reload of the same URL (1.0.22: the chapter crash looped there).
 *  - the WebView renderer gone (Android RenderGuard recreates the activity, `window.inokNativeCrash`) -> kept + the note; KILLED by the system
 *    for memory (A-292 (3)) = no fault: the same address opens again, nothing shown, nothing kept, one report.
 * A screen error or a stop is KEPT: the next launch shows a closable card at the top of Home (`CrashCard`), never a full screen.
 * Safe start: the same kept code twice within LOOP_MS of a start -> the next start opens Home and restores no screen; reset after HEALTHY_MS.
 * Every view shows THE SAME facts as the «Надіслати розробнику» text (errorReport.ts `reportLines`, one source).
 * Window `error` events WITHOUT an Error object (ResizeObserver loop notices, cross-origin «Script error.») are not errors.
 */
export interface Crash { code: string; line: string; where: string; at: string; path?: string }
const KEY = 'inok.crash';
const LOOP = 'inok.crashloop';
const SAFE = 'inok.safestart';
export const NOTE_MS = 8000;
export const LOOP_MS = 30_000;
export const HEALTHY_MS = 60_000;
const SRC = { render: 'R', error: 'E', promise: 'P' } as const;
export type CrashSource = keyof typeof SRC;

/** 4 hex of a string (FNV-1a) - tells two different errors of the same name apart on a photo. */
const hash4 = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return (h & 0xffff).toString(16).padStart(4, '0');
};

/** The first stack frame as `file:line:col` (basename) - which bundle chunk threw, for us; '' when there is no stack. */
export function whereOf(stack: string | undefined): string {
  const m = /(?:\(|@|at )\s*(?:[^\s()]*\/)?([^/\s()]+:\d+:\d+)\)?/.exec((stack ?? '').split('\n').slice(1).join('\n'));
  return m ? m[1] : '';
}

/** the screen = the route path without its query (A-245 (5)) */
const here = (): string => { try { return location.pathname || '/'; } catch { return ''; } };

export function crashOf(err: unknown, src: CrashSource): Crash {
  const e = err instanceof Error ? err : null;
  const name = (e?.name || (err === undefined || err === null ? 'Empty' : typeof err === 'object' ? 'Object' : 'Value')).replace(/[^A-Za-z]/g, '').slice(0, 24) || 'Error';
  const msg = e ? e.message : (() => { try { return typeof err === 'string' ? err : JSON.stringify(err) ?? String(err); } catch { return String(err); } })();
  const line = (msg || '').split('\n')[0].slice(0, 160);
  const where = whereOf(e?.stack);
  return { code: `${SRC[src]}-${name}-${hash4(`${line}|${where}`)}`, line, where, at: new Date().toISOString(), path: here() };
}

const readJson = <T,>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const put = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage off */ } };
const drop = (k: string) => { try { localStorage.removeItem(k); } catch { /* nothing kept */ } };

export const savedCrash = (): Crash | null => readJson<Crash>(KEY);
const save = (c: Crash) => { if (!savedCrash()) put(KEY, c); };
export const clearSavedCrash = (): void => drop(KEY);

function lang(): Lang {
  const l = document.documentElement.lang as Lang;
  return LANGS.includes(l) ? l : langFromTag(navigator.language);
}

/* ---------- safe start (A-245 (3)) ---------- */
let startAt = Date.now();
let safe = false;
let fatalSinceStart = false;
/** true at a start that follows a crash loop: StartRoute opens Home and follows no launch link */
export const safeStart = (): boolean => safe;
/** a kept error: counted when it comes within LOOP_MS of the start; the same code twice -> the NEXT start is safe */
export function noteFatal(code: string, now = Date.now()): void {
  fatalSinceStart = true;
  if (now - startAt > LOOP_MS) return;
  const r = readJson<{ code: string; n: number }>(LOOP);
  const n = r && r.code === code ? r.n + 1 : 1;
  put(LOOP, { code, n });
  if (n >= 2) put(SAFE, 1);
}
/**
 * A-254 (3): a WebView PROCESS death counts too. iOS: Capacitor's bridge reloads the SAME URL after `webViewWebContentProcessDidTerminate`
 * (a native start never begins anywhere but `/`, so a native start on a deeper path = that reload); Android: RenderGuard recreates the
 * activity at `/` and hands the dead page's path over (`inokNativeCrash(code, path)`). The same route twice within HEALTHY_MS = a loop:
 * the safe-start mark - this start (iOS) or the next one opens Home, never that screen again. `self` = the app's own reload (Door).
 */
const DEATH = 'inok.webdeath';
const SELF = 'inok.selfreload';
export function noteWebDeath(path: string, now = Date.now()): boolean {
  const r = readJson<{ path: string; at: number[] }>(DEATH);
  const at = (r && r.path === path ? r.at : []).filter((t) => now - t < HEALTHY_MS && t <= now).concat(now);
  put(DEATH, { path, at });
  console.warn(`InokBoot: WebView process death on ${path} (${at.length} in ${HEALTHY_MS / 1000} s)`);
  if (at.length < 2) return false;
  put(SAFE, 1); drop(DEATH);
  return true;
}
/** the app reloads itself (Door's fresh directory): marked so that start is not counted as a death */
export function selfReload(): void { try { sessionStorage.setItem(SELF, '1'); } catch { /* not counted then either way */ } location.reload(); }
/** at a native start: a deep path without the self-reload mark = the bridge's reload after a WebView death */
export function deathReload(native: boolean, path: string): boolean {
  let own = false;
  try { own = sessionStorage.getItem(SELF) === '1'; sessionStorage.removeItem(SELF); } catch { /* none */ }
  return native && !own && path !== '/' && path !== '';
}
/** at every start (installCrashGuard): reads and clears the safe-start mark; `now` / `later` are seams for the unit test */
export function beginStart(now = Date.now(), later: (f: () => void, ms: number) => void = (f, ms) => { setTimeout(f, ms); }): boolean {
  startAt = now; fatalSinceStart = false;
  safe = readJson<number>(SAFE) === 1;
  if (safe) { drop(SAFE); drop(LOOP); }
  later(() => { if (!fatalSinceStart) drop(LOOP); }, HEALTHY_MS);
  return safe;
}

/* ---------- THE facts block (one builder, plain DOM - it must work when React is down) ---------- */
const codeLine = (t: Translate, c: Crash) => t('data.fail_code', { code: c.code });
const screenLine = (t: Translate, c: Crash) => (c.path ? t('crash.screen_line', { path: c.path }) : '');
export const factsOf = (t: Translate, c: Crash): Promise<string[]> => reportLines(c, codeLine(t, c), screenLine(t, c));
/** the block: monospace, small, selectable, wraps; read by a screen reader as ONE block (role note + the whole text as its name) */
export function factsNode(lines: string[]): HTMLElement {
  const box = document.createElement('div');
  box.className = 'crash-facts';
  box.setAttribute('role', 'note');
  box.setAttribute('aria-label', lines.join('. '));
  box.setAttribute('data-testid', 'crash-facts');
  box.tabIndex = 0; // it may scroll inside (a long message at 200 %): reachable by keyboard / switch access
  const pre = document.createElement('pre');
  pre.setAttribute('aria-hidden', 'true');
  pre.textContent = lines.join('\n');
  box.appendChild(pre);
  return box;
}
/** «Надіслати розробнику»: online the site's form prefilled; offline the text copied + the status line after `after` */
async function sendReport(t: Translate, c: Crash, host: HTMLElement, after: Element): Promise<void> {
  const text = (await factsOf(t, c)).join('\n').slice(0, 1000);
  if (await online()) { void openLink(reportUrl(text, lang()), lang()); return; }
  await copyText(text);
  if (host.querySelector('[data-testid="crash-send-offline"]')) return;
  const p = Object.assign(document.createElement('p'), { className: 'crash__text', textContent: t('crash.send_offline') });
  p.setAttribute('data-testid', 'crash-send-offline'); p.setAttribute('role', 'status');
  after.parentNode?.insertBefore(p, after.nextSibling);
}
function iconNode(name: string, cls: string): HTMLElement {
  if (!customElements.get('ion-icon')) defineIonIcon();
  const icon = document.createElement('ion-icon') as HTMLElement & { icon?: string };
  icon.className = cls; icon.icon = name; icon.setAttribute('aria-hidden', 'true');
  return icon;
}
const el = (tag: string, cls: string, text: string, testId?: string) => {
  const n = document.createElement(tag); n.className = cls; n.textContent = text; if (testId) n.setAttribute('data-testid', testId); return n;
};
const button = (cls: string, text: string, testId: string) => { const b = el('button', cls, text, testId) as HTMLButtonElement; b.type = 'button'; return b; };

/* ---------- the stop screen (only a failure outside every route) ---------- */
let shown = false;
export function showCrash(c: Crash): void {
  if (shown || typeof document === 'undefined') return;
  shown = true;
  const t = makeT(lang());
  const box = document.createElement('div');
  box.id = 'inok-crash';
  box.className = 'crash';
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-labelledby', 'inok-crash-title');
  box.setAttribute('data-testid', 'crash');
  box.setAttribute('data-code', c.code);
  // D63: THE icon mechanism of the first-run screen (`<ion-icon>` - its shadow styles draw the outline glyph's strokes)
  const icon = iconNode(warningOutline, 'first-run__icon'); icon.setAttribute('data-testid', 'crash-icon'); box.appendChild(icon);
  const h = box.appendChild(el('h1', 'crash__title', t('crash.title'))); h.id = 'inok-crash-title';
  box.appendChild(el('p', 'crash__text', t('crash.text')));
  const retry = box.appendChild(button('crash__btn', t('data.retry'), 'crash-retry'));
  const send = box.appendChild(button('crash__btn crash__btn--send', t('crash.send'), 'crash-send'));
  box.appendChild(el('p', 'first-run__code crash__code', codeLine(t, c), 'crash-code'));
  box.appendChild(el('p', 'crash__line', [c.line, c.where].filter(Boolean).join(' · '), 'crash-line'));
  void factsOf(t, c).then((l) => box.appendChild(factsNode(l)));
  box.appendChild(el('p', 'crash__text', t('data.fail_photo'), 'crash-photo'));
  send.onclick = () => void sendReport(t, c, box, send);
  // A-245 (2): «Спробувати ще раз» = Home, never the same URL (the error kept for the Home card)
  retry.onclick = () => { location.replace('/'); };
  document.body.appendChild(box);
}

/* ---------- the note (a background failure; the screen keeps working) ---------- */
let noteTimer: number | undefined;
export function showNote(c: Crash): void {
  if (typeof document === 'undefined') return;
  const t = makeT(lang());
  document.getElementById('inok-note')?.remove();
  if (noteTimer) window.clearTimeout(noteTimer);
  const box = document.createElement('div');
  box.id = 'inok-note';
  box.className = 'crash-note';
  box.setAttribute('role', 'status');
  box.setAttribute('data-testid', 'crash-note');
  box.setAttribute('data-code', c.code);
  const head = box.appendChild(document.createElement('div')); head.className = 'crash-note__head';
  head.appendChild(iconNode(warningOutline, 'crash-note__icon'));
  head.appendChild(el('p', 'crash-note__text', t('crash.note')));
  const close = head.appendChild(button('crash-note__close', '', 'crash-note-close'));
  close.setAttribute('aria-label', t('common.close'));
  close.appendChild(iconNode(closeOutline, 'crash-note__x'));
  const send = box.appendChild(button('crash-note__send', t('crash.send'), 'crash-send'));
  void factsOf(t, c).then((l) => box.insertBefore(factsNode(l), send));
  const gone = () => { box.remove(); if (noteTimer) window.clearTimeout(noteTimer); noteTimer = undefined; };
  close.onclick = gone;
  send.onclick = () => void sendReport(t, c, box, send);
  // the person reading or using it keeps it; untouched it goes after NOTE_MS
  const hold = () => { if (noteTimer) window.clearTimeout(noteTimer); noteTimer = undefined; };
  box.addEventListener('pointerdown', hold); box.addEventListener('focusin', hold);
  noteTimer = window.setTimeout(gone, NOTE_MS);
  document.body.appendChild(box);
}

/* ---------- the paths ---------- */
export type CrashKind = 'note' | 'screen' | 'stop';
/** An error while the app runs: log it (logcat via the WebView console, the device walks grep these lines), report it, show its view. */
export function reportCrash(err: unknown, src: CrashSource, kind: CrashKind): Crash { return reportCrashOf(crashOf(err, src), src, kind); }
export function reportCrashOf(c: Crash, src: CrashSource, kind: CrashKind): Crash {
  console.error(`InokBoot: ${src === 'promise' ? 'rejection' : 'error'} ${c.code} ${c.line} ${c.where}`);
  sendAuto(c); // A-181 (1): the automatic anonymous report, always
  if (kind !== 'note') { save(c); noteFatal(c.code); }
  if (kind === 'note') showNote(c); else if (kind === 'stop') showCrash(c);
  return c;
}

/** A-182: an error that shows nothing (a map's GL failure contained by the map; Apple's map failing - A-183; the keep-awake, A-245) -
 *  logged and auto-reported only; `gl` (A-183 (6)): a GL failure carries the device's WebGL version + renderer */
export function reportQuietly(err: unknown, src: CrashSource, gl = false): void {
  const c = crashOf(err, src);
  console.error(`InokBoot: contained ${c.code} ${c.line} ${c.where}`);
  sendAuto(c, gl ? { gl: glInfo() } : {});
}

/** A-245 test seam (screens and the device walks): `inok.plant` = 'reject' | 'throw' | 'render:<path>' | 'shell' - a planted failure */
export function planted(): string { try { return localStorage.getItem('inok.plant') ?? ''; } catch { return ''; } }

/** A-292 (3): the address to open again after a system kill -> its one listener (links.ts); told before it listens = handed over then */
let again: ((address: string) => void) | null = null;
let waiting: string | null = null;
export function onReopen(f: (address: string) => void): () => void {
  again = f;
  if (waiting) { const a = waiting; waiting = null; f(a); }
  return () => { if (again === f) again = null; };
}

/** Once, first thing in main.tsx: the global handlers, the native renderer hook, safe start, the reports kept offline. */
export function installCrashGuard(): void {
  if (deathReload(isNative(), here())) noteWebDeath(here());
  if (beginStart()) { try { if (location.pathname !== '/') history.replaceState(null, '', '/'); } catch { /* the router starts at / anyway */ } }
  window.addEventListener('error', (e) => {
    // A-182: a map's GL failure while a map is mounted = that map falls back to its list; never an error view
    if (routeMapGlFailure(e.error ?? e.message)) { reportQuietly(e.error ?? new Error(e.message), 'error', true); return; }
    if (e.error) reportCrash(e.error, 'error', 'note');
  });
  window.addEventListener('unhandledrejection', (e) => {
    const why = (e as PromiseRejectionEvent).reason;
    if (isUserCancel(why)) { console.warn('InokBoot: a user cancel, not a crash'); return; } // T2: a closed share sheet is no crash
    if (routeMapGlFailure(why)) { reportQuietly(why, 'promise', true); return; }
    reportCrash(why, 'promise', 'note');
  });
  (window as { inokNativeCrash?: (code: string, path?: string, address?: string, priority?: number) => void }).inokNativeCrash = (code, path, address, priority) => {
    const loop = !!path && noteWebDeath(path); // A-254 (3): Android's renderer death on that screen
    const killed = code === 'RPG-KILLED';
    const c: Crash = { code, line: killed && priority != null && priority >= 0 ? `renderer priority at exit ${priority}` : '', where: '', at: new Date().toISOString(), path: path || here() };
    console.error(`InokBoot: error ${code}`);
    if (killed && !loop) { // the same screen twice in 60 s = as a fault: «Головна» + the card
      sendAuto(c);
      if (address) { if (again) again(address); else waiting = address; }
      return;
    }
    save(c); sendAuto(c); showNote(c);
  };
  // A-182: a map GL failure kept by 1.0.18 (it showed the stop screen) is not shown again; any other kept error = the Home card
  const last = savedCrash();
  if (last && isMapGlFailure(last.line)) clearSavedCrash();
  const p = planted();
  if (p === 'reject') setTimeout(() => { void Promise.reject(new TypeError('planted: background')); }, 1500);
  if (p === 'throw') setTimeout(() => { throw new TypeError('planted: handler'); }, 1500);
  setTimeout(() => void flushReports(), 3000); // A-181: the reports kept while offline go at this start, after the first screen
}

/* ---------- React views ---------- */
/** the facts block inside a React view: the SAME plain-DOM builder (one source) */
export function CrashFacts({ c, t }: { c: Crash; t: Translate }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { let live = true; void factsOf(t, c).then((l) => { if (live && ref.current) ref.current.replaceChildren(factsNode(l)); }); return () => { live = false; }; }, [c, t]);
  return <div ref={ref} />;
}

/** «Надіслати розробнику» inside a React view */
export function SendButton({ c, t }: { c: Crash; t: Translate }) {
  const ref = useRef<HTMLButtonElement>(null);
  return <button ref={ref} type="button" className="crash__btn crash__btn--send" data-testid="crash-send"
    onClick={() => { const b = ref.current; if (b?.parentElement) void sendReport(t, c, b.parentElement, b); }}>{t('crash.send')}</button>;
}

/** A-245 (4): the error kept from the last launch - a closable card at the top of Home (never a full screen) */
export function CrashCard({ t }: { t: Translate }) {
  const [c, setC] = useState<Crash | null>(() => savedCrash());
  if (!c) return null;
  return (
    <section className="crash-card" aria-labelledby="crash-card-title" data-testid="crash-card" data-code={c.code}>
      <p id="crash-card-title" className="crash-card__title">{t('crash.last_time')}</p>
      <CrashFacts c={c} t={t} />
      <div className="crash-card__row">
        <SendButton c={c} t={t} />
        <button type="button" className="crash__btn" data-testid="crash-card-close" onClick={() => { clearSavedCrash(); setC(null); }}>{t('common.close')}</button>
      </div>
    </section>
  );
}

/** THE in-screen error of one route (A-245 (2)): the screen's own place, the tab bar and Back stay */
export function ScreenError({ c, t, retry, home, page }: { c: Crash; t: Translate; retry: () => void; home: () => void; page: (body: ReactNode) => ReactNode }) {
  return <>{page(
    <div className="crash-in" role="alert" data-testid="crash-screen" data-code={c.code}>
      <h1 className="crash__title">{t('crash.screen_title')}</h1>
      <p className="crash__text">{t('crash.screen_text')}</p>
      <button type="button" className="crash__btn" data-testid="crash-screen-retry" onClick={retry}>{t('data.retry')}</button>
      <button type="button" className="crash__btn crash__btn--send" data-testid="crash-screen-home" onClick={home}>{t('crash.go_home')}</button>
      <SendButton c={c} t={t} />
      <CrashFacts c={c} t={t} />
    </div>,
  )}</>;
}

/** The boundary PER ROUTE: a render error = that screen's error view; «Спробувати ще раз» re-mounts the screen (a new key). */
export class RouteBoundary extends Component<{ children: ReactNode; view: (c: Crash, retry: () => void) => ReactNode }, { c: Crash | null; n: number }> {
  state: { c: Crash | null; n: number } = { c: null, n: 0 };
  static getDerivedStateFromError(error: unknown) { return { c: crashOf(error, 'render') }; }
  componentDidCatch() { if (this.state.c) reportCrashOf(this.state.c, 'render', 'screen'); }
  retry = () => this.setState((s) => ({ c: null, n: s.n + 1 }));
  render() {
    if (this.state.c) return this.props.view(this.state.c, this.retry);
    return <PlantRender key={this.state.n}>{this.props.children}</PlantRender>;
  }
}
/** the test seam's render failure: `inok.plant` = 'render:<path>' throws while that path renders (one route, the others work) */
function PlantRender({ children }: { children: ReactNode }) {
  const p = planted();
  if (p.startsWith('render:') && here() === p.slice(7)) throw new TypeError('planted: render');
  return <>{children}</>;
}

/** THE boundary around the whole app shell: a render error outside every route = the stop screen instead of an empty page. */
export class CrashBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { reportCrash(error, 'render', 'stop'); }
  render() { return this.state.failed ? null : (planted() === 'shell' ? <ShellBoom /> : this.props.children); }
}
function ShellBoom(): null { throw new TypeError('planted: shell'); }
