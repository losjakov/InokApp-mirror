import type { Db } from '@/data/db/types';
import type { CalDay, CalMonth, CalRange, CalYear } from '@/data/api/types';
import { ApiError } from '@/data/api/client';
import { dataSource } from '@/data/source';
import { kyivDay } from '@/data/period';
import type { Lang } from '@/i18n';
import { cacheGet, cacheSet } from './cache';

/**
 * R-80 (cloud_49 T6, A-218 / A-219): the calendar's day / month / year. Each answer is KEPT with its `version` (cache key per kind, key,
 * language) and shown at once; the server's answer replaces it only when the version moved. A 404 outside the stored range = `{range}`
 * read from the message («stored <first>..<last>») - the page says «Календар доступний з … по …», never a dead screen.
 */
export type CalKind = 'day' | 'month' | 'year';
type Of<K extends CalKind> = K extends 'day' ? CalDay : K extends 'month' ? CalMonth : CalYear;
const PARAM: Record<CalKind, string> = { day: 'date', month: 'ym', year: 'y' };
/** THE request of a part (the live client and the fixtures read the same string) */
export const calendarQs = (kind: CalKind, key: string, lang: Lang): string => `calendar/${kind}?${PARAM[kind]}=${key}&lang=${lang}`;
const ck = (kind: CalKind, key: string, lang: Lang) => `cal:${kind}:${key}:${lang}`;

/** the kept answer (null = never received) */
export const keptCal = async <K extends CalKind>(db: Db, kind: K, key: string, lang: Lang): Promise<Of<K> | null> =>
  (await cacheGet<Of<K>>(db, ck(kind, key, lang)))?.value ?? null;

/** «stored 2025-01-01..2027-12-31» -> the range; anything else -> null */
export const rangeOf404 = (e: unknown): CalRange | null => {
  if (!(e instanceof ApiError) || e.status !== 404) return null;
  const m = /(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})/.exec(e.message ?? '');
  return m ? { first: m[1], last: m[2] } : null;
};

export type CalAnswer<K extends CalKind> = { data: Of<K> } | { outside: CalRange } | { offline: true };
/** the server's answer, kept when its version moved; a failure = the kept one, else `outside` (404) or `offline` */
export async function loadCal<K extends CalKind>(db: Db, kind: K, key: string, lang: Lang): Promise<CalAnswer<K>> {
  try {
    const a = await dataSource().calendar<Of<K>>(calendarQs(kind, key, lang));
    const kept = await keptCal(db, kind, key, lang);
    if (kept?.version !== a.version) await cacheSet(db, ck(kind, key, lang), a);
    return { data: a };
  } catch (e) {
    const kept = await keptCal(db, kind, key, lang);
    if (kept) return { data: kept };
    const r = rangeOf404(e);
    return r ? { outside: r } : { offline: true };
  }
}

/** the days of a month («2026-12» -> 31 ISO dates) */
export const monthDays = (ym: string): string[] => {
  const [y, m] = ym.split('-').map(Number);
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`);
};
/** ±n days / months on the calendar (UTC arithmetic on ISO dates - no time zone can shift a day) */
export const addDays = (date: string, n: number): string => new Date(Date.parse(`${date}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const addMonths = (ym: string, n: number): string => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};
export const inRange = (key: string, r: CalRange | null | undefined): boolean =>
  !r || (key.length === 10 ? key >= r.first && key <= r.last : key.length === 7 ? key >= r.first.slice(0, 7) && key <= r.last.slice(0, 7) : key >= r.first.slice(0, 4) && key <= r.last.slice(0, 4));

/** A-219 (offline): the current and the next month - their month answers, then the days not kept yet AND (C12) today + 7 days again even when kept
 *  (a day the site corrected later) - SEQUENTIALLY, `gapMs` apart,
 *  at most once a Kyiv day per language; the first failure stops the run (offline / the site silent: the next day tries again). */
export const PREFETCH_GAP_MS = 1500;
const prefetchKey = (lang: Lang) => `cal:prefetch:${lang}`;
let running: Promise<unknown> | null = null;
/** asked by «Головна» (its block) and the calendar page: ONE run at a time */
export const prefetchOnce = (db: Db, lang: Lang): void => { if (!running) running = prefetchCalendar(db, lang).finally(() => { running = null; }); };
export async function prefetchCalendar(db: Db, lang: Lang, now: Date = new Date(), gapMs = PREFETCH_GAP_MS,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<{ asked: number; done: boolean }> {
  const today = kyivDay(now);
  if ((await cacheGet<string>(db, prefetchKey(lang)))?.value === today) return { asked: 0, done: true };
  let asked = 0;
  const ask = async <K extends CalKind>(kind: K, key: string): Promise<Of<K>> => {
    if (asked++) await wait(gapMs);
    const a = await dataSource().calendar<Of<K>>(calendarQs(kind, key, lang));
    if ((await keptCal(db, kind, key, lang))?.version !== a.version) await cacheSet(db, ck(kind, key, lang), a);
    return a;
  };
  try {
    const ym = today.slice(0, 7);
    for (const m of [ym, addMonths(ym, 1)]) {
      const month = await ask('month', m);
      for (const d of month.days.map((x) => x.date)) if ((d >= today && d <= addDays(today, 7)) || !(await keptCal(db, 'day', d, lang))) await ask('day', d);
    }
  } catch {
    return { asked, done: false };
  }
  await cacheSet(db, prefetchKey(lang), today);
  return { asked, done: true };
}
