import { IonIcon, IonModal } from '@ionic/react';
import { chevronBack } from 'ionicons/icons';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useBackCloses } from '@/app/nav';

/**
 * cloud_47 (boards 03, 12): THE bottom sheet of a short form - «Що не так?» (R-70) and «Новий коментар» (R-71): a grip, the title (h2, the
 * dialog's name), the fields, two buttons side by side (the secondary first). Docked to the bottom edge, its own height (never more than
 * 85 % of the screen - then it scrolls), the system's safe area kept. The fields live only while it is open (nothing typed is kept after it).
 * A-263 (cloud_51): a column - the HEAD (grip + title row) never scrolls, the body scrolls under it, the bottom safe area outside the scroller;
 * a hairline under the head only while the body is scrolled (a class from the scroll event: no `:has()`, no scroll-timeline). `done` = the
 * closing word at the right end of the title row (>= 48 x 48, the links' colour); its tap = `onDone` (J7: a new bookmark's «Готово» saves),
 * by default `onClose` - the scrim, Back and the grip always leave with `onClose`. A-284: ONE closing word - a sheet with `done` has no
 * button at its foot that only closes (`tests/unit/a284.test.ts`).
 * T2 (A-271): `onBack` = the sheet's content has turned to a second step - an arrow (48 px, spoken `back`) before the title; the system Back / the
 * gesture do the same (above Ionic's own «close the overlay», priority 100). The title takes the focus when the content turns.
 * T10 (A-290): `under` = a line of the fixed head under the title row (the way to the list's second part).
 */
export function FormSheet({ open, onClose, title, testId, done, onDone, onBack, back, under, children }: {
  open: boolean; onClose: () => void; title: string; testId: string; done?: string; onDone?: () => void; onBack?: () => void; back?: string; under?: ReactNode; children: ReactNode;
}) {
  const id = useId();
  const [off, setOff] = useState(false);
  useBackCloses(open && !!onBack, () => onBack?.(), 110);
  const head = useRef<HTMLHeadingElement>(null);
  // a long sheet of words alone (the help of quotes): the keyboard scrolls it only if the scroller itself takes the focus (axe `scrollable-region-focusable`)
  const words = (e: HTMLDivElement | null) => { if (e && e.scrollHeight > e.clientHeight + 1 && !e.querySelector('button, input, textarea, select, a[href], summary, ion-button, [tabindex]')) e.tabIndex = 0; };
  const shownId = useRef<string | null>(null);
  useEffect(() => {
    if (open && shownId.current && shownId.current !== testId) { setOff(false); head.current?.focus(); }
    shownId.current = open ? testId : null;
  }, [open, testId]);
  return (
    // the dialog's name: Ionic passes `aria-label` (not `aria-labelledby` - an id cannot reach into its shadow) to its role="dialog" wrapper
    <IonModal isOpen={open} onDidDismiss={onClose} className="form-sheet" data-testid={testId} aria-label={title}>
      {open && (
        <div className="form-sheet__body">
          <div className={`form-sheet__top${off ? ' form-sheet__top--off' : ''}`}>
            <div className="form-sheet__grip" aria-hidden="true" />
            <div className="form-sheet__head">
              {onBack && <button type="button" className="form-sheet__back" onClick={onBack} aria-label={back} data-testid={`${testId}-back`}><IonIcon icon={chevronBack} aria-hidden="true" /></button>}
              <h2 id={`${id}-t`} ref={head} tabIndex={-1} className="form-sheet__title">{title}</h2>
              {done && <button type="button" className="form-sheet__done" onClick={onDone ?? onClose} data-testid={`${testId}-top-done`}>{done}</button>}
            </div>
            {under}
          </div>
          <div className="form-sheet__scroll" ref={words} onScroll={(e) => setOff(e.currentTarget.scrollTop > 2)} data-testid={`${testId}-scroll`}>
            {children}{/* the body ends with its own `.form-sheet__actions` (the state of its buttons is the body's) */}
          </div>
        </div>
      )}
    </IonModal>
  );
}
