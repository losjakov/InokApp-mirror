import { IonButton } from '@ionic/react';
import { useId, useState } from 'react';
import { FormSheet } from './FormSheet';
import { REASON_MAX, REASON_MIN, reasonLength, reasonOk } from '@/data/repo/articles';
import { useApp } from '@/state/AppContext';

/** THE live counter line of a text with a minimum and a maximum (R-70 reason, R-71 comment): «Символів: 13 з 10 — можна надсилати» */
export function useCountLine(text: string, min: number, max: number): { n: number; ok: boolean; line: string } {
  const { t } = useApp();
  const n = reasonLength(text);
  const ok = n >= min && n <= max;
  const line = n > max ? t('why.count_more', { n, max }) : n >= min ? t('why.count_ok', { n, min }) : t('why.count_less', { n, min, left: min - n });
  return { n, ok, line };
}

/**
 * R-70 / InokSite 530 (4) (cloud_47, board 03): «Що не так?» - a 1 or a 2 (a cast or a change) is sent ONLY with the reader's explanation for
 * the editors (trimmed, 10 .. 1000 characters). «Ні, дякую» = nothing sent, the stars as before; «Надіслати оцінку» (disabled below 10) = ONE
 * request with the value + the reason. The text lives in this sheet only - never stored on the device. `error` = the site's own message of a
 * 400 `reason` (the sheet stays open).
 */
export function ReasonSheet({ open, busy, error, onCancel, onSend }: { open: boolean; busy: boolean; error: string | null; onCancel: () => void; onSend: (reason: string) => void }) {
  const { t } = useApp();
  return (
    <FormSheet open={open} onClose={onCancel} title={t('why.title')} testId="why-sheet">
      {open && <ReasonBody busy={busy} error={error} onCancel={onCancel} onSend={onSend} />}
    </FormSheet>
  );
}

function ReasonBody({ busy, error, onCancel, onSend }: { busy: boolean; error: string | null; onCancel: () => void; onSend: (reason: string) => void }) {
  const { t } = useApp();
  const id = useId();
  const [text, setText] = useState('');
  const c = useCountLine(text, REASON_MIN, REASON_MAX);
  return (
    <>
      <p className="form-sheet__text">{t('why.text')}</p>
      <label htmlFor={`${id}-r`} className="form-sheet__label">{t('why.label')}</label>
      <textarea id={`${id}-r`} className="form-sheet__field" rows={4} value={text} onChange={(e) => setText(e.target.value)}
        aria-describedby={`${id}-c${error ? ` ${id}-e` : ''}`} aria-invalid={error ? true : undefined} data-testid="why-text" />
      <p id={`${id}-c`} className={`form-sheet__count${c.ok ? ' form-sheet__count--ok' : ''}`} aria-live="polite" data-testid="why-count">{c.line}</p>
      {error && <p id={`${id}-e`} className="form-sheet__error" role="alert" data-testid="why-error">{error}</p>}
      <div className="form-sheet__actions">
        <IonButton fill="outline" expand="block" onClick={onCancel} data-testid="why-no">{t('why.no')}</IonButton>
        <IonButton expand="block" disabled={!reasonOk(text) || busy} onClick={() => onSend(text)} data-testid="why-send">{t('why.send')}</IonButton>
      </div>
    </>
  );
}
