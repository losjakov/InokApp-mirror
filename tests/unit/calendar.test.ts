import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { freshDb, serveFixtures } from './helpers';
import { addDays, addMonths, calendarQs, inRange, keptCal, loadCal, monthDays, prefetchCalendar, rangeOf404 } from '@/data/repo/calendar';
import { ApiError } from '@/data/api/client';
import { linkTarget } from '@/data/links/router';
import { biblePath } from '@/app/linkRoute';
import { dataSource } from '@/data/source';
import { viewsPath, viewLine } from '@/data/repo/views';
import { dayLead } from '@/components/CalDay';
import { lead, monthLine, viewOfKey, weekdays } from '@/pages/Calendar';
import type { CalDay } from '@/data/api/types';

// cloud_49 T6 (A-218 / A-219, R-80): the calendar's data - kept with its version, the 404 range, the prefetch, the routes, the eye
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const fx = JSON.parse(readFileSync('fixtures/calendar.json', 'utf8')) as Record<string, CalDay>;

describe('R-80 data', () => {
  it('THE request strings', () => {
    expect(calendarQs('day', '2026-12-13', 'uk')).toBe('calendar/day?date=2026-12-13&lang=uk');
    expect(calendarQs('month', '2026-12', 'ru')).toBe('calendar/month?ym=2026-12&lang=ru');
    expect(calendarQs('year', '2026', 'en')).toBe('calendar/year?y=2026&lang=en');
  });
  it('a day: kept with its version, offline = the kept one, never received offline = offline', async () => {
    serveFixtures();
    const { db } = await freshDb();
    expect(await keptCal(db, 'day', '2026-12-13', 'uk')).toBeNull();
    const a = await loadCal(db, 'day', '2026-12-13', 'uk');
    expect('data' in a && a.data.version).toBe(fx['day|2026-12-13|uk'].version);
    expect((await keptCal(db, 'day', '2026-12-13', 'uk'))?.main?.text).toBe('Апостола Андрія Первозванного');
    vi.stubGlobal('fetch', async () => { throw new TypeError('offline'); });
    const b = await loadCal(db, 'day', '2026-12-13', 'uk');
    expect('data' in b && b.data.red).toBe(true);
    expect(await loadCal(db, 'day', '2026-12-20', 'uk')).toEqual({ offline: true });
  });
  it('404 outside the range = the range from the message (never a dead screen)', async () => {
    expect(rangeOf404(new ApiError(404, 'not_found', 'stored 2025-01-01..2027-12-31'))).toEqual({ first: '2025-01-01', last: '2027-12-31' });
    expect(rangeOf404(new ApiError(500, 'x', 'stored 2025-01-01..2027-12-31'))).toBeNull();
    expect(rangeOf404(new TypeError('offline'))).toBeNull();
    serveFixtures(); // the fixtures answer as the server: fixtures/calendar.json «404» = the live answer of 1990-01-01
    const { db } = await freshDb();
    expect(await loadCal(db, 'day', '1990-01-01', 'uk')).toEqual({ outside: { first: '2025-01-01', last: '2027-12-31' } });
  });
  it('a moved version replaces the kept day; the same version is not written again', async () => {
    const { db } = await freshDb();
    const day = fx['day|2026-12-13|uk'];
    let v = day.version;
    vi.spyOn(dataSource(), 'calendar').mockImplementation(async () => ({ ...day, version: v }) as never);
    await loadCal(db, 'day', day.date, 'uk');
    const run = vi.spyOn(db, 'run');
    await loadCal(db, 'day', day.date, 'uk');
    expect(run).not.toHaveBeenCalled();
    v = 'ffffffffffffffff';
    await loadCal(db, 'day', day.date, 'uk');
    expect((await keptCal(db, 'day', day.date, 'uk'))?.version).toBe(v);
  });
  it('dates: days of a month, ±days across a year, ±months, the range check per kind', () => {
    expect(monthDays('2026-02')).toHaveLength(28);
    expect(monthDays('2028-02')).toHaveLength(29);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-29', -1)).toBe('2026-03-28');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2025-01', -1)).toBe('2024-12');
    const r = { first: '2025-01-01', last: '2027-12-31' };
    expect([inRange('2024-12-31', r), inRange('2025-01-01', r), inRange('2027-12', r), inRange('2028-01', r), inRange('2027', r), inRange('2028', r), inRange('2030-01-01', null)])
      .toEqual([false, true, true, false, true, false, true]);
  });
});

describe('prefetch (A-219): the current and next month, sequential, >= 1.5 s apart, once a day, stops on the first failure', () => {
  it('asks month then the missing days, one after another, then not again the same Kyiv day', async () => {
    const asked: string[] = [];
    const month = (ym: string) => ({ ym, lang: 'uk', range: { first: '2025-01-01', last: '2027-12-31' }, days: monthDays(ym).slice(0, 2).map((date) => ({ date })), site_url: '', version: ym });
    vi.spyOn(dataSource(), 'calendar').mockImplementation(async (qs: string) => {
      const q = new URLSearchParams(qs.split('?')[1]); asked.push(qs);
      return (q.get('ym') ? month(q.get('ym')!) : { date: q.get('date'), version: 'v' + q.get('date') }) as never;
    });
    const { db } = await freshDb();
    await loadCal(db, 'day', '2026-12-01', 'uk'); asked.length = 0; // one day already kept: not asked again
    const gaps: number[] = [];
    const r = await prefetchCalendar(db, 'uk', new Date('2026-12-13T10:00:00Z'), 1500, async (ms) => { gaps.push(ms); });
    expect(asked).toEqual(['calendar/month?ym=2026-12&lang=uk', 'calendar/day?date=2026-12-02&lang=uk', 'calendar/month?ym=2027-01&lang=uk',
      'calendar/day?date=2027-01-01&lang=uk', 'calendar/day?date=2027-01-02&lang=uk']);
    expect(gaps).toEqual([1500, 1500, 1500, 1500]);
    expect(r).toEqual({ asked: 5, done: true });
    expect(await prefetchCalendar(db, 'uk', new Date('2026-12-13T20:00:00Z'), 0, async () => undefined)).toEqual({ asked: 0, done: true });
  });
  it('C12: today and the 7 days after it are asked again even when kept (8 a day at most); a moved day replaces the kept one', async () => {
    let v = 'old'; const asked: string[] = [];
    vi.spyOn(dataSource(), 'calendar').mockImplementation(async (qs: string) => {
      const q = new URLSearchParams(qs.split('?')[1]); const ym = q.get('ym'); if (!ym) asked.push(q.get('date')!);
      return (ym ? { ym, days: monthDays(ym).map((date) => ({ date })), version: ym } : { date: q.get('date'), version: v }) as never;
    });
    const { db } = await freshDb();
    await prefetchCalendar(db, 'uk', new Date('2026-12-26T10:00:00Z'), 0, async () => undefined);
    expect(asked).toHaveLength(62); asked.length = 0; v = 'corrected';
    await prefetchCalendar(db, 'uk', new Date('2026-12-27T10:00:00Z'), 0, async () => undefined);
    expect(asked).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect([(await keptCal(db, 'day', '2027-01-03', 'uk'))?.version, (await keptCal(db, 'day', '2027-01-04', 'uk'))?.version]).toEqual(['corrected', 'old']);
  });
  it('offline: one ask, stopped, tried again later', async () => {
    let n = 0;
    vi.spyOn(dataSource(), 'calendar').mockImplementation(async () => { n++; throw new TypeError('offline'); });
    const { db } = await freshDb();
    expect(await prefetchCalendar(db, 'uk', new Date('2026-12-13T10:00:00Z'), 0, async () => undefined)).toEqual({ asked: 1, done: false });
    expect(n).toBe(1);
    await prefetchCalendar(db, 'uk', new Date('2026-12-13T11:00:00Z'), 0, async () => undefined);
    expect(n).toBe(2);
  });
});

describe('the page, the links, the eye', () => {
  it('the route key decides the view; none = the current month (A-278)', () => {
    expect(viewOfKey(undefined, '2026-12-13')).toEqual({ view: 'month', date: '2026-12-13' });
    expect(viewOfKey('2027-01-07', '2026-12-13')).toEqual({ view: 'day', date: '2027-01-07' });
    expect(viewOfKey('2026-12', '2026-12-13')).toEqual({ view: 'month', date: '2026-12-13' });
    expect(viewOfKey('2027-01', '2026-12-13')).toEqual({ view: 'month', date: '2027-01-01' });
    expect(viewOfKey('2027', '2026-12-13')).toEqual({ view: 'year', date: '2027-01-01' });
  });
  it('Monday-first grid, the month line, the weekday words of the language', () => {
    expect(lead('2026-12')).toBe(1); // 1 Dec 2026 = Tuesday
    expect(lead('2026-06')).toBe(0);
    expect(monthLine('2026-12', 'uk')).toMatch(/^Грудень 2026/);
    expect(weekdays('en')).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  });
  it('inok.info/calendar/... opens the app\'s page (day, month, year, bare)', () => {
    expect(linkTarget('https://inok.info/calendar/2027-01-07/')).toEqual({ kind: 'calendar', key: '2027-01-07' });
    expect(linkTarget('https://inok.info/calendar/2026-12/')).toEqual({ kind: 'calendar', key: '2026-12' });
    expect(linkTarget('https://inok.info/calendar/2026/')).toEqual({ kind: 'calendar', key: '2026' });
    expect(linkTarget('https://inok.info/calendar/')).toEqual({ kind: 'calendar', key: null });
    // cloud_49 T11 (A-220 (6)): the reader's pages, the reading and the text kept for the route
    expect(linkTarget('https://inok.info/bible/')).toEqual({ kind: 'bible', slug: null, ch: null, r: null, lang: null });
    expect(linkTarget('https://inok.info/bible/mt/')).toEqual({ kind: 'bible', slug: 'mt', ch: null, r: null, lang: null });
    expect(linkTarget('https://inok.info/bible/jn/21/?r=15-25#reading')).toEqual({ kind: 'bible', slug: 'jn', ch: 21, r: '15-25', lang: null });
    expect(biblePath({ slug: 'jn', ch: 21, r: '15-25', lang: 'ru' })).toBe('/bible/jn/21?r=15-25&lang=ru');
    expect(biblePath({ slug: 'mt', ch: null, r: null, lang: null })).toBe('/bible/mt');
    expect(biblePath({ slug: null, ch: null, r: null, lang: null })).toBe('/bible');
    expect(linkTarget('https://inok.info/calendar/x/')).toBeNull();
  });
  it('the day\'s eye = calendar/<date>/views, the Integrity line view|calendar|<date>|<install>', () => {
    expect(viewsPath({ kind: 'calendar', date: '2026-12-13' })).toBe('calendar/2026-12-13/views');
    expect(viewLine({ kind: 'calendar', date: '2026-12-13' }, 'i1')).toEqual(['view', 'calendar', '2026-12-13', 'i1']);
    expect(viewsPath({ kind: 'article', id: 5 })).toBe('articles/5/views');
    expect(viewsPath({ kind: 'monastery', code: 37 })).toBe('monasteries/37/views');
  });
  it('A-261 (4): the chips are one paragraph «Глас N. Піст. food.» in this order', () => {
    expect(dayLead(fx['day|2026-12-13|uk'])).toEqual({ tone: 'Глас 3.', fast: 'Різдвяний піст.', food: 'Риба, морепродукти та олія. Дозволяється вино.' });
  });
  it('no read-aloud anywhere on the calendar (A-222 amended); CalendarStrip is gone (ONE component)', () => {
    const src = ['src/components/CalendarBlock.tsx', 'src/components/CalDay.tsx', 'src/pages/Calendar.tsx'].map((p) => readFileSync(p, 'utf8')).join('\n');
    expect(src).not.toMatch(/speech|tts|Слухати|listen/i);
    expect(readFileSync('src/pages/Home.tsx', 'utf8')).toContain('<CalendarBlock />');
    expect(readFileSync('src/pages/Streams.tsx', 'utf8')).not.toContain('CalendarBlock'); // A-278 (7)
    expect(readFileSync('src/pages/Calendar.tsx', 'utf8')).toContain('prefetchOnce('); // «Головна»'s block and this page keep the months
    expect(() => readFileSync('src/components/CalendarStrip.tsx')).toThrow();
  });
});
