/**
 * cloud_49 T14 (A-222): THE reading filter - what «Слухати» says of a block. It reads a COPY: the text on screen is never changed. Skipped:
 * pictures and their captions, embedded players, footnote / verse numbers (`sup`), anything hidden from the screen reader, a link whose words
 * are an address (the words of an ordinary link are read), the source line. Whitespace is folded; an empty block is not a paragraph.
 */
/**
 * A-265 (cloud_51): html-lite leaves the author no `div` and no `button` (sanitize unwraps every div but a gallery), so inside an article each
 * `div`, `button`, `ion-button`, `[role=button]` is the APP's own (a photo's slot and its placeholder, the gallery, «В цитати — цей абзац»):
 * never said, never copied, never a quote's paragraph. One rule, no list of cases.
 */
export const APP_OWN = 'div, button, ion-button, [role="button"]';
/** is this node inside something the app put into the author's block (looked for up to the block only) */
export const inAppOwn = (n: Node | null, block: Element): boolean => {
  for (let e = n && (n.nodeType === 1 ? (n as Element) : n.parentElement); e && e !== block; e = e.parentElement) if (e.matches(APP_OWN)) return true;
  return false;
};
const SKIP = APP_OWN + ', figure, figcaption, img, picture, video, audio, iframe, svg, sup, script, style, [aria-hidden="true"], .no-read, .rd-n, .rd-zach, .rd-source, .q-mark, .q-para';
const ADDRESS = /^\s*(https?:\/\/|www\.)\S+\s*$/i;

/** `unsaid` = A-273's rule of the brackets (readAloudRefs.ts) */
export function blockText(el: Element, unsaid: (s: string) => string = (s) => s): string {
  if (el.matches(SKIP)) return '';
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll(SKIP).forEach((x) => x.remove());
  c.querySelectorAll('br').forEach((x) => x.replaceWith(' ')); // A-262 (3): a line's end is never a glued word
  if (el.tagName === 'LI') c.querySelectorAll('ul, ol').forEach((x) => x.remove()); // a nested list's items are steps of their own
  c.querySelectorAll('a').forEach((a) => { if (ADDRESS.test(a.textContent ?? '')) a.remove(); });
  const s = (c.textContent ?? '').replace(/\u00ad/g, '').replace(/\s+/g, ' ').trim(); // the invisible soft hyphen is not for the voice
  return ADDRESS.test(s) ? '' : unsaid(s);
}

/** the readable blocks of a root in order (each element gets its paragraph number in `data-ra`) */
export function readableBlocks(root: Element, selector: string, unsaid?: (s: string) => string): { el: HTMLElement; text: string }[] {
  const out: { el: HTMLElement; text: string }[] = [];
  // A-262 (3): a list = its items as steps (nested ones too)
  Array.from(root.querySelectorAll<HTMLElement>(selector)).flatMap((el) => (/^(UL|OL)$/.test(el.tagName) ? Array.from(el.querySelectorAll<HTMLElement>('li')) : [el])).forEach((el) => {
    const text = blockText(el, unsaid);
    if (!text) { el.removeAttribute('data-ra'); return; }
    el.dataset.ra = String(out.length);
    out.push({ el, text });
  });
  return out;
}
