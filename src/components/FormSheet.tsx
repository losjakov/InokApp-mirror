import { IonModal } from '@ionic/react';
import { useId, useState, type ReactNode } from 'react';

/**
 * cloud_47 (boards 03, 12): THE bottom sheet of a short form - «Що не так?» (R-70) and «Новий коментар» (R-71): a grip, the title (h2, the
 * dialog's name), the fields, two buttons side by side (the secondary first). Docked to the bottom edge, its own height (never more than
 * 85 % of the screen - then it scrolls), the system's safe area kept. The fields live only while it is open (nothing typed is kept after it).
 * A-263 (cloud_51): a column - the HEAD (grip + title row) never scrolls, the body scrolls under it, the bottom safe area outside the scroller;
 * a hairline under the head only while the body is scrolled (a class from the scroll event: no `:has()`, no scroll-timeline). `done` = the
 * closing word at the right end of the title row (>= 48 x 48, the links' colour); its tap = `onDone` (J7: a new bookmark's «Готово» saves),
 * by default `onClose` - the scrim, Back and the grip always leave with `onClose`. The lower buttons stay (a second stop).
 */
export function FormSheet({ open, onClose, title, testId, done, onDone, children }: {
  open: boolean; onClose: () => void; title: string; testId: string; done?: string; onDone?: () => void; children: ReactNode;
}) {
  const id = useId();
  const [off, setOff] = useState(false);
  return (
    // the dialog's name: Ionic passes `aria-label` (not `aria-labelledby` - an id cannot reach into its shadow) to its role="dialog" wrapper
    <IonModal isOpen={open} onDidDismiss={onClose} className="form-sheet" data-testid={testId} aria-label={title}>
      {open && (
        <div className="form-sheet__body">
          <div className={`form-sheet__top${off ? ' form-sheet__top--off' : ''}`}>
            <div className="form-sheet__grip" aria-hidden="true" />
            <div className="form-sheet__head">
              <h2 id={`${id}-t`} className="form-sheet__title">{title}</h2>
              {done && <button type="button" className="form-sheet__done" onClick={onDone ?? onClose} data-testid={`${testId}-top-done`}>{done}</button>}
            </div>
          </div>
          <div className="form-sheet__scroll" onScroll={(e) => setOff(e.currentTarget.scrollTop > 2)} data-testid={`${testId}-scroll`}>
            {children}{/* the body ends with its own `.form-sheet__actions` (the state of its buttons is the body's) */}
          </div>
        </div>
      )}
    </IonModal>
  );
}
