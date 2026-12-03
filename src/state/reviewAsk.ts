import { Preferences } from '@capacitor/preferences';

/**
 * cloud_41 (A-133 C2) «БЕРЕЖНО»: when the app asks the STORE for its own rating window (Play In-App Review / StoreKit) - never a window of
 * ours, never from a button, no «do you like it?». ONE pure function: the request goes only when EVERY condition holds; the store then
 * decides alone whether anything shows (nothing is assumed about the result). The counters live on the phone only (nothing is sent).
 */
export const DAY_MS = 24 * 60 * 60 * 1000;
export const REVIEW_MIN_DAYS = 7; // since the first start
export const REVIEW_MIN_CARDS = 10; // meaningful actions (InokSite 588, cloud_47: cards + publications read to the end + broadcasts opened)
export const REVIEW_PAUSE_DAYS = 120; // since OUR last request

/** `cardsOpened` = the 1.0.15-1.0.19 counter, carried over as it stands (never reset); `reads` / `streams` = 588's new actions (cloud_47) */
export interface ReviewMarks { firstStartAt: number | null; cardsOpened: number; askedAt: number | null; reads?: number; streams?: number }
/** InokSite 588 (cloud_47, T14): the «meaningful actions» - a monastery card opened, a publication / video / news read to its END (A-141's
 *  reading place reached the end: what follows the text came into view, or its last block stayed in view - the app's own «finished»), a
 *  broadcast opened; together >= REVIEW_MIN_CARDS */
export const meaningful = (m: Pick<ReviewMarks, 'cardsOpened' | 'reads' | 'streams'>): number => m.cardsOpened + (m.reads ?? 0) + (m.streams ?? 0);
export interface ReviewMoment {
  now: number;
  /** the person has just come back to «Головна» (from another screen) */
  backOnHome: boolean;
  /** an open sheet / dialog / the reserve door / the first-run screen = never */
  overlay: boolean; door: boolean; firstRun: boolean;
  online: boolean;
  /** Android: a Play install only (iOS: the App Store / TestFlight decide themselves) */
  fromStore: boolean;
}

/** THE rule: true = ask the store now. Each false condition = no request (unit `reviewAsk`: a table, the 119th / 120th day). */
export function reviewDue(m: ReviewMarks, x: ReviewMoment): boolean {
  return m.firstStartAt != null && x.now - m.firstStartAt >= REVIEW_MIN_DAYS * DAY_MS
    && meaningful(m) >= REVIEW_MIN_CARDS
    && x.backOnHome && !x.overlay && !x.door && !x.firstRun
    && x.online && x.fromStore
    && (m.askedAt == null || x.now - m.askedAt >= REVIEW_PAUSE_DAYS * DAY_MS);
}

const KEY = 'review_marks';
export async function loadReviewMarks(): Promise<ReviewMarks> {
  try {
    const v = JSON.parse((await Preferences.get({ key: KEY })).value ?? '{}') as Partial<ReviewMarks> & { readIds?: number[] };
    const n = (x: unknown) => (typeof x === 'number' ? x : 0);
    return { firstStartAt: typeof v.firstStartAt === 'number' ? v.firstStartAt : null, cardsOpened: n(v.cardsOpened),
      askedAt: typeof v.askedAt === 'number' ? v.askedAt : null, reads: n(v.reads), streams: n(v.streams), ...(Array.isArray(v.readIds) ? { readIds: v.readIds } : {}) };
  } catch { return { firstStartAt: null, cardsOpened: 0, askedAt: null, reads: 0, streams: 0 }; }
}
const saveReviewMarks = (m: ReviewMarks) => Preferences.set({ key: KEY, value: JSON.stringify(m) });
/** every start: the first one is remembered (1.0.15 counts from its own first start) */
export async function noteStart(now = Date.now()): Promise<void> {
  const m = await loadReviewMarks();
  if (m.firstStartAt == null) await saveReviewMarks({ ...m, firstStartAt: now });
}
/** a monastery card opened */
export async function noteCardOpened(): Promise<void> {
  const m = await loadReviewMarks();
  if (m.cardsOpened < 1000) await saveReviewMarks({ ...m, cardsOpened: m.cardsOpened + 1 });
}
/** 588: a publication / video / news read to its end - once per item (the last 100 ids remembered: a re-read is not a new action) */
export async function noteArticleRead(id: number): Promise<void> {
  const m = (await loadReviewMarks()) as ReviewMarks & { readIds?: number[] };
  const ids = m.readIds ?? [];
  if (ids.includes(id) || (m.reads ?? 0) >= 1000) return;
  await Preferences.set({ key: KEY, value: JSON.stringify({ ...m, reads: (m.reads ?? 0) + 1, readIds: [...ids, id].slice(-100) }) });
}
/** 588: a broadcast opened (a stream row's own action) */
export async function noteStreamOpened(): Promise<void> {
  const m = await loadReviewMarks();
  if ((m.streams ?? 0) < 1000) await saveReviewMarks({ ...m, streams: (m.streams ?? 0) + 1 });
}

let asking = false; // one request per moment, whatever re-renders (pre-mortem P4)
/**
 * The moment «back on Головна»: the marks are read, the rule decides, and ONLY then the store is asked - the «asked» date written BEFORE
 * the bridge call (a crash inside the store's window never asks again the next day). Returns whether the bridge was called.
 */
export async function maybeAskReview(moment: Omit<ReviewMoment, 'now'> & { now?: number }, ask: () => Promise<unknown>): Promise<boolean> {
  if (asking) return false;
  asking = true;
  try {
    const now = moment.now ?? Date.now();
    const m = await loadReviewMarks();
    if (!reviewDue(m, { ...moment, now })) return false;
    await saveReviewMarks({ ...m, askedAt: now });
    await ask().catch(() => undefined);
    return true;
  } finally { asking = false; }
}
