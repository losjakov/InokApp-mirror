import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { BIBLE_ROOT } from '@/data/bible/refs';
import { useLocation, useNavigate } from 'react-router-dom';
import { IonTabButton, NavContext, useIonViewWillEnter, useIonViewWillLeave } from '@ionic/react';
import { App } from '@capacitor/app';
import { isNative } from '@/native/platform';
import { forgetPlaces } from '@/state/returnPlace';
import type { CardEntry, ListEntry } from './linkRoute';

/**
 * THE navigation module (A-15): the bottom tabs (A-27) and Back (A-25 #6) — one table of tab roots, one rule each.
 */

/**
 * The Android system Back (owner 01.11, after cloud_05: «на экране "Ще" не работает назад; последнее назад сворачивает»).
 * The platform rule (developer.android.com «Back navigation», Material «Navigation bar»): Back walks the in-app history of a
 * detail screen; from a top-level tab it returns to the START destination (here «Головна»); Back on the start destination leaves
 * the app — since Android 12 a root activity is MOVED TO THE BACK (not finished), so the app comes back as it was: `minimizeApp`.
 * Open overlays (sheets, alerts, the picture viewer) close first: Ionic gives them priority 100, this handler has 10.
 */
export type BackAction = { kind: 'history' } | { kind: 'go'; to: string } | { kind: 'minimize' };

/** The five bottom tabs in their order and their TOP screens (A-27; A-282: Публікації, Монастирі, Трансляції, Писання, Ще). */
export const TABS = { articles: '/articles', monasteries: '/monasteries', streams: '/streams', scripture: BIBLE_ROOT, more: '/more' } as const;
export type TabId = keyof typeof TABS;
/** A-282: the map is a screen of its own (opened from Home, «Інші розділи», the strip of «Монастирі», a card), no tab */
export const MAP_PATH = '/map';
/** owner 02.11.2026: «Поруч → Всі» on «Головна» = the map with «near me» already on — the SAME start as its locate button */
/** PLAN 7: THE eparchies screen and one eparchy's own page (the phone form; a tablet selects it in the list: `detailHref`) */
/** cloud_49 (T3/T6, A-217): THE routes of «Церковний календар» and «Святе Письмо» */
export const CALENDAR_PATH = '/calendar';
export const BIBLE_PATH = BIBLE_ROOT; // cloud_49 T8: the reader's root - ONE source (src/data/bible/refs.ts)
export const EPARCHIES_PATH = '/more/eparchies';
export const eparchyPath = (id: number): string => `${EPARCHIES_PATH}/${id}`;
export const MAP_NEAR = `${MAP_PATH}?near=1`;
/** A-196 (3): «Налаштування» (the photo-placeholder intent lands here) */
export const SETTINGS_PATH = '/more/settings';
/** the chapter paths reached IN PLACE in this run - by ›/‹, a swipe (A-250 (5)), the way back to the text read aloud (A-283): their Back is instant */
export const STEPPED = new Set<string>();
export function inPlaceTo(router: { push(to: string, d: 'none', a: 'push'): void }, to: string): void { STEPPED.add(to.split('?')[0]); router.push(to, 'none', 'push'); }
const TAB_ROOTS = new Set<string>(Object.values(TABS));

/** The tab a path belongs to (the same prefix rule as Ionic's tab bar); «Головна» belongs to none. */
export function tabOf(pathname: string): TabId | undefined {
  const path = pathname.replace(/\/+$/, '') || '/';
  return (Object.keys(TABS) as TabId[]).find((t) => path === TABS[t] || path.startsWith(`${TABS[t]}/`));
}

/**
 * A-27 (owner, his phone, 01.11.2026 20:58 — D44): a tab button ALWAYS opens its tab's TOP screen; tapped on its own top screen it
 * scrolls that screen up. Ionic 9 instead remembers each tab's LAST url (`IonTabBar` `currentHref`) and its button goes there — after
 * «Ще → Єпархії → a page» every «Ще» opened that page. Material «Navigation bar»: on Android a destination tap shows the destination's
 * root; Apple HIG keeps each tab's place (revisit for iOS). The top screen itself stays mounted, so its scroll / search / filters stay.
 */
export type TabTap = { kind: 'go'; to: string } | { kind: 'scrollTop' };
export function tabTap(tab: TabId, pathname: string, search: string): TabTap {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (tabOf(path) === tab && path === TABS[tab] && search === '') return { kind: 'scrollTop' };
  return { kind: 'go', to: TABS[tab] };
}

/** The shown page's scrollers back to the top (both panes of a two-pane screen). */
function scrollShownToTop(): void {
  const pages = Array.from(document.querySelectorAll('ion-tabs .ion-page:not(.ion-page-hidden)'));
  const page = pages[pages.length - 1];
  page?.querySelectorAll('ion-content').forEach((c) => void (c as HTMLIonContentElement).scrollToTop(300));
  page?.querySelectorAll('.split__pane').forEach((p) => p.scrollTo({ top: 0, behavior: 'smooth' })); // F2: a two-pane screen's own scrollers
}

/**
 * The tab bar's button (A-27): Ionic's tab bar clones it with the tab's remembered url and its own click handler — both are
 * replaced here by the tab's top screen and `tabTap`. `isTabButton` lets `IonTabBar` treat it as its own button.
 * A-282: the section one is in is marked (`selected` -> the class, `aria-selected`) by OUR `tabOf`; Ionic's bar still gets no `href`.
 */
export function TabButton({ tab, children }: { tab: TabId; children: ReactNode; href?: string; onClick?: unknown }) {
  const nav = useContext(NavContext);
  const loc = useLocation();
  const tap = () => {
    const a = tabTap(tab, loc.pathname, loc.search);
    if (a.kind === 'scrollTop') { forgetPlaces(); scrollShownToTop(); } // A-178: the top means the top
    // a fresh entry of the top screen in its tab, no slide (a tab switch); the screen opened from another tab stays behind it
    else nav.navigate(a.to, 'none', 'push', undefined, undefined, tab);
  };
  return <IonTabButton tab={tab} href={TABS[tab]} onClick={tap} selected={tabOf(loc.pathname) === tab}>{children}</IonTabButton>;
}
TabButton.isTabButton = true;
/** A-25 #1: a screen whose URL changes in place (a scope chip cleared, a marker card closed) keeps this state, so its Back still walks
 *  the history to the screen it was opened from (the eparchy's page, the card) instead of leaving the tab root for «Головна». */
export const OPENED_FROM = { opened: true } as const;

/**
 * ONE rule for the header arrow and the system Back (A-25 #6, #1). `inApp` = the app's own history has an entry before this
 * one (react-router's first entry has the key `default`); `opened` = the location carries `OPENED_FROM`.
 * - «Головна»: the app folds (system Back; the header shows no arrow there).
 * - a DETAIL = a nested path (`/monasteries/37`, `/more/…`) or a tab root opened FOR something (`?id=`, `?code=`, `?eparchy=`,
 *   or `opened` - «Ще» opened by a photo offer, cloud_40 A2; the list of books opened by a link inside the app, A-282): Back = the previous screen; opened first (push tap, deep link) = its parent.
 * - a plain tab root (reached by the tab bar or a home tile): «Головна» (cloud_06, the platform's start destination).
 * - A-216 (owner 13.12.2026, Android AND iOS): «Ще» is a MENU - its top screen walks the history back to the screen it was opened from
 *   (inside «Ще» each level already does); «Ще» opened first (a link, a push) = «Головна». The other four tabs keep the rule above.
 * - A-282: the map is no tab root: a detail like any other - Back = where it was opened from, opened first = `parentOf`.
 */
export function backAction(pathname: string, search: string, inApp: boolean, opened = false): BackAction {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/home' || path === '/') return { kind: 'minimize' };
  const q = new URLSearchParams(search);
  const nested = !TAB_ROOTS.has(path);
  if (!nested && !opened && [...q.keys()].length === 0) return path === TABS.more && inApp ? { kind: 'history' } : { kind: 'go', to: '/home' };
  if (inApp) return { kind: 'history' };
  return { kind: 'go', to: parentOf(path, q) };
}

/** Where a detail opened first (no history behind it) goes back to. */
function parentOf(path: string, q: URLSearchParams): string {
  if (path === MAP_PATH && q.get('eparchy')) return eparchyPath(Number(q.get('eparchy')));
  if (path === MAP_PATH && q.get('code')) return `/monasteries/${q.get('code')}`;
  if (path === MAP_PATH && q.get('at')) return '/more/commission'; // PLAN 5: the «Контакти» mini-map's place (cloud_47: a section of «Про Комісію»)
  if (path.startsWith(`${EPARCHIES_PATH}/`) || (path === EPARCHIES_PATH && q.get('id'))) return EPARCHIES_PATH; // PLAN 7 (+ F2: the tablet's `?id=`)
  if (path.startsWith(`${BIBLE_PATH}/`)) return path.split('/').length > 3 ? path.split('/').slice(0, 3).join('/') : BIBLE_PATH; // cloud_49 T8: chapter -> book -> books
  if (path.startsWith('/more/quotes/') || (path === '/more/quotes' && q.get('id'))) return '/more/quotes'; // cloud_49 T20: a quote's card -> «Мої цитати»
  if (path === '/more' || path.startsWith('/more/')) return '/more';
  if (path.startsWith('/monasteries/') || (path === '/monasteries' && q.get('code'))) return '/monasteries'; // F2: the tablet's `?code=`
  if ((path === '/articles' && q.get('id')) || path.startsWith('/articles/')) return '/articles'; // A-141: «Недочитані»
  return '/home';
}

/** The ONE back handler: the header arrow calls it, the system Back calls it (A-25 #6). */
export function useGoBack(): () => void {
  const navigate = useNavigate();
  const loc = useLocation();
  return useCallback(() => {
    const st = loc.state as { opened?: boolean; start?: boolean } | null;
    // the app's first screen has no history behind it: react-router's first entry (key `default`) or the start's own (A-78 1, `START`)
    const a = backAction(loc.pathname, loc.search, loc.key !== 'default' && st?.start !== true, st?.opened === true);
    if (a.kind === 'minimize') { if (isNative()) void App.minimizeApp(); }
    else if (a.kind === 'history') navigate(-1);
    else navigate(a.to, { replace: true });
  }, [navigate, loc.pathname, loc.search, loc.key, loc.state]);
}

/** Wires the system Back once (inside the router). On the web the browser's own Back stays as it is. */
export function useHardwareBack(): void {
  const goBack = useGoBack();
  useEffect(() => {
    if (!isNative()) return;
    // a JS listener on App «backButton» makes Capacitor raise the document `backbutton` event that Ionic turns into
    // `ionBackButton` (overlays first); without it the WebView's own history ran and the tab roots did nothing
    const sub = App.addListener('backButton', () => undefined);
    const onBack = (ev: Event) => (ev as CustomEvent<{ register(p: number, h: (next: () => void) => void): void }>).detail.register(10, goBack);
    document.addEventListener('ionBackButton', onBack);
    return () => { document.removeEventListener('ionBackButton', onBack); void sub.then((s) => s.remove()); };
  }, [goBack]);
}

/**
 * cloud_51 T8 (A-259 (4)(6)): THE «Back closes the open search first» - while `open`, the system Back / the Android back gesture
 * (Ionic's `ionBackButton`) runs `close` and nothing else; folded, Back goes as before (`useHardwareBack`, priority 10).
 * T9 (A-264 (2g)): the verse menu / selection bar close first (priority 150), then the search (50), then the page.
 */
export function useBackCloses(open: boolean, close: () => void, priority = 50): void {
  const latest = useRef(close);
  useEffect(() => { latest.current = close; });
  // RUN 2 (screens back-place-articles, mirror 50178497584): «Публікації»'s search stayed open under an article opened from it, and the
  // system Back folded the HIDDEN list's search instead of leaving the article -> a page's own Back layer only while that page is in front
  const [front, setFront] = useState(true);
  useIonViewWillEnter(() => setFront(true));
  useIonViewWillLeave(() => setFront(false));
  useEffect(() => {
    if (!open || !front) return;
    const onBack = (ev: Event) => (ev as CustomEvent<{ register(p: number, h: (next: () => void) => void): void }>).detail.register(priority, () => latest.current());
    document.addEventListener('ionBackButton', onBack);
    return () => document.removeEventListener('ionBackButton', onBack);
  }, [open, front, priority]);
}

/**
 * A-138: a site LIST link reached this list (src/app/linkRoute.ts `ListEntry` in the location's state) -> `apply` resets it as if just
 * opened. Ionic keeps a tab's page mounted, so the reset is said by the entry's mark, once per mark (Back to the same entry: nothing again).
 */
export function useListEntry(apply: (e: ListEntry) => void): void {
  const loc = useLocation();
  const e = loc.state as Partial<ListEntry> | null;
  const mark = typeof e?.reset === 'number' ? e.reset : null;
  const seen = useRef<number | null>(null);
  const latest = useRef(apply);
  useEffect(() => { latest.current = apply; });
  useEffect(() => {
    if (mark == null || mark === seen.current) return;
    seen.current = mark;
    latest.current({ reset: mark, kind: e?.kind, ...(e?.theme ? { theme: e.theme } : {}) });
  }, [mark, e?.kind, e?.theme]);
}

/**
 * A-166 (cloud_44): a GALLERY link reached this card (`CardEntry` in the location's state) -> `open` (the card's own «Фотогалерея» path) runs
 * ONCE per mark, as soon as the card is `ready`; Back from the viewer leaves the card, and Back / a re-render to the same entry opens nothing
 * again (the card is re-created per code / language, so the marks seen are kept here, not in the card).
 */
const galleriesSeen = new Set<number>();
export function useCardGalleryEntry(ready: boolean, configKnown: boolean, open: () => void): void {
  const loc = useLocation();
  const mark = (loc.state as Partial<CardEntry> | null)?.gallery;
  const latest = useRef(open);
  useEffect(() => { latest.current = open; });
  // the button's choice (the app's viewer or the site's gallery) needs the site's config: a cold start waits for it (kept or fetched),
  // at most CONFIG_WAIT_MS - then the button's own fallback, as a tap would do
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (typeof mark !== 'number' || configKnown) return;
    const id = setTimeout(() => setWaited(true), CONFIG_WAIT_MS);
    return () => clearTimeout(id);
  }, [mark, configKnown]);
  useEffect(() => {
    if (!ready || !(configKnown || waited) || typeof mark !== 'number' || galleriesSeen.has(mark)) return;
    galleriesSeen.add(mark);
    latest.current();
  }, [ready, configKnown, waited, mark]);
}
const CONFIG_WAIT_MS = 8000;
