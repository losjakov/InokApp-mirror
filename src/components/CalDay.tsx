import { IonIcon } from '@ionic/react';
import { chevronBack, chevronForward, bookOutline } from 'ionicons/icons';
import type { ReactNode } from 'react';
import type { CalDay as Day } from '@/data/api/types';
import { useFollowLink } from '@/app/links';
import { openLink } from '@/native/intents';
import { useApp } from '@/state/AppContext';
import { HtmlLite } from './HtmlLite';

/**
 * cloud_49 T6 (A-218 / A-219): THE parts of a calendar day - the block of «Головна» / «Трансляції» and the page's «День» draw the same:
 * `CalStep` = ‹ the line › with 44-pt arrows (the day, the month or the year), «Сьогодні» under it only while another one is shown;
 * `CalHeading` = the main commemoration, red on a red day + the spoken word «свято»; `CalBody` = the chips (глас, піст, the food lines),
 * the week line, «Святі дня» (html-lite emphasis), «Читання дня» rows >= 48 pt (label · ref · zachalo) opening `target.site_url` through
 * THE link router (no target = plain text), the source line.
 */
/** the date line when the day's own line is not known yet - a written date, never the ISO key (A-250) */
export const plainDateLine = (date: string, lang: string): string =>
  new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));

/** A-250: the 3 px line of a SLOW swap (> 300 ms) under the date / chapter line - the old content stays above it */
export function SwapBar({ on, testId }: { on: boolean; testId: string }) {
  const { t } = useApp();
  return on ? <div className="swap-bar" role="progressbar" aria-label={t('common.loading')} data-testid={testId}><span /></div> : null;
}

export function CalStep({ line, red, onPrev, onNext, prevLabel, nextLabel, onToday, testId, busy = false, children }: {
  line: string; red?: boolean; onPrev: (() => void) | null; onNext: (() => void) | null; prevLabel: string; nextLabel: string;
  onToday: (() => void) | null; testId: string; busy?: boolean; children?: ReactNode;
}) {
  const { t } = useApp();
  return (
    <div className="cal-step" data-testid={testId}>
      <button type="button" className="cal-step__arrow" onClick={onPrev ?? undefined} disabled={!onPrev} aria-label={prevLabel} data-testid={`${testId}-prev`}>
        <IonIcon icon={chevronBack} aria-hidden="true" />
      </button>
      <div className="cal-step__mid">
        {/* A-250 (6): the new line is said politely after the swap; the focus stays on the arrow pressed */}
        <p className={`cal-step__line${red ? ' cal--red' : ''}`} aria-live="polite" data-testid={`${testId}-line`}>{line}</p>
        {onToday && <button type="button" className="cal-step__today" onClick={onToday} data-testid={`${testId}-today`}>{t('calendar.today')}</button>}
        {children}
      </div>
      <button type="button" className="cal-step__arrow" onClick={onNext ?? undefined} disabled={!onNext} aria-label={nextLabel} data-testid={`${testId}-next`}>
        <IonIcon icon={chevronForward} aria-hidden="true" />
      </button>
      <SwapBar on={busy} testId={`${testId}-busy`} />
    </div>
  );
}

export function CalHeading({ day }: { day: Day }) {
  const { t } = useApp();
  if (!day.main) return null;
  return (
    <p className={`cal-heading selectable${day.red ? ' cal--red' : ''}`} lang={day.main.lang} data-testid="cal-heading">
      {day.main.text}{day.red && <span className="sr-only">, {t('calendar.feast')}</span>}
    </p>
  );
}

export const dayChips = (day: Day): string[] => [day.tone?.text, day.fast?.name, ...(day.fast?.food ?? [])].filter((x): x is string => !!x);

export function CalBody({ day }: { day: Day }) {
  const { t, lang } = useApp();
  const follow = useFollowLink();
  const chips = dayChips(day);
  return (
    <div className="cal-body" data-testid="cal-body">
      {chips.length > 0 && <ul className="cal-chips" data-testid="cal-chips">{chips.map((c, i) => <li key={i} className="cal-chip">{c}</li>)}</ul>}
      {day.week && <div lang={day.week.lang}><HtmlLite html={day.week.html} className="cal-week" /></div>}
      {day.saints && (
        <section className="cal-sec" aria-labelledby="cal-saints-h">
          <h3 id="cal-saints-h" className="cal-sec__h">{t('calendar.saints')}</h3>
          <div lang={day.saints.lang}><HtmlLite html={day.saints.html} className="cal-saints selectable" /></div>
        </section>
      )}
      {!!day.readings?.lines.length && (
        <section className="cal-sec" aria-labelledby="cal-readings-h" lang={day.readings.lang}>
          <h3 id="cal-readings-h" className="cal-sec__h">{t('calendar.readings')}</h3>
          <ul className="cal-readings" data-testid="cal-readings">
            {day.readings.lines.flatMap((l, i) => [
              ...l.items.map((r, j) => {
                const words = [r.label.join(' · '), r.ref, r.zachalo].filter(Boolean).join(' · ');
                return (
                  <li key={`${i}-${j}`}>
                    {r.target
                      ? <button type="button" className="cal-reading" onClick={() => void follow(r.target!.site_url)} data-testid="cal-reading" data-url={r.target.site_url}>
                          <IonIcon icon={bookOutline} aria-hidden="true" /><span>{words}</span>
                        </button>
                      : <span className="cal-reading cal-reading--plain" data-testid="cal-reading-plain">{words}</span>}
                  </li>
                );
              }),
              ...(l.note ? [<li key={`${i}-n`} className="cal-reading__note">{l.note}</li>] : []),
            ])}
          </ul>
        </section>
      )}
      {day.source && (
        <p className="cal__source" data-testid="calendar-source"><span aria-hidden="true">{t('calendar.source')}</span>
          <a href={day.source.url} onClick={(e) => { e.preventDefault(); void openLink(day.source!.url, lang); }} aria-label={`${t('calendar.source')}${day.source.name}`} data-testid="calendar-source-link">{day.source.name}</a>
        </p>
      )}
    </div>
  );
}
