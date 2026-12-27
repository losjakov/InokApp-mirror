import { chOf, keyAt } from '@/data/bible/refs';

/**
 * cloud_51 T9 (A-264 (2)): the whole-verse tap beside the quotes' selection. ONE listener on the text decides what a touch means: words
 * selected by the system (long press, handles) = the selection bar; a plain tap = the verse menu. Never both.
 */

/** the picked verses = ONE unbroken range [a, b]; what is lit = what is copied, quoted, shared. null = nothing picked */
export type Range2 = [number, number];

/** T4 (A-275): `v` = verse KEYS (refs.ts); a tap in another chapter starts anew - what is quoted and shared has one chapter's address.
 *  a tap outside widens the range; on its edge takes that verse off; inside ends the range there; on the only verse closes it (A-264 (2e)) */
export function nextRange(r: Range2 | null, v: number): Range2 | null {
  if (!r || chOf(r[0]) !== chOf(v)) return [v, v];
  const [a, b] = r;
  if (v < a) return [v, b];
  if (v > b) return [a, v];
  if (a === b) return null;
  if (v === a) return [a + 1, b];
  if (v === b) return [a, b - 1];
  return [a, v];
}

export const hasSelection = (doc: Document = document): boolean => {
  const s = doc.getSelection();
  return !!s && !s.isCollapsed && !!s.toString().trim();
};

/** the verse under a point; between two lines of run-on text (a span's box has holes there) = the verse of the NEAREST line, at most `max` px */
export function verseAt(box: HTMLElement, target: Element | null, x: number, y: number, max = 14): number | null {
  const hit = target?.closest<HTMLElement>('[data-v]');
  if (hit && box.contains(hit)) return keyAt(hit);
  if (!target?.closest('.rd-text')) return null;
  let best: { v: number; d: number } | null = null;
  box.querySelectorAll<HTMLElement>('[data-v]').forEach((el) => {
    for (const r of Array.from(el.getClientRects())) {
      const dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom);
      if (dy > max || dx > 24) continue;
      const d = dy * 4 + dx;
      if (!best || d < best.d) best = { v: keyAt(el), d };
    }
  });
  return best ? (best as { v: number }).v : null;
}

/** which shown text a touch is in: the second column / row of two texts = 2, anything else = 1 (A-264 (2h)) */
export const sideOf = (el: Element | null): 1 | 2 => (el?.closest('.rv__b') ? 2 : 1);

/** what a tap is NOT (A-264 (2b)): a control of its own, or a touch that only ends something else */
export const OWN_CONTROLS = 'button, a, input, label, [role="button"]';

/**
 * `onVerse` = a plain tap on a verse; `onSelect` = system-selected words appeared inside the text; `lit()` = the arrival light is on (the tap
 * only ends it). Returns the unsubscribe.
 */
/** a click later than this after its pointerdown is not that touch's click (a long press ends far sooner: the system's 500 ms + a hold) */
const PRESS_MS = 1500;

export function listenVerseTap(box: HTMLElement, o: { onVerse(v: number, side: 1 | 2): void; onSelect(): void; lit(): boolean }): () => void {
  let had = hasSelection(), endAt = -1e9;
  let down = { x: 0, y: 0, sel: false, lit: false, t: -1e9 };
  const onSel = () => {
    if (hasSelection()) {
      had = true;
      const a = document.getSelection()?.anchorNode;
      if (a && box.contains(a)) o.onSelect();
    } else if (had) { had = false; endAt = performance.now(); }
  };
  const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY, sel: hasSelection() || performance.now() - endAt < 400, lit: o.lit(), t: performance.now() }; };
  const onClick = (e: MouseEvent) => {
    const el = e.target as Element | null;
    if (el?.closest(OWN_CONTROLS)) return;
    if (e.detail > 1) return; // the second click of a double click = a word is being selected
    // a click with no touch of its own (TalkBack / VoiceOver / a switch: a synthetic click, RUN 2 t10-kept) is judged by the page NOW,
    // never by a touch seconds earlier somewhere else
    if (performance.now() - down.t > PRESS_MS) down = { x: e.clientX, y: e.clientY, sel: false, lit: o.lit(), t: down.t };
    if (down.sel) { document.getSelection()?.removeAllRanges(); return; } // it ONLY closes the selection (iOS keeps it otherwise: WebKit 199430)
    if (hasSelection()) return; // the end of a mouse drag
    if (down.lit) return; // this tap only ends the arrival light
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return;
    const v = verseAt(box, el, e.clientX, e.clientY);
    if (v != null) o.onVerse(v, sideOf(el));
  };
  document.addEventListener('selectionchange', onSel);
  document.addEventListener('pointerdown', onDown, true);
  box.addEventListener('click', onClick);
  return () => {
    document.removeEventListener('selectionchange', onSel);
    document.removeEventListener('pointerdown', onDown, true);
    box.removeEventListener('click', onClick);
  };
}
