import { IonButton } from '@ionic/react';
import { Fragment, useId, type ReactNode } from 'react';
import { ChipButton } from './ChipButton';
import { useApp } from '@/state/AppContext';

/** one chip of the panel: `on` = the chosen look (filled), `disabled` = an empty year (A-193 (4)) */
export type PanelChip = { key: string; label: ReactNode; on: boolean; onClick: () => void; disabled?: boolean; testId: string; aria?: string };
type Button = { label: string; onClick: () => void; testId?: string };

/**
 * A-193 (4) (frame 24): THE «Період» panel of the app - «Літопис випробувань» and «Теги» use it (inside THE `FormSheet`): rows of chips
 * (each with an optional small heading), «Свій період» from / to (`type="date"`, «з» / «по»), a slot for the screen's own content (the
 * chronicle's bounds note and order), the two buttons. «Літопис» passes its 1.0.20 rows and words, so its sheet looks as before.
 */
export function PeriodPanel({ rows, datesHeading, start, end, min, max, onStart, onEnd, prefix, children, secondary, primary }: {
  rows: { heading?: string; chips: PanelChip[] }[]; datesHeading?: string; start: string | null; end: string | null; min?: string; max?: string;
  onStart: (v: string | null) => void; onEnd: (v: string | null) => void; prefix: string; children?: ReactNode; secondary: Button; primary: Button;
}) {
  const { t } = useApp();
  const id = useId();
  return (
    <>
      {rows.map((r, i) => (
        <Fragment key={i}>
          {r.heading && <h3 className="period__head">{r.heading}</h3>}
          <div className="chron__sheetchips">
            {r.chips.map((c) => (
              <ChipButton key={c.key} color={c.on ? 'primary' : undefined} outline={!c.on} disabled={c.disabled} aria-disabled={c.disabled ? 'true' : undefined}
                onClick={() => { if (!c.disabled) c.onClick(); }} data-testid={c.testId} aria-label={c.aria}>{c.label}</ChipButton>
            ))}
          </div>
        </Fragment>
      ))}
      {datesHeading && <h3 className="period__head">{datesHeading}</h3>}
      <div className="chron__dates">
        <label htmlFor={`${id}-f`}>{t('chron.from')}</label>
        <input id={`${id}-f`} className="form-sheet__field" type="date" min={min} max={max} value={start ?? ''} onChange={(e) => onStart(e.target.value || null)} data-testid={`${prefix}-start`} />
        <label htmlFor={`${id}-t`}>{t('chron.to')}</label>
        <input id={`${id}-t`} className="form-sheet__field" type="date" min={min} max={max} value={end ?? ''} onChange={(e) => onEnd(e.target.value || null)} data-testid={`${prefix}-end`} />
      </div>
      {children}
      <div className="form-sheet__actions">
        <IonButton fill="outline" expand="block" onClick={secondary.onClick} data-testid={secondary.testId}>{secondary.label}</IonButton>
        <IonButton expand="block" onClick={primary.onClick} data-testid={primary.testId ?? `${prefix}-period-done`}>{primary.label}</IonButton>
      </div>
    </>
  );
}
