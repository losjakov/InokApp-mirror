/**
 * R-77 (cloud_48, A-193 (4)): THE period of a list - days are the KYIV calendar day of `published_at` (the server's rule, item 1800
 * `2022-10-14T21:00:00Z` belongs to 2022-10-15). ONE pure module: the server query, the fixtures' server and the offline filter use it.
 */
/** `Europe/Kiev`: the zone name every engine knows (Chrome 89's ICU predates `Europe/Kyiv`; new engines keep the old name as an alias) */
export const KYIV_TZ = 'Europe/Kiev';
const dayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: KYIV_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

/** the Kyiv calendar day `YYYY-MM-DD` of an instant (an ISO string or a Date) */
export function kyivDay(at: string | Date): string {
  const parts = dayFmt.formatToParts(typeof at === 'string' ? new Date(at) : at);
  const v = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${v('year')}-${v('month')}-${v('day')}`;
}

/** A period: both ends `YYYY-MM-DD` included, either may be absent; `key` = how it was chosen (the chip's word) */
export type PeriodKey = 'all' | 'days30' | 'months12' | 'year' | 'custom';
export interface Period { key: PeriodKey; start: string | null; end: string | null; year?: number }
export const ALL_TIME: Period = { key: 'all', start: null, end: null };

/** a calendar day moved by whole days / months (UTC arithmetic on a date-only value: no zone, no DST) */
const shift = (day: string, days: number, months = 0): string => {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); // 31 March - 1 month = 28/29 February
  t.setUTCDate(Math.min(d, last) + days);
  return t.toISOString().slice(0, 10);
};

/** the quick chips: «30 днів» = today-29 ... today; «12 місяців» = today minus 12 months plus a day ... today (Kyiv days) */
export function quickPeriod(key: 'all' | 'days30' | 'months12', now: Date = new Date()): Period {
  if (key === 'all') return ALL_TIME;
  const today = kyivDay(now);
  return key === 'days30' ? { key, start: shift(today, -29), end: today } : { key, start: shift(today, 1, -12), end: today };
}
export const yearPeriod = (year: number): Period => ({ key: 'year', year, start: `${year}-01-01`, end: `${year}-12-31` });
/** «Свій період»: a pair of `type="date"` values; an end before the start is swapped; an empty pair = all time */
export function customPeriod(start: string | null, end: string | null): Period {
  const s = start || null, e = end || null;
  if (!s && !e) return ALL_TIME;
  return s && e && e < s ? { key: 'custom', start: e, end: s } : { key: 'custom', start: s, end: e };
}
/** does an item fall into the period (the Kyiv day of its `published_at`) */
export const inPeriod = (publishedAt: string, p: Pick<Period, 'start' | 'end'>): boolean => {
  if (!p.start && !p.end) return true;
  const d = kyivDay(publishedAt);
  return (!p.start || d >= p.start) && (!p.end || d <= p.end);
};
/** dd.mm.yyyy (the app's date look) of a `YYYY-MM-DD` */
export const dotted = (day: string): string => day.split('-').reverse().join('.');

/** the period in a URL (`start=` / `end=`, the key kept by `p=`) and back */
export function periodFromQuery(q: URLSearchParams): Period {
  const start = q.get('start'), end = q.get('end'), key = q.get('p') as PeriodKey | null;
  if (!start && !end) return ALL_TIME;
  const ok = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const s = ok(start), e = ok(end);
  if (key === 'year' && s && e && s.endsWith('-01-01') && e === `${s.slice(0, 4)}-12-31`) return yearPeriod(Number(s.slice(0, 4)));
  if (key === 'days30' || key === 'months12') return { key, start: s, end: e };
  return customPeriod(s, e);
}
export const periodQuery = (p: Period): string => (p.key === 'all' ? '' : `&p=${p.key}${p.start ? `&start=${p.start}` : ''}${p.end ? `&end=${p.end}` : ''}`);
