import { inAppOwn } from '@/state/readAloudText';
import { locateQuote, type PublicationAnchor } from '@/data/repo/quotes';

/**
 * A-248 (cloud_50): ONE quote-range resolver for the always-on mark (❝ at the first word + a bold underline of exactly the quote's words),
 * the arrival light of «Перейти до місця» and the Scripture verses. Pure parts (unit-tested): the whitespace-collapsed text of a block's
 * text nodes with a map back to (node, offset); the pieces of a [start, end) range per text node. The DOM part only splits text nodes and
 * wraps each piece in `<span class="q-u">` - never across a block, no CSS Custom Highlight API (Chrome 105 / Safari 17.2 > our floor).
 */
export const SKIP_MARKS = '.q-mark, .q-para';
export const WS = /\s/;
/** the block's text as `blockText` reads it (whitespace runs = one space, trimmed) + for each char the [node index, offset] it came from */
export function normMap(nodes: string[]): { text: string; at: Array<[number, number]> } {
  let text = ''; const at: Array<[number, number]> = [];
  nodes.forEach((s, n) => {
    for (let i = 0; i < s.length; i++) {
      if (WS.test(s[i])) { if (text && text[text.length - 1] !== ' ') { text += ' '; at.push([n, i]); } }
      else { text += s[i]; at.push([n, i]); }
    }
  });
  if (text.endsWith(' ')) { text = text.slice(0, -1); at.pop(); }
  return { text, at };
}
/** the [start, end) chars of the normalized text as pieces per node: [node index, from, to) in that node's own offsets */
export function piecesOf(at: Array<[number, number]>, start: number, end: number): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  for (let i = Math.max(0, start); i < Math.min(end, at.length); i++) {
    const [n, o] = at[i]; const last = out[out.length - 1];
    if (last && last[0] === n) last[2] = o + 1; else out.push([n, o, o + 1]);
  }
  return out;
}
/** the [from, to) of a Scripture fragment in the verse's SHOWN words (stress marks may be off): the words nearest the stored offset; null = gone */
export function fragmentIn(shown: string, words: string, hint: number): [number, number] | null {
  const tries = [words, words.normalize('NFD').replace(/́/g, '').normalize('NFC')];
  for (const w of tries) {
    if (!w) continue;
    let best = -1; let at = shown.indexOf(w);
    while (at >= 0) { if (best < 0 || Math.abs(at - hint) < Math.abs(best - hint)) best = at; at = shown.indexOf(w, at + 1); }
    if (best >= 0) return [best, best + w.length];
  }
  return null;
}

const textNodes = (block: Element): Text[] => {
  const out: Text[] = []; const w = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (!(n.parentElement?.closest(SKIP_MARKS)) && !inAppOwn(n, block)) out.push(n as Text); // A-265
  return out;
};
/** wraps the quote's words of a publication block (found by its TextQuoteSelector) -> the spans (first = the first word); [] = not found */
export function wrapQuote(block: Element, a: Pick<PublicationAnchor, 'exact' | 'prefix' | 'suffix' | 'para'>, id: number): HTMLElement[] {
  const nodes = textNodes(block);
  const { text, at } = normMap(nodes.map((n) => n.data));
  const hit = locateQuote([text], { ...a, para: 0 });
  if (!hit) return [];
  const spans: HTMLElement[] = [];
  for (const [n, from, to] of piecesOf(at, hit.at, hit.at + a.exact.length)) {
    const mid = nodes[n].splitText(from); mid.splitText(to - from);
    const s = document.createElement('span'); s.className = 'q-u'; s.dataset.q = String(id);
    mid.parentNode?.insertBefore(s, mid); s.appendChild(mid); spans.push(s);
  }
  return spans;
}
/** undoes `wrapQuote` (the text nodes merged back: the sanitized block is the app's own DOM, not React's) */
export function unwrapQuotes(root: Element): void {
  const parents = new Set<Node>();
  root.querySelectorAll('.q-u').forEach((s) => { const p = s.parentNode; if (!p) return; while (s.firstChild) p.insertBefore(s.firstChild, s); p.removeChild(s); parents.add(p); });
  parents.forEach((p) => p.normalize());
}

/** A-248 (4): the arrival - the first word to ~1/3 of the screen, exactly the quote's pieces lit 3 000 ms, then a 1 000 ms fade (CSS) */
export const LIGHT_MS = 3000;
export function scrollToThird(el: Element, under = 0): void { // `under` = what covers the page's top: never beneath it
  const c = el.closest('ion-content') as (HTMLElement & { getScrollElement?: () => Promise<HTMLElement> }) | null;
  const go = (sc: HTMLElement) => { const r = el.getBoundingClientRect(), b = sc.getBoundingClientRect(); sc.scrollTop += r.top - b.top - Math.max(b.height / 3, under); };
  if (c?.getScrollElement) void c.getScrollElement().then(go, () => el.scrollIntoView({ block: 'center' }));
  else el.scrollIntoView({ block: 'center' });
}
/** an arrival's jump KEPT while the page still grows above the target (the second text, fonts, pictures - a slow phone drew verse 9 under
 *  the screen, mirror screens 49259353517): for `ms` every size change of `root` places it again; the person's first touch / wheel / key ends it */
export function holdPlace(root: Element, place: () => void, ms = 1500): () => void {
  if (typeof ResizeObserver === 'undefined') return () => undefined;
  const ro = new ResizeObserver(() => place());
  const evs = ['pointerdown', 'wheel', 'touchstart', 'keydown'] as const;
  const stop = () => { ro.disconnect(); window.clearTimeout(t); evs.forEach((e) => document.removeEventListener(e, stop, true)); };
  const t = window.setTimeout(stop, ms);
  ro.observe(root);
  evs.forEach((e) => document.addEventListener(e, stop, { capture: true, passive: true }));
  return stop;
}
