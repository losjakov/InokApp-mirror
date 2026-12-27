/** An open dialog (Ionic keeps closed overlays in the DOM with `overlay-hidden`): the banner never comes over it (A-80 ADDENDUM 1, A-73);
 *  A-183: Apple's map (a native view above the page) hides while one is open. ONE test of «a web overlay is open». */
export const OVERLAYS = 'ion-alert, ion-modal, ion-action-sheet, ion-popover, ion-loading';
export const overlayOpen = (doc: Document = document, sel: string = OVERLAYS): boolean =>
  Array.from(doc.querySelectorAll(sel))
    .some((e) => !e.classList.contains('overlay-hidden') && e.getBoundingClientRect().width > 0);

/** NOTE 2 (A-154 (4), cloud_43): an item that answers with a toast waits for the sheet's didDismiss - the sheet closes first, then the toast
 *  at its usual place (never a toast over an open sheet). One gate per presented sheet.
 *  cloud_52 T1 (A-270 (2)): THE way to «the next sheet after this one has gone» too - Ionic's hook drops a `present` while its sheet is still up
 *  (it leaves in 447 - 463 ms: the 350 ms timer never opened the maps' sheet); no timer guesses it. */
export function sheetGate(): { closed: Promise<void>; onDidDismiss: () => void } {
  let done!: () => void;
  const closed = new Promise<void>((r) => { done = r; });
  return { closed, onDidDismiss: () => done() };
}
