import { IonContent, IonLabel, IonPage, IonSegment, IonSegmentButton } from '@ionic/react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useSwipe } from '@/components/useSwipe';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { calendarPath } from '@/app/linkRoute';
import { PageHeader } from '@/components/PageHeader';
import { ShareFooter } from '@/components/ShareFooter';
import { NetNotice } from '@/components/NetNotice';
import { CalBody, CalHead, CalStep, plainDateLine } from '@/components/CalDay';
import { useCal } from '@/components/useCal';
import { useViewsEye } from '@/components/ViewsEye';
import { kyivToday } from '@/data/live/streams';
import { addDays, addMonths, inRange, monthDays, prefetchOnce, type CalAnswer, type CalKind } from '@/data/repo/calendar';
import type { CalRange } from '@/data/api/types';
import type { Lang } from '@/i18n';
import { useApp } from '@/state/AppContext';

type View = 'day' | 'month' | 'year';
/** the route's key: YYYY-MM-DD = the day, YYYY-MM = the month, YYYY = the year; none = the current month (A-278 (1)); `day` = the shown day of the place that opened the month */
export function viewOfKey(key: string | undefined, today: string, day?: string): { view: View; date: string } {
  if (key && /^\d{4}-\d{2}-\d{2}$/.test(key)) return { view: 'day', date: key };
  if (key && day?.startsWith(`${key}-`)) return { view: 'month', date: day };
  if (key && /^\d{4}-\d{2}$/.test(key)) return { view: 'month', date: key === today.slice(0, 7) ? today : `${key}-01` };
  if (key && /^\d{4}$/.test(key)) return { view: 'year', date: key === today.slice(0, 4) ? today : `${key}-01-01` };
  return { view: 'month', date: today };
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmt = (lang: Lang, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang, { ...o, timeZone: 'UTC' });
const utc = (d: string) => new Date(`${d}T12:00:00Z`);
export const monthLine = (ym: string, lang: Lang): string => cap(fmt(lang, { month: 'long', year: 'numeric' }).format(utc(`${ym}-01`)));
/** Monday-first weekday initials of the language */
export const weekdays = (lang: Lang): string[] => Array.from({ length: 7 }, (_, i) => fmt(lang, { weekday: 'short' }).format(utc(`2024-01-0${i + 1}`)));
/** the grid's leading blanks: Monday = 0 */
export const lead = (ym: string): number => (utc(`${ym}-01`).getUTCDay() + 6) % 7;

/**
 * cloud_49 T6 (A-219 + the «Сьогодні» amendment, A-223 words): the calendar page. «День» = the block's parts unfolded (nothing folds here),
 * ‹ › + a swipe + the icon to its month, the day's eye (`calendar/<date>/views`), share = the day's page.
 * «Місяць» = the grid (red days, today's ring, the chosen day, a fast dot) + the day list. «Рік» = ONLY `calendar/year`: 12 month tiles
 * (red days) + the great feasts + the fasts. The way back only while another day / month / year is shown. Offline: what is kept; else the
 * standing notice; outside the stored range = «Календар доступний з … по …». No read-aloud on the calendar (A-222 amended).
 */
export function CalendarPage() {
  const { t, db, lang } = useApp();
  const { key } = useParams();
  const today = kyivToday();
  useEffect(() => { prefetchOnce(db, lang); }, [db, lang]); // A-278 (7): «Головна» and this page keep the two months for offline
  // A-278 (6): a day opened from the month / the year, a month from the year = a history entry (its own page of the stack: Back finds the month
  // as it was, scrolled); leafing, the tabs, the way back stay in the page. `at` = the last address of its OWN (another page may be in front);
  // the same address opened again from inside (22.12 -> its month -> 22.12) is one page with two entries: each entry's view and place are kept
  const live = useLocation(), navigate = useNavigate();
  const own = live.pathname.replace(/\/$/, '') === calendarPath(key);
  const of = (l: typeof live) => ({ at: l.key, ...viewOfKey(key, today, (l.state as { day?: string } | null)?.day) });
  const [st, setSt] = useState(() => of(live));
  const content = useRef<HTMLIonContentElement>(null);
  const kept = useRef(new Map<string, { view: View; date: string; top: number }>());
  const scroller = useRef<HTMLElement | null>(null);
  useEffect(() => { void content.current?.getScrollElement().then((e) => { scroller.current = e; }); }, []);
  const [seen, setSeen] = useState(live.key);
  if (own && live.key !== seen) setSeen(live.key);
  useLayoutEffect(() => {
    if (st.at === seen) return;
    const was = kept.current.get(seen);
    setSt(was ? { at: seen, view: was.view, date: was.date } : of(live));
    const top = was?.top ?? 0;
    requestAnimationFrame(() => requestAnimationFrame(() => { scroller.current?.scrollTo({ top }); }));
  }, [seen]); // eslint-disable-line react-hooks/exhaustive-deps -- once per entry
  const go = (view: View, date: string) => setSt({ at: st.at, view, date });
  const open = (view: 'day' | 'month', date: string) => {
    kept.current.set(st.at, { view: st.view, date: st.date, top: scroller.current?.scrollTop ?? 0 });
    navigate(calendarPath(view === 'day' ? date : date.slice(0, 7)), view === 'month' ? { state: { day: date } } : undefined);
  };
  return (
    <IonPage>
      <PageHeader title={t('streams.calendar')} />
      <IonContent ref={content} className="calpage">
        <div className="calpage__in">
          <IonSegment value={st.view} onIonChange={(e) => go(e.detail.value as View, st.date)} aria-label={t('calendar.views')} data-testid="cal-views">
            {(['day', 'month', 'year'] as const).map((v) => <IonSegmentButton key={v} value={v} data-testid={`cal-view-${v}`}><IonLabel>{t(`calendar.${v}`)}</IonLabel></IonSegmentButton>)}
          </IonSegment>
          {st.view === 'day' && <DayView date={st.date} today={today} go={go} />}
          {st.view === 'month' && <MonthView date={st.date} today={today} go={go} open={open} />}
          {st.view === 'year' && <YearView date={st.date} today={today} go={go} open={open} />}
        </div>
      </IonContent>
    </IonPage>
  );
}

type ViewProps = { date: string; today: string; go: (v: View, d: string) => void };
type OpenProps = ViewProps & { open: (v: 'day' | 'month', d: string) => void };

/** what a part says when it has no data: the offline notice, the range line, or nothing while it is asked */
function Missing({ got, testId }: { got: CalAnswer<CalKind> | null; testId: string }) {
  const { t } = useApp();
  if (got && 'outside' in got) return <p className="calpage__range" data-testid="calendar-range">{t('calendar.range', { first: got.outside.first, last: got.outside.last })}</p>;
  return <NetNotice failure={got && 'offline' in got ? 'offline' : null} testId={testId} />;
}
const rangeOf = (got: CalAnswer<CalKind> | null): CalRange | null => (got && 'data' in got ? got.data.range : got && 'outside' in got ? got.outside : null);

function DayView({ date, today, go }: ViewProps) {
  const { t, lang } = useApp();
  const sw = useCal('day', date); // A-250: the shown day = the last ready one; the next replaces it in one commit
  const got = sw.value;
  const shown = sw.vkey?.split('|')[1] ?? date;
  const day = got && 'data' in got ? got.data : null;
  const range = rangeOf(got);
  const root = useRef<HTMLDivElement>(null);
  const eye = useViewsEye({ kind: 'calendar', date }, root);
  const step = (n: number) => { const d = addDays(date, n); return inRange(d, range) ? () => go('day', d) : null; };
  const swipe = useSwipe((d) => step(d)?.());
  return (
    <div ref={root} className="calpage__day" data-testid="cal-day-view" data-date={shown} data-ready={sw.ready ? '1' : '0'} {...swipe}>
      <CalHead line={day?.date_line.text ?? plainDateLine(shown, lang)} day={day}
        onPrev={step(-1)} onNext={step(1)} prevLabel={t('calendar.prev_day')} nextLabel={t('calendar.next_day')}
        onToday={date !== today ? () => go('day', today) : null} testId="cal-page-day" busy={sw.slow}
        eye={eye} onMonth={() => go('month', date)} />
      {day ? <><CalBody day={day} /><ShareFooter title={day.date_line.text} url={day.site_url} /></> : <Missing got={sw.ready ? got : null} testId="calendar-offline" />}
    </div>
  );
}

function MonthView({ date, today, go, open }: OpenProps) {
  const { t, lang } = useApp();
  const sw = useCal('month', date.slice(0, 7)); // A-250: the shown month = the last ready one
  const got = sw.value;
  const ym = sw.vkey?.split('|')[1] ?? date.slice(0, 7);
  const want = date.slice(0, 7);
  const month = got && 'data' in got ? got.data : null;
  const range = rangeOf(got);
  const step = (n: number) => { const m = addMonths(want, n); return inRange(m, range) ? () => go('month', m === today.slice(0, 7) ? today : `${m}-01`) : null; };
  const byDate = new Map(month?.days.map((d) => [d.date, d]) ?? []);
  const dayWord = fmt(lang, { weekday: 'short' });
  const long = fmt(lang, { day: 'numeric', month: 'long', weekday: 'long' });
  return (
    <div className="calpage__month" data-testid="cal-month-view" data-ym={ym} data-ready={sw.ready ? '1' : '0'}>
      <CalStep line={monthLine(ym, lang)} onPrev={step(-1)} onNext={step(1)} prevLabel={t('calendar.prev_month')} nextLabel={t('calendar.next_month')}
        onToday={want !== today.slice(0, 7) ? () => go('month', today) : null} back="month" testId="cal-page-month" busy={sw.slow} />
      {month ? (
        <>
          <div className="cal-grid" role="grid" aria-label={monthLine(ym, lang)} data-testid="cal-grid">
            <div role="row" className="cal-grid__row cal-grid__head">{weekdays(lang).map((w, i) => <span role="columnheader" key={i} className={i === 6 ? 'cal--red' : ''}>{w}</span>)}</div>
            {chunk([...Array<string | null>(lead(ym)).fill(null), ...monthDays(ym)], 7).map((row, r) => (
              <div role="row" className="cal-grid__row" key={r}>
                {row.map((d, i) => {
                  if (!d) return <span role="gridcell" key={i} className="cal-grid__blank" />;
                  const m = byDate.get(d);
                  const fast = m?.fast_level != null && m.fast_level < 7;
                  const cls = ['cal-grid__day', m?.red ? 'cal--red' : '', d === today ? 'cal-grid__day--today' : '', d === date ? 'cal-grid__day--chosen' : ''].filter(Boolean).join(' ');
                  const said = [long.format(utc(d)), m?.red ? t('calendar.feast') : '', fast ? t('calendar.fast_day') : '', m?.main?.text ?? ''].filter(Boolean).join(', ');
                  return (
                    <span role="gridcell" key={i} aria-selected={d === date}>
                      <button type="button" className={cls} onClick={() => open('day', d)} aria-label={said} aria-current={d === today ? 'date' : undefined} data-testid={`cal-cell-${d}`}>
                        {Number(d.slice(8))}{fast && <span className="cal-grid__dot" aria-hidden="true" />}
                      </button>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          <ul className="cal-list" data-testid="cal-list">
            {month.days.map((d) => (
              <li key={d.date}>
                <button type="button" className={`cal-list__row${d.date === date ? ' cal-list__row--chosen' : ''}`} onClick={() => open('day', d.date)} data-testid={`cal-row-${d.date}`}>
                  <span className={`cal-list__date${d.red ? ' cal--red' : ''}`} aria-hidden="true"><b>{Number(d.date.slice(8))}</b><small>{dayWord.format(utc(d.date))}</small></span>
                  <span className="sr-only">{long.format(utc(d.date))}{d.red ? `, ${t('calendar.feast')}` : ''}. </span>
                  <span className="cal-list__text">
                    {d.main && <span className={`cal-list__main${d.red ? ' cal--red' : ''}`} lang={d.main.lang}>{d.main.text}</span>}
                    {d.food && <span className="cal-list__food" lang={d.food.lang}>{d.food.text}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <ShareFooter title={monthLine(ym, lang)} url={month.site_url} />
        </>
      ) : <Missing got={sw.ready ? got : null} testId="calendar-offline" />}
    </div>
  );
}
const chunk = <T,>(a: T[], n: number): T[][] => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

function YearView({ date, today, go, open }: OpenProps) {
  const { t, lang } = useApp();
  const sw = useCal('year', date.slice(0, 4)); // A-250: the shown year = the last ready one
  const got = sw.value;
  const y = sw.vkey?.split('|')[1] ?? date.slice(0, 4);
  const want = date.slice(0, 4);
  const year = got && 'data' in got ? got.data : null;
  const range = rangeOf(got);
  const step = (n: number) => { const v = String(Number(want) + n); return inRange(v, range) ? () => go('year', v === today.slice(0, 4) ? today : `${v}-01-01`) : null; };
  const red = new Set(year?.red_days ?? []);
  const mName = fmt(lang, { month: 'long' });
  const dm = fmt(lang, { day: 'numeric', month: 'long' });
  const feasts = year ? [...(year.pascha ? [year.pascha] : []), ...year.feasts].sort((a, b) => a.date.localeCompare(b.date)) : [];
  return (
    <div className="calpage__year" data-testid="cal-year-view" data-y={y} data-ready={sw.ready ? '1' : '0'}>
      <CalStep line={y} onPrev={step(-1)} onNext={step(1)} prevLabel={t('calendar.prev_year')} nextLabel={t('calendar.next_year')}
        onToday={want !== today.slice(0, 4) ? () => go('year', today) : null} back="year" testId="cal-page-year" busy={sw.slow} />
      {year ? (
        <>
          <ul className="cal-tiles" data-testid="cal-tiles">
            {Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`).map((ym) => (
              <li key={ym}>
                <button type="button" className={`cal-tile${ym === today.slice(0, 7) ? ' cal-tile--now' : ''}`} onClick={() => open('month', ym === today.slice(0, 7) ? today : `${ym}-01`)} data-testid={`cal-tile-${ym}`}>
                  <span className="cal-tile__name">{cap(mName.format(utc(`${ym}-01`)))}</span>
                  <span className="cal-tile__grid" aria-hidden="true">
                    {[...Array<string | null>(lead(ym)).fill(null), ...monthDays(ym)].map((d, i) => <i key={i} className={d && red.has(d) ? 'cal--red' : undefined}>{d ? Number(d.slice(8)) : ''}</i>)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Rows head={t('calendar.feasts')} testId="cal-feasts">
            {feasts.map((f) => (
              <li key={f.date}><button type="button" className="cal-list__row" onClick={() => open('day', f.date)} data-testid={`cal-feast-${f.date}`}>
                <span className="cal-list__when">{dm.format(utc(f.date))}</span><span className="cal-list__main cal--red" lang={f.lang}>{f.text}</span>
              </button></li>
            ))}
          </Rows>
          <Rows head={t('calendar.fasts')} testId="cal-fasts">
            {year.fasts.map((f) => (
              <li key={f.from} className="cal-list__row cal-list__row--plain" data-testid="cal-fast">
                <span className="cal-list__when">{dm.format(utc(f.from))} – {dm.format(utc(f.to))}</span><span className="cal-list__main" lang={f.lang}>{f.name}</span>
              </li>
            ))}
          </Rows>
          <ShareFooter title={y} url={year.site_url} />
        </>
      ) : <Missing got={sw.ready ? got : null} testId="calendar-offline" />}
    </div>
  );
}

function Rows({ head, testId, children }: { head: string; testId: string; children: ReactNode }) {
  return (
    <section className="cal-sec" data-testid={testId}>
      <h2 className="cal-sec__h">{head}</h2>
      <ul className="cal-list">{children}</ul>
    </section>
  );
}
