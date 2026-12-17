import { IonButton, IonIcon } from '@ionic/react';
import { calendarClearOutline, chevronBack, chevronForward } from 'ionicons/icons';
import type { ReactNode } from 'react';
import type { CalDay as Day, CalRange, CalReading } from '@/data/api/types';
import { inRange } from '@/data/repo/calendar';
import { useFollowLink } from '@/app/links';
import { openLink } from '@/native/intents';
import { useApp } from '@/state/AppContext';
import { HtmlLite } from './HtmlLite';

/**
 * cloud_51 T6 (A-261): THE parts of a calendar day - the block of «Головна» / «Трансляції» and the page's «День» draw the same:
 * `CalHead` = ‹ | the date in its lines (`dateLines`), «Сьогодні» only while another day is shown, the week line (no week = the main
 * commemoration) | › with what each place puts under the arrows (the page: the eye / the picker; the block: the picker);
 * `CalBody` = «Глас N. Піст. food» as one paragraph, the saints, the reading rows (the WHOLE row one link: label + zachalo | ref), each
 * line's note, the source. `CalStep` stays for the month and the year (one line between the arrows).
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

/** A-261 (2): the site's date line cut into the lines of the head - «1 листопада 2026 р. | (19 жовтня ст. ст.) | неділя»,
 *  «November 2, 2026 | (October 20, Old Style) | Monday»; a text of another shape stays one line */
export const dateLines = (line: string): string[] => {
  const m = /^(.*?)\s*(\([^)]*\))\s*,?\s*(.*)$/.exec(line.trim());
  if (!m || !m[1]) return [line];
  if (m[3]) return [m[1], m[2], m[3]];
  const en = /^([^,\d]+),\s*(.+)$/.exec(m[1]);
  return en ? [en[2], m[2], en[1]] : [m[1], m[2]];
};

/** A-261 (1): the day's head of the block and of «День» - the arrows stay at the sides, the date in the middle */
export function CalHead({ line, day, onPrev, onNext, prevLabel, nextLabel, onToday, testId, busy = false, under, pick }: {
  line: string; day: Day | null; onPrev: (() => void) | null; onNext: (() => void) | null; prevLabel: string; nextLabel: string;
  onToday: (() => void) | null; testId: string; busy?: boolean; under?: ReactNode; pick?: ReactNode;
}) {
  const { t } = useApp();
  const red = day?.red ? ' cal--red' : '';
  const week = day?.week ?? null;
  const main = !week && day?.main ? day.main : null;
  return (
    <div className={`cal-hd${onToday ? ' cal-hd--away' : ''}`} data-testid={testId}>
      <div className="cal-hd__side">
        <button type="button" className="cal-step__arrow" onClick={onPrev ?? undefined} disabled={!onPrev} aria-label={prevLabel} data-testid={`${testId}-prev`}><IonIcon icon={chevronBack} aria-hidden="true" /></button>
        {under}
      </div>
      <div className="cal-hd__mid">
        {/* A-250 (6): the new day is said politely after the swap; the focus stays on the arrow pressed */}
        <p className={`cal-hd__date${red}`} aria-live="polite" data-testid={`${testId}-line`}>
          {dateLines(line).map((l, i) => <span key={i}>{l}</span>)}{day?.red && <span className="sr-only">{t('calendar.feast')}</span>}
        </p>
        {onToday && <button type="button" className="cal-step__today" onClick={onToday} data-testid={`${testId}-today`}>{t('calendar.today')}</button>}
        {week && <div className={`cal-hd__week cal-heading selectable${red}`} lang={week.lang} data-testid="cal-heading"><HtmlLite html={week.html} className="cal-week" /></div>}
        {main && <p className={`cal-hd__week cal-heading selectable${red}`} lang={main.lang} data-testid="cal-heading">{main.text}</p>}
      </div>
      <div className="cal-hd__side">
        <button type="button" className="cal-step__arrow" onClick={onNext ?? undefined} disabled={!onNext} aria-label={nextLabel} data-testid={`${testId}-next`}><IonIcon icon={chevronForward} aria-hidden="true" /></button>
        {pick}
      </div>
      <SwapBar on={busy} testId={`${testId}-busy`} />
    </div>
  );
}

/** the SYSTEM date picker (Android / iOS native) bounded by the site's range: a real date input under the icon (no own picker) */
export function DatePick({ date, range, onPick }: { date: string; range: CalRange | null; onPick: (d: string) => void }) {
  const { t } = useApp();
  return (
    <label className="cal-pick" data-testid="cal-pick">
      <IonIcon icon={calendarClearOutline} aria-hidden="true" />
      <input type="date" value={date} min={range?.first} max={range?.last} aria-label={t('calendar.pick')}
        onChange={(e) => { const d = e.target.value; if (/^\d{4}-\d{2}-\d{2}$/.test(d) && inRange(d, range)) onPick(d); }} data-testid="cal-pick-input" />
    </label>
  );
}

const dot = (x: string): string => (/[.!?…]$/.test(x.trim()) ? x.trim() : `${x.trim()}.`);
/** A-261 (4): «Глас N. **Піст.** food.» - the pieces of the one opening paragraph, in this order (the fast's name is the bold one) */
export const dayLead = (day: Day): { tone: string | null; fast: string | null; food: string | null } => {
  const food = (day.fast?.food ?? []).filter(Boolean).map(dot).join(' ');
  return { tone: day.tone?.text ? dot(day.tone.text) : null, fast: day.fast?.name ? dot(day.fast.name) : null, food: food || null };
};

export function CalBody({ day }: { day: Day }) {
  const { t, lang } = useApp();
  const follow = useFollowLink();
  const lead = dayLead(day);
  const row = (r: CalReading) => {
    const parts = (
      <>
        <span className="cal-rw__left"><span>{r.label.join(', ')}</span>{r.zachalo && <span className="cal-rw__z">{r.zachalo}</span>}</span>
        <span className="cal-rw__ref">{r.ref}</span>
      </>
    );
    return r.target
      ? <a className="cal-rw__row" href={r.target.site_url} onClick={(e) => { e.preventDefault(); void follow(r.target!.site_url); }} data-testid="cal-reading" data-url={r.target.site_url}>{parts}</a>
      : <span className="cal-rw__row cal-rw__row--plain" data-testid="cal-reading-plain">{parts}</span>;
  };
  return (
    <div className="cal-body" data-testid="cal-body">
      {(lead.tone || lead.fast || lead.food) && (
        <p className="cal-lead" lang={day.tone?.lang ?? day.fast?.lang} data-testid="cal-lead">
          {[lead.tone, lead.fast && <strong key="f">{lead.fast}</strong>, lead.food].filter(Boolean).flatMap((x, i) => (i ? [' ', x] : [x]))}
        </p>
      )}
      {day.saints && (
        <section aria-labelledby="cal-saints-h">
          <h2 id="cal-saints-h" className="sr-only">{t('calendar.saints')}</h2>
          <div lang={day.saints.lang}><HtmlLite html={day.saints.html} className="cal-saints selectable" /></div>
        </section>
      )}
      {!!day.readings?.lines.length && (
        <section aria-labelledby="cal-readings-h" lang={day.readings.lang}>
          <h2 id="cal-readings-h" className="sr-only">{t('calendar.readings')}</h2>
          <ul className="cal-rw" data-testid="cal-readings">
            {day.readings.lines.flatMap((l, i) => [
              ...l.items.map((r, j) => <li key={`${i}-${j}`}>{row(r)}</li>),
              ...(l.note ? [<li key={`${i}-n`} className="cal-rw__note" data-testid="cal-note">{l.note}</li>] : []),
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

/** A-261 (6): «Розгорнути» / «Згорнути» + «Весь календар» - two equal outline buttons in one row (wrapping at 200 %) */
export function CalButtons({ open, onToggle, onFull }: { open: boolean; onToggle: (() => void) | null; onFull: () => void }) {
  const { t } = useApp();
  return (
    <div className="cal-bt">
      {onToggle && <IonButton fill="outline" onClick={onToggle} aria-expanded={String(open) as 'true' | 'false'} data-testid="calendar-toggle">{t(open ? 'common.collapse' : 'common.expand')}</IonButton>}
      <IonButton fill="outline" onClick={onFull} data-testid="calendar-full">{t('calendar.full')}</IonButton>
    </div>
  );
}
