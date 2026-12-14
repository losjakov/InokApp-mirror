import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { IonButton, IonIcon } from '@ionic/react';
import { calendarOutline } from 'ionicons/icons';
import { calendarStrip, calendarView, kyivToday } from '@/data/live/streams';
import { addDays, inRange, prefetchOnce } from '@/data/repo/calendar';
import { calendarPath } from '@/app/linkRoute';
import { openLink } from '@/native/intents';
import { useApp } from '@/state/AppContext';
import { CalBody, CalHeading, CalStep, plainDateLine } from './CalDay';
import { useHoldHeight } from './useSwap';
import { HtmlLite } from './HtmlLite';
import { MoreButton } from './MoreButton';
import { NetNotice } from './NetNotice';
import { useCal } from './useCal';

/** A-152 (cloud_43): the calendar's source when only `live.status.calendar` is known (the R-80 day names its own) */
export const CALENDAR_SOURCE = 'https://blagovist.info/';

/**
 * cloud_49 T6 (A-218 + the «Сьогодні» amendment): THE calendar block of «Головна» and «Трансляції» (replaces CalendarStrip). Its own day =
 * the site's day (`live.status.calendar.date` - after 16:00 Kyiv already tomorrow, and the block says so), else the Kyiv day.
 * Folded: the date line with ‹ › (any day of the range; «Сьогодні» only off its own day), the heading (red + «свято» on a red day);
 * «Читати повністю» unfolds the chips, the week, «Святі дня», «Читання дня», the source; «Весь календар» under it ALWAYS (the page on the
 * shown day). Offline: kept days; a day not kept = the standing offline notice. Nothing kept and the site silent on its own day = the
 * old `live.status.calendar` text (old builds' field, never removed). No read-aloud here (A-222 (3)).
 */
export function CalendarBlock() {
  const { t, live, db, lang } = useApp();
  const navigate = useNavigate();
  useEffect(() => { prefetchOnce(db, lang); }, [db, lang]); // A-219: this and the next month kept for offline, once a day
  const own = live?.status.calendar?.date ?? kyivToday();
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const date = picked ?? own;
  // A-250: the shown day = the last READY one (`vkey`); the next replaces it in one commit, the arrows keep its range
  const sw = useCal('day', date);
  const got = sw.value;
  const shown = sw.vkey?.split('|')[1] ?? date;
  const day = got && 'data' in got ? got.data : null;
  const range = day?.range ?? (got && 'outside' in got ? got.outside : null);
  const step = (n: number) => { const d = addDays(date, n); return inRange(d, range) ? () => setPicked(d === own ? null : d) : null; };
  const box = useHoldHeight<HTMLElement>(sw.vkey);
  const full = (
    <IonButton className="cal-full" fill="clear" expand="block" onClick={() => navigate(calendarPath(date))} data-testid="calendar-full">
      <IonIcon slot="start" icon={calendarOutline} aria-hidden="true" />{t('calendar.full')}
    </IonButton>
  );
  if (!day && shown === own && got && sw.ready) return <LegacyCalendar>{full}</LegacyCalendar>;
  return (
    <section ref={box} className="streams__cal cal cal--block" aria-label={t('streams.calendar')} data-testid="calendar" data-date={shown} data-ready={sw.ready ? '1' : '0'}>
      {shown > kyivToday() && shown === own && <p className="cal__note" data-testid="calendar-tomorrow">{t('calendar.tomorrow')}</p>}
      <CalStep line={day?.date_line.text ?? plainDateLine(shown, lang)} red={day?.red} onPrev={step(-1)} onNext={step(1)} prevLabel={t('calendar.prev_day')} nextLabel={t('calendar.next_day')}
        onToday={date !== own ? () => setPicked(null) : null} testId="cal-day" busy={sw.slow} />
      {day && <CalHeading day={day} />}
      {!day && got && 'offline' in got && <NetNotice failure="offline" testId="calendar-offline" />}
      {!day && got && 'outside' in got && <p className="cal__note" data-testid="calendar-range">{t('calendar.range', { first: got.outside.first, last: got.outside.last })}</p>}
      {day && open && <CalBody day={day} />}
      {day && <MoreButton label={open ? t('common.collapse') : t('card.read_full')} onClick={() => setOpen((o) => !o)} expanded={open} testId="calendar-toggle" />}
      {full}
    </section>
  );
}

/** the pre-R-80 rendering of `live.status.calendar` (A-25 #5 / D7): the /live/ paragraphs folded / unfolded, else the one-line strip */
function LegacyCalendar({ children }: { children: ReactNode }) {
  const { t, lang, live } = useApp();
  const [open, setOpen] = useState(false);
  const cal = live?.status.calendar ?? null;
  const view = useMemo(() => calendarView(cal, lang), [cal, lang]);
  const line = useMemo(() => (view ? null : calendarStrip(cal, lang)), [view, cal, lang]);
  if (!view && !line) return null;
  return (
    <section className="streams__cal cal cal--block" aria-label={t('streams.calendar')} data-testid="calendar" data-legacy="1">
      {view?.tomorrow && <p className="cal__note" data-testid="calendar-tomorrow">{t('calendar.tomorrow')}</p>}
      {view
        ? <HtmlLite html={(open ? view.paragraphs : view.paragraphs.slice(0, view.summary)).join('')} className="cal__body selectable" />
        : <p className="cal__body"><strong>{line!.date}</strong> · {line!.first}{open && line!.rest ? ` ${line!.rest}` : ''}</p>}
      {open && (
        <p className="cal__source" data-testid="calendar-source"><span aria-hidden="true">{t('calendar.source')}</span>
          <a href={CALENDAR_SOURCE} onClick={(e) => { e.preventDefault(); void openLink(CALENDAR_SOURCE, lang); }} aria-label={`${t('calendar.source')}blagovist.info`} data-testid="calendar-source-link">blagovist.info</a>
        </p>
      )}
      {(view ? view.paragraphs.length > view.summary : !!line?.rest) && (
        <MoreButton label={open ? t('common.collapse') : t('card.read_full')} onClick={() => setOpen((o) => !o)} expanded={open} testId="calendar-toggle" />
      )}
      {children}
    </section>
  );
}

