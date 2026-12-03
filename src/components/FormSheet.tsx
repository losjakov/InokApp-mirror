import { IonModal } from '@ionic/react';
import { useId, type ReactNode } from 'react';

/**
 * cloud_47 (boards 03, 12): THE bottom sheet of a short form - «Що не так?» (R-70) and «Новий коментар» (R-71): a grip, the title (h2, the
 * dialog's name), the fields, two buttons side by side (the secondary first). Docked to the bottom edge, its own height (never more than
 * 85 % of the screen - then it scrolls), the system's safe area kept. The fields live only while it is open (nothing typed is kept after it).
 */
export function FormSheet({ open, onClose, title, testId, children }: { open: boolean; onClose: () => void; title: string; testId: string; children: ReactNode }) {
  const id = useId();
  return (
    // the dialog's name: Ionic passes `aria-label` (not `aria-labelledby` - an id cannot reach into its shadow) to its role="dialog" wrapper
    <IonModal isOpen={open} onDidDismiss={onClose} className="form-sheet" data-testid={testId} aria-label={title}>
      {open && (
        <div className="form-sheet__body">
          <div className="form-sheet__grip" aria-hidden="true" />
          <h2 id={`${id}-t`} className="form-sheet__title">{title}</h2>
          {children}{/* the body ends with its own `.form-sheet__actions` (the state of its buttons is the body's) */}
        </div>
      )}
    </IonModal>
  );
}
