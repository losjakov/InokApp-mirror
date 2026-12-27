import { onReopen, safeStart } from './crash';
import { useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { getBiblePlace } from '@/data/bible/place';
import { placeState } from '@/data/bible/refs';
import type { Db } from '@/data/db/types';
import { openLink } from '@/native/intents';
import { launchUrl, onUrlOpen } from '@/native/appLinks';
import { useApp } from '@/state/AppContext';
import { linkRoute } from './linkRoute';
import { streamsPlay } from './streamsPlay';
import { CANCEL_EVENT, quickCancel } from './quickActions';
/** A-174: the countdown's «Скасувати» - the reminder cancelled where the app keeps it (after «Трансляції» opened) */
const cancelFrom = (href: string | null | undefined) => { const c = quickCancel(href); if (c) window.dispatchEvent(new CustomEvent(CANCEL_EVENT, { detail: c })); };

/** THE follow of a site link (one rule for html-lite taps and App Links): its in-app screen, else the browser. Never a dead screen. */
export function useFollowLink(): (href: string) => Promise<void> {
  const { db, lang } = useApp();
  const navigate = useNavigate();
  return useCallback(async (href: string) => {
    const to = await linkRoute(db, href);
    if (to?.play) streamsPlay((p) => navigate(p), to.play); // A-161 (3): «Трансляції» + the stream on top
    else if (to) navigate(to.to, to.entry ? { state: to.entry } : undefined);
    else await openLink(href, lang);
    cancelFrom(href);
  }, [db, lang, navigate]);
}

/**
 * A-78 1: THE start destination (the router's `/`): the screen of the link that STARTED the app (process killed), else «Головна» - ONE
 * navigation, after the launch URL is known, taken ONCE. 1.0.2 redirected `/` -> `/home` by a `<Navigate>` and followed the launch URL
 * beside it: Ionic keeps the `/` element mounted in its stack, so the link's navigation (the bridge answers in a few ms) changed `navigate`,
 * the `<Navigate>` effect ran AGAIN and replaced the link's screen by «Головна» (measured: 0 / 5 ms -> «Головна»; `history` trace).
 * The link's screen carries `START`: its Back is the screen's parent, as for any screen opened first (A-25, `backAction`).
 */
export const START = { start: true } as const;
/** A-292 (3): after the system killed the page. `reopen` = the address waits for StartRoute; `led` = a link, a notification or a quick action
 *  already leads somewhere in this page load: it wins */
let reopen: string | null = null;
let opened = false;
let led = false;
export const ledByLink = (): void => { led = true; };
/** the address with the state its screen needs to stand at the kept place (a chapter: the verse of the place row; a publication keeps its own) */
async function reopenAt(db: Db | null, address: string): Promise<object> {
  const p = db && address.startsWith('/bible/') ? await getBiblePlace(db).catch(() => null) : null;
  return { ...START, ...(p ? placeState(address, p) : {}) };
}
let started = false; // ONCE per page load: the effect re-runs whenever `navigate` changes (any location change), it must decide nothing then
export function StartRoute(): null {
  const { db, lang } = useApp();
  const navigate = useNavigate();
  useEffect(() => {
    if (started) return;
    started = true;
    // A-245 (3): a start after a crash loop opens Home and follows no launch link (the loop's screen is never restored)
    if (safeStart()) { navigate('/home', { replace: true }); return; }
    void launchUrl().then(async (u) => {
      const to = u ? await linkRoute(db, u) : null;
      if (u) led = true;
      const back = led ? null : reopen;
      const at = back ? await reopenAt(db, back) : null;
      opened = true;
      navigate(to?.to ?? back ?? '/home', { replace: true, state: to ? { ...START, ...to.entry } : at ?? undefined });
      if (to?.play) streamsPlay(() => undefined, to.play); // A-161 (3): the cold start's «Трансляції» is open - the stream on top
      if (u && !to) await openLink(u, lang);
      cancelFrom(u);
    });
  }, [db, lang, navigate]);
  return null;
}

/**
 * A-76 App Links while the app runs: an inok.info link the system handed to it (the manifest's ONE autoVerify filter, `appUrlOpen`).
 * The cold start's URL is `StartRoute`'s; when the system also tells it by `appUrlOpen` right after the start, that twin is dropped.
 */
export function useAppLinks(): void {
  const follow = useFollowLink();
  const { db } = useApp();
  const navigate = useNavigate();
  const nav = useRef({ db, navigate });
  useEffect(() => { nav.current = { db, navigate }; }, [db, navigate]);
  useEffect(() => onReopen((address) => { // the start page may be open already: replaced only while nobody has gone further
    if (!opened && window.location.pathname === '/') { reopen = address; return; }
    void reopenAt(nav.current.db, address).then((state) => { if (!led && window.location.pathname === '/home') nav.current.navigate(address, { replace: true, state }); });
  }), []);
  const latest = useRef(follow);
  useEffect(() => { latest.current = follow; }, [follow]);
  useEffect(() => {
    const go = (u: string) => { led = true; void latest.current(u); };
    let launch: string | undefined | null = null; // null = not known yet; the cold start's URL (followed by StartRoute)
    const t0 = Date.now(); // a twin of the cold start's URL is dropped only right after the start
    const early: string[] = []; // URLs that came by `appUrlOpen` before the launch URL was known
    void launchUrl().then((u) => {
      launch = u;
      early.filter((e) => e !== u).forEach(go);
    });
    return onUrlOpen((u) => {
      if (launch === null) early.push(u);
      else if (launch === u && Date.now() - t0 < 5000) launch = undefined; // the same cold start, told twice
      else go(u);
    });
  }, []);
}
