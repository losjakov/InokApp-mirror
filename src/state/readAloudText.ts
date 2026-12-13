/**
 * cloud_49 T14 (A-222): THE reading filter - what «Слухати» says of a block. It reads a COPY: the text on screen is never changed. Skipped:
 * pictures and their captions, embedded players, footnote / verse numbers (`sup`), anything hidden from the screen reader, a link whose words
 * are an address (the words of an ordinary link are read), the source line. Whitespace is folded; an empty block is not a paragraph.
 */
const SKIP = 'figure, figcaption, img, picture, video, audio, iframe, svg, sup, script, style, [aria-hidden="true"], .no-read, .rd-n, .rd-zach, .rd-source, .q-mark, .q-para';
const ADDRESS = /^\s*(https?:\/\/|www\.)\S+\s*$/i;

export function blockText(el: Element): string {
  if (el.matches(SKIP)) return '';
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll(SKIP).forEach((x) => x.remove());
  c.querySelectorAll('a').forEach((a) => { if (ADDRESS.test(a.textContent ?? '')) a.remove(); });
  const s = (c.textContent ?? '').replace(/\s+/g, ' ').trim();
  return ADDRESS.test(s) ? '' : s;
}

/** the readable blocks of a root in order (each element gets its paragraph number in `data-ra`) */
export function readableBlocks(root: Element, selector: string): { el: HTMLElement; text: string }[] {
  const out: { el: HTMLElement; text: string }[] = [];
  root.querySelectorAll<HTMLElement>(selector).forEach((el) => {
    const text = blockText(el);
    if (!text) { el.removeAttribute('data-ra'); return; }
    el.dataset.ra = String(out.length);
    out.push({ el, text });
  });
  return out;
}
