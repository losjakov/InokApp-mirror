import { IonButton, IonIcon, IonModal, useIonAlert } from '@ionic/react';
import { chevronBack } from 'ionicons/icons';
import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { useBackCloses } from '@/app/nav';
import { useT } from '@/state/AppContext';
import { dragCloses, dragSpeed } from './sheetDrag';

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
 * cloud_54 T1 (A-313, A-314): `cancel` = the foot's one wide button «leave, nothing is saved» (its act = `onCancel`, by default `onClose`): every
 * sheet whose head word SAVES (`onDone`) has it; `foot` = a foot of the sheet's own instead (`footMain`: two
 * buttons, the main one the second - it stands above when they do not fit side by side). The foot stands outside the scroller, always in view.
 * `act` = a word at the right end of the title row that does something and closes nothing («Скинути фільтри»).
 * A drag DOWN by the head (never one that begins on a button or a link) closes the sheet as a tap outside does; Ionic's own breakpoint sheet is
 * not used (its drag would take our scroller's scroll; D33 lives in its handle). `typedRef` = words the person would lose: the drag, a tap outside and
 * Back (Ionic's roles «gesture» and «backdrop») then ask first; a close the app itself makes (sent, «Скасувати») never asks.
 */
export function FormSheet({ open, onClose, title, testId, done, onDone, onBack, back, under, cancel, onCancel, foot, footMain, act, typedRef, children }: {
  open: boolean; onClose: () => void; title: string; testId: string; done?: string; onDone?: () => void; onBack?: () => void; back?: string; under?: ReactNode;
  cancel?: string; onCancel?: () => void; foot?: ReactNode; footMain?: boolean; act?: { word: string; on: () => void; testId: string }; typedRef?: RefObject<boolean>; children: ReactNode;
}) {
  const modal = useRef<HTMLIonModalElement>(null);
  const drag = useSheetDrag(modal, typedRef);
  const canDismiss = useLeaveAsk(typedRef);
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
    <IonModal ref={modal} isOpen={open} onDidDismiss={onClose} canDismiss={canDismiss} className="form-sheet" data-testid={testId} aria-label={title}>
      {open && (
        <div className={`form-sheet__body${cancel || foot ? ' form-sheet__body--foot' : ''}`}>
          <div className={`form-sheet__top${off ? ' form-sheet__top--off' : ''}`} {...drag} data-testid={`${testId}-head`}>
            <div className="form-sheet__grip" aria-hidden="true" />
            <div className="form-sheet__head">
              {onBack && <button type="button" className="form-sheet__back" onClick={onBack} aria-label={back} data-testid={`${testId}-back`}><IonIcon icon={chevronBack} aria-hidden="true" /></button>}
              <h2 id={`${id}-t`} ref={head} tabIndex={-1} className="form-sheet__title">{title}</h2>
              {done && <button type="button" className="form-sheet__done" onClick={onDone ?? onClose} data-testid={`${testId}-top-done`}>{done}</button>}
              {act && <button type="button" className="form-sheet__done" onClick={act.on} data-testid={act.testId}>{act.word}</button>}
            </div>
            {under}
          </div>
          <div className="form-sheet__scroll" ref={words} onScroll={(e) => setOff(e.currentTarget.scrollTop > 2)} data-testid={`${testId}-scroll`}>
            {children}{/* the body ends with its own `.form-sheet__actions` (the state of its buttons is the body's) */}
          </div>
          {(cancel || foot) && (
            <div className={`form-sheet__actions form-sheet__foot${footMain ? ' form-sheet__foot--main' : ''}`} data-testid={`${testId}-foot`}>
              {foot ?? <IonButton fill="outline" expand="block" onClick={onCancel ?? onClose} data-testid={`${testId}-cancel`}>{cancel}</IonButton>}
            </div>
          )}
        </div>
      )}
    </IonModal>
  );
}

/** the words of a form that would be lost (`typedRef` of the sheet): anything but spaces; gone with the form */
export function useTyped(typedRef: RefObject<boolean>, text: string): void {
  useEffect(() => { typedRef.current = /\S/.test(text); return () => { typedRef.current = false; }; }, [typedRef, text]);
}

/** S4: Ionic asks this before EVERY close; the question comes only for a way out by hand with typed words behind it */
function useLeaveAsk(typedRef?: RefObject<boolean>): (data?: unknown, role?: string) => Promise<boolean> {
  const { t } = useT();
  const [ask] = useIonAlert();
  const asking = useRef(false);
  return async (_data?: unknown, role?: string) => {
    if (!typedRef?.current || (role !== 'gesture' && role !== 'backdrop')) return true;
    if (asking.current) return false;
    asking.current = true;
    return new Promise<boolean>((said) => {
      void ask({
        header: t('form.leave_q'), message: t('form.leave_text'), htmlAttributes: { 'data-testid': 'form-leave' },
        buttons: [
          { text: t('form.leave_stay'), role: 'cancel', htmlAttributes: { 'data-testid': 'form-leave-stay' } },
          { text: t('common.close'), role: 'leave', htmlAttributes: { 'data-testid': 'form-leave-yes' } },
        ],
        onDidDismiss: (e) => { asking.current = false; said(e.detail.role === 'leave'); },
      });
    });
  };
}

/** S3: the drag. The whole body moves inside Ionic's (transparent) wrapper, so the enter / leave animations of the wrapper stay Ionic's own. */
function useSheetDrag(modal: RefObject<HTMLIonModalElement | null>, typedRef?: RefObject<boolean>) {
  const way = useRef<{ id: number; y0: number; at: { y: number; at: number }[]; on: boolean } | null>(null);
  const place = (top: HTMLElement, dy: number, back: boolean) => {
    const body = top.parentElement!;
    body.classList.toggle('form-sheet__body--back', back);
    body.style.transform = dy > 0 ? `translateY(${dy}px)` : '';
  };
  const over = (e: PointerEvent<HTMLDivElement>, let_go: boolean) => {
    const w = way.current; const top = e.currentTarget;
    if (!w || w.id !== e.pointerId) return;
    way.current = null;
    if (!w.on) return;
    const dy = Math.max(0, e.clientY - w.y0);
    if (!let_go || !dragCloses(dy, dragSpeed([...w.at, { y: e.clientY, at: e.timeStamp }], e.timeStamp), top.parentElement!.offsetHeight)) { place(top, 0, true); return; }
    if (typedRef?.current) place(top, 0, true); // a question comes: it stands over the sheet in its place, the words in sight
    void modal.current?.dismiss(undefined, 'gesture').then((gone) => { if (!gone) place(top, 0, true); });
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if (way.current || !e.isPrimary || e.button !== 0 || (e.target as Element).closest('button, a, ion-button, input, textarea')) return;
      e.currentTarget.setPointerCapture(e.pointerId); // at once: a first step longer than the head itself would leave it
      way.current = { id: e.pointerId, y0: e.clientY, at: [{ y: e.clientY, at: e.timeStamp }], on: false };
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      const w = way.current;
      if (!w || w.id !== e.pointerId) return;
      const dy = e.clientY - w.y0;
      if (!w.on && Math.abs(dy) < 4) return;
      w.on = true;
      w.at.push({ y: e.clientY, at: e.timeStamp });
      place(e.currentTarget, dy, false);
    },
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => over(e, true),
    onPointerCancel: (e: PointerEvent<HTMLDivElement>) => over(e, false),
  };
}
