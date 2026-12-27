import { expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, readFileSync } from 'node:fs';

/** The helpers of the version specs (v1024, v1025): ONE copy. A spec file is never imported by another - its tests would be registered twice. */
export const profiles = JSON.parse(readFileSync(new URL('./profiles.json', import.meta.url), 'utf8')) as Record<string, { viewport: { width: number; height: number }; deviceScaleFactor: number; colorScheme: 'light' | 'dark'; locale: string }>;
export const OUT = new URL('./out/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
export const I18N: Record<string, Record<string, string>> = Object.fromEntries(['uk', 'ru', 'en'].map((l) => [l, JSON.parse(readFileSync(new URL(`../src/i18n/${l}.json`, import.meta.url), 'utf8'))]));
export const shown = (p: Page, css: string) => p.locator(`.ion-page:not(.ion-page-hidden) ${css}`).first();
export const axe0 = async (p: Page, include?: string) => {
  let b = new AxeBuilder({ page: p }); if (include) b = b.include(include);
  const r = await b.analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
};

/** every visible text inside `root` against its own painted ground (the first non-transparent background up the tree): the worst ones */
export const textContrast = (p: Page, root: string) => p.evaluate((sel) => {
  const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
  const lum = (c: number[]) => { const x = c.slice(0, 3).map((v) => { const y = v / 255; return y <= 0.03928 ? y / 12.92 : ((y + 0.055) / 1.055) ** 2.4; }); return 0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2]; };
  const groundOf = (e: Element | null): string => {
    for (let n = e; n; n = n.parentElement) {
      const b = getComputedStyle(n).backgroundColor; const a = rgb(b);
      if (!/transparent/.test(b) && (a.length < 4 || a[3] > 0.5)) return b;
      const sh = n.shadowRoot?.querySelector('.inner-scroll, #background-content'); if (sh) { const sb = getComputedStyle(sh).backgroundColor; if (!/transparent|, 0\)/.test(sb)) return sb; }
    }
    return 'rgb(255,255,255)';
  };
  const box = Array.from(document.querySelectorAll(sel)).find((e) => e.getClientRects().length > 0 && !e.closest('.ion-page-hidden'));
  if (!box) return ['no root'];
  const bad: string[] = [];
  const all = [box, ...Array.from(box.querySelectorAll('*'))];
  for (const e of all) {
    const own = Array.from(e.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? '').trim());
    if (!own || !(e as HTMLElement).getClientRects().length) continue;
    const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    if ((e as HTMLElement).closest('.sr-only, [aria-hidden=true]')) continue;
    const fg = cs.color; const bg = groundOf(e);
    const a = lum(rgb(fg)), b = lum(rgb(bg)); const r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (r < 4.5) bad.push(`${e.tagName.toLowerCase()}.${(e as HTMLElement).className} «${(e.textContent ?? '').trim().slice(0, 20)}» ${fg} on ${bg} = ${r.toFixed(2)}`);
  }
  return bad.slice(0, 8);
}, root);

export const seedQuotes = async (p: Page, lang = 'uk') => {
  await p.locator('ion-tabs').waitFor({ state: 'attached', timeout: 30_000 }); // the app has started: before that nobody hears the event (cloud_52: 800 ms were not enough on a loaded machine)
  const F = JSON.parse(readFileSync(new URL('./fixtures/quotes_1024.json', import.meta.url), 'utf8')) as Record<string, unknown>;
  await p.evaluate((file) => { (window as { __inokQuotesSeeded?: string }).__inokQuotesSeeded = ''; window.dispatchEvent(new CustomEvent('inok-quotes-import', { detail: { file, clear: true } })); }, F[lang]);
  await expect.poll(() => p.evaluate(() => (window as { __inokQuotesSeeded?: string }).__inokQuotesSeeded), { timeout: 15_000 }).toMatch(/^\d+$/);
};

export const keep = (p: Page, key: string, v: unknown) => p.addInitScript(([k, x]) => localStorage.setItem(`CapacitorStorage.${k}`, x), [key, JSON.stringify(v)] as const);

/** a point on the WORDS of verse `v` (its first long text line), never on a number or a mark */
const wordsAt = (p: Page, v: number, second = false) => p.evaluate(([v, second]) => {
  const e = [...document.querySelectorAll<HTMLElement>(`.ion-page:not(.ion-page-hidden) [data-testid=${second ? 'rv2' : 'rv'}-${v}]`)].find((x) => x.getClientRects().length)!;
  const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n: Node | null; let best: Text | null = null;
  while ((n = w.nextNode())) if ((n as Text).data.trim().length > 12 && !(n.parentElement?.closest('button, .rv__b') && !second)) { best = n as Text; break; }
  const r = document.createRange(); r.selectNodeContents(best!); const c = r.getClientRects()[0];
  return { x: c.left + Math.min(60, c.width / 2), y: c.top + c.height / 2 };
}, [v, second] as const);

export const tapWords = async (p: Page, v: number, second = false) => { const q = await wordsAt(p, v, second); await p.mouse.click(q.x, q.y); await p.waitForTimeout(350); };

/** the words of `css` (shown page) that a line break cuts inside: a word drawn on two lines = its own range has 2+ line boxes */
export const brokenWords = (p: Page, css: string) => cutWords(p, `.ion-page:not(.ion-page-hidden) ${css}`);
/** the same anywhere in the document (sheets and docks stand outside the pages) */
export const cutWords = (p: Page, css: string) => p.evaluate((sel) => {
  const out: string[] = [];
  for (const e of Array.from(document.querySelectorAll(sel))) {
    const tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const t = n.textContent ?? ''; const re = /\S+/g; let m: RegExpExecArray | null;
      while ((m = re.exec(t))) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        const tops = new Set(Array.from(r.getClientRects()).map((x) => Math.round(x.top))); if (tops.size > 1) out.push(m[0]); }
    }
  }
  return out;
}, css);

export const seedBookmarks = async (p: Page, lang = 'uk') => {
  const F = JSON.parse(readFileSync(new URL('./fixtures/bookmarks_1024.json', import.meta.url), 'utf8')) as Record<string, unknown>;
  await p.evaluate((bookmarks) => { (window as { __inokBookmarksSeeded?: string }).__inokBookmarksSeeded = '';
    window.dispatchEvent(new CustomEvent('inok-bookmarks-import', { detail: { bookmarks, clear: true, rel: true } })); }, F[lang]);
  await expect.poll(() => p.evaluate(() => (window as { __inokBookmarksSeeded?: string }).__inokBookmarksSeeded), { timeout: 15_000 }).toMatch(/^\d+$/);
};

/** the system Back / the Android gesture as Ionic hears it: the highest priority runs, `next` = the one under it */
export const androidBack = (p: Page) => p.evaluate(() => {
  const hs: Array<[number, (next: () => void) => void]> = [];
  document.dispatchEvent(new CustomEvent('ionBackButton', { detail: { register: (pr: number, h: (next: () => void) => void) => hs.push([pr, h]) } }));
  hs.sort((a, b) => b[0] - a[0]);
  const run = (i: number): void => { hs[i]?.[1](() => run(i + 1)); };
  run(0);
});
