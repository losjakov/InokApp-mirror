import { useIonToast } from '@ionic/react';
import { closeOutline } from 'ionicons/icons';
import { useCallback, useRef } from 'react';
import { useApp } from '@/state/AppContext';
import { readerNow } from '@/native/quoteMenu';

/**
 * D73 (REVIEW cloud_19; Material 3: a snackbar appears ABOVE the bottom navigation): the ONE way the app shows a short result message (A-15).
 * Every message is anchored to the tab bar's top edge (Ionic `positionAnchor`: the anchor's `getBoundingClientRect`, any engine), so the five
 * tabs stay visible and tappable; a screen without the tab bar (first run, errors) gets the bottom edge, as before.
 */
export function toastAnchor(doc: Pick<Document, 'querySelector'> = document): HTMLElement | undefined {
  const bar = doc.querySelector<HTMLElement>('ion-tab-bar');
  return bar && bar.offsetParent !== null ? bar : undefined; // hidden (display:none) = no anchor: Ionic would warn and misplace it
}

export const TOAST_MS = 2500;
/** A-248 (5): a toast WITH an action button stays 5.5 s (time to read AND reach the button) */
export const TOAST_ACTION_MS = 5500;
/**
 * A-248 (5): ONE rule for how long a toast stays - without a button `duration` or 2.5 s; with a button at least 5.5 s (or the phone's
 * recommended «time to take action», Android 10+); with a screen reader on, a toast with a button stays until it is closed (0 = no timer,
 * its ✕ added). `reader` = src/native/quoteMenu.ts `readerState()`.
 */
export function toastMs(o: { duration?: number; action?: unknown } | undefined, reader: { on: boolean; ms: number }): number {
  if (!o?.action) return o?.duration ?? TOAST_MS;
  return reader.on ? 0 : Math.max(o.duration ?? 0, TOAST_ACTION_MS, reader.ms);
}
/** A-96 W-6: a confirmation of the person's own tap (the favourite star) - «буквально на две секунды» */
export const FLASH_MS = 2000;

/**
 * One message at a time, and a NEW one REPLACES the shown one (A-96 W-6: star, star again = «Вилучено…» at once, never queued behind
 * «Додано…»): Ionic's `present` ignores a second toast of the hook while the first is up (gotcha cloud_25), so the shown one is dismissed
 * first. Ionic's toast is `role="status"` + `aria-live="polite"`: TalkBack reads it without moving the focus.
 */
/** T9 (A-264 (2j)): ONE host for the whole app - every hook's message waits on the same chain and first dismisses ANY shown message (not
 *  only its own hook's): two hooks on one screen (quotes + bookmarks) never lay one message over another; a banner (`app-banner`) stays */
let chain: Promise<unknown> = Promise.resolve();
const dismissShown = (): Promise<unknown> => Promise.all(Array.from(document.querySelectorAll<HTMLElement & { dismiss?: () => Promise<boolean> }>('ion-toast.app-toast:not(.app-banner)'))
  .map((el) => el.dismiss?.()));
export function useToast(): (message: string, o?: { duration?: number; cssClass?: string; testId?: string; action?: { text: string; handler: () => void } }) => void {
  const [present] = useIonToast();
  const { t } = useApp();
  return useCallback((message, o) => {
    const ms = toastMs(o, readerNow());
    chain = chain.then(dismissShown).catch(() => {}).then(() => present({
      message, duration: ms, cssClass: ['app-toast', o?.cssClass].filter(Boolean).join(' '), position: 'bottom', positionAnchor: toastAnchor(),
      htmlAttributes: o?.testId ? { 'data-testid': o.testId } : undefined,
      // A-125: «Повторити» on a failed network tap - the action button of the same snackbar (one look); A-248: + ✕ when it has no timer
      buttons: o?.action ? [{ text: o.action.text, handler: o.action.handler, htmlAttributes: { 'data-testid': `${o.testId ?? 'toast'}-retry` } },
        ...(ms === 0 ? [{ icon: closeOutline, role: 'cancel', htmlAttributes: { 'aria-label': t('common.close'), 'data-testid': `${o.testId ?? 'toast'}-close` } }] : [])] : undefined,
    }));
  }, [present, t]);
}

/**
 * A-80 ADDENDUM 1: a BANNER = the same snackbar above the tab bar, but it stays until its action or «×» (Material: a snackbar with an
 * action). One at a time: Ionic's `present` ignores a second toast of a hook until the first has dismissed - the next waits for it.
 */
export function useBanner(): (b: { message: string; action: string; onAction: () => void; close: string; testId: string }) => Promise<void> {
  const [present] = useIonToast();
  const closed = useRef<Promise<void>>(Promise.resolve());
  return useCallback(async (b) => {
    await closed.current;
    closed.current = new Promise<void>((done) => void present({
      message: b.message, duration: 0, position: 'bottom', positionAnchor: toastAnchor(), cssClass: 'app-toast app-banner',
      htmlAttributes: { 'data-testid': b.testId }, onDidDismiss: () => done(),
      buttons: [
        { text: b.action, handler: b.onAction, htmlAttributes: { 'data-testid': `${b.testId}-do` } },
        { icon: closeOutline, role: 'cancel', htmlAttributes: { 'aria-label': b.close, 'data-testid': `${b.testId}-close` } },
      ],
    }));
  }, [present]);
}
