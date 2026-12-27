import { IonButton, IonIcon } from '@ionic/react';
import { arrowUndoOutline, calendarOutline, chevronBack, chevronForward } from 'ionicons/icons';
import { useRef, type ReactNode } from 'react';
import { useWholeWords } from './useWholeWords';
import type { CalDay as Day, CalReading } from '@/data/api/types';
import { useFollowLink } from '@/app/links';
import { openLink } from '@/native/intents';
import { useApp } from '@/state/AppContext';
import { HtmlLite } from './HtmlLite';

/**
 * cloud_51 T6 (A-261), cloud_52 T6 (A-278): THE parts of a calendar day - the block of «Головна» and the page's «День» draw the same:
 * `CalHead` = [the eye] the date line [the calendar icon = the month] / ‹ the old-style date and the weekday › / the way back, only while another
 * day is shown / the week line over the full width (no week = the main commemoration);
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

/** A-278 (5): THE way back to the current day / month / year - one component of the block and the three views */
export function CalBack({ to, onClick, testId }: { to: 'day' | 'month' | 'year'; onClick: () => void; testId: string }) {
  const { t } = useApp();
  return <button type="button" className="cal-back" onClick={onClick} data-testid={testId}><IonIcon icon={arrowUndoOutline} aria-hidden="true" /><span>{t(`calendar.to_${to}`)}</span></button>;
}

/** A-278 (4): the site's week line -> the week's name (no full stop at its end) and the bracket that speaks of the READINGS («рядові Євангельські
 *  читання 29-ї седмиці»), which goes to the readings; every other bracket («(загальниця)») stays in the name; the emphasis is kept */
const noStop = (h: string): string => h.replace(/[\s.]*((?:<\/[a-z]+>\s*)*)[\s.]*((?:<\/[a-z]+>\s*)*)$/i, '$1$2').trim();
export function weekParts(html: string): { name: string; note: string | null } {
  const m = /\s*\(([^()]*(?:читання|чтения|readings)[^()]*)\)/iu.exec(html);
  const cut = m ? html.slice(0, m.index) + html.slice(m.index + m[0].length) : html;
  const words = m?.[1].replace(/<[^>]*>/g, '').trim() ?? '';
  return { name: noStop(cut), note: words ? words.charAt(0).toUpperCase() + words.slice(1) : null };
}
/** the same for a day: with no reading rows to stand above, the bracket stays at the week - nothing is lost */
export function weekOf(day: Day): { name: string; note: string | null } {
  const html = day.week?.html ?? '';
  const p = weekParts(html);
  return p.note && !day.readings?.lines.some((l) => l.items.length) ? { name: noStop(html), note: null } : p;
}

export function CalStep({ line, red, onPrev, onNext, prevLabel, nextLabel, onToday, back, testId, busy = false, children }: {
  back: 'month' | 'year';
  line: string; red?: boolean; onPrev: (() => void) | null; onNext: (() => void) | null; prevLabel: string; nextLabel: string;
  onToday: (() => void) | null; testId: string; busy?: boolean; children?: ReactNode;
}) {
  return (
    <div className="cal-step" data-testid={testId}>
      <button type="button" className="cal-step__arrow" onClick={onPrev ?? undefined} disabled={!onPrev} aria-label={prevLabel} data-testid={`${testId}-prev`}>
        <IonIcon icon={chevronBack} aria-hidden="true" />
      </button>
      <div className="cal-step__mid">
        {/* A-250 (6): the new line is said politely after the swap; the focus stays on the arrow pressed */}
        <p className={`cal-step__line${red ? ' cal--red' : ''}`} aria-live="polite" data-testid={`${testId}-line`}>{line}</p>
        {onToday && <CalBack to={back} onClick={onToday} testId={`${testId}-today`} />}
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
export function CalHead({ line, day, onPrev, onNext, prevLabel, nextLabel, onToday, onMonth, testId, busy = false, eye }: {
  line: string; day: Day | null; onPrev: (() => void) | null; onNext: (() => void) | null; prevLabel: string; nextLabel: string;
  onToday: (() => void) | null; testId: string; busy?: boolean; onMonth: () => void; eye?: ReactNode;
}) {
  const { t } = useApp();
  const red = day?.red ? ' cal--red' : '';
  const week = day?.week ?? null;
  const main = !week && day?.main ? day.main : null;
  const date = useRef<HTMLParagraphElement>(null);
  useWholeWords(date, line); // C13: «понеділок» at 320 px, 200 %
  return (
    <div className={`cal-hd${onToday ? ' cal-hd--away' : ''}`} data-testid={testId}>
      {eye && <div className="cal-hd__eye">{eye}</div>}
      {/* A-250 (6): the new day is said politely after the swap; the focus stays on the arrow pressed */}
      <p ref={date} className={`cal-hd__date${red}`} aria-live="polite" data-testid={`${testId}-line`}>
        {dateLines(line).map((l, i) => <span key={i}>{l}</span>)}{day?.red && <span className="sr-only">{t('calendar.feast')}</span>}
      </p>
      {/* A-278 (1)(2): the calendar icon of every place = the month of the shown day (no system picker) */}
      <button type="button" className="cal-hd__open" onClick={onMonth} aria-label={t('calendar.full')} data-testid="cal-open"><IonIcon icon={calendarOutline} aria-hidden="true" /></button>
      <button type="button" className="cal-step__arrow cal-hd__prev" onClick={onPrev ?? undefined} disabled={!onPrev} aria-label={prevLabel} data-testid={`${testId}-prev`}><IonIcon icon={chevronBack} aria-hidden="true" /></button>
      <button type="button" className="cal-step__arrow cal-hd__next" onClick={onNext ?? undefined} disabled={!onNext} aria-label={nextLabel} data-testid={`${testId}-next`}><IonIcon icon={chevronForward} aria-hidden="true" /></button>
      {onToday && <CalBack to="day" onClick={onToday} testId={`${testId}-today`} />}
      {week && <div className={`cal-hd__week cal-heading selectable${red}`} lang={week.lang} data-testid="cal-heading"><HtmlLite html={weekOf(day!).name} className="cal-week" /></div>}
      {main && <p className={`cal-hd__week cal-heading selectable${red}`} lang={main.lang} data-testid="cal-heading">{main.text}</p>}
      <SwapBar on={busy} testId={`${testId}-busy`} />
    </div>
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
  const note = weekOf(day).note;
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
          {note && <p className="cal-rw__week" lang={day.week?.lang} data-testid="cal-week-note">{note}</p>}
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
