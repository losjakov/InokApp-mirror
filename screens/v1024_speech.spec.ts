import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { readFileSync, readdirSync } from 'node:fs';

/**
 * T4 (A-262 + A-265 + J10) - «said = shown»: every word of title + subtitle + lead + body, in order, once; never two words glued; the app's
 * own words (a photo's placeholder, buttons) never said. The app's OWN functions (sanitize, asParagraphs, readableBlocks) bundled by esbuild
 * into a blank page. Wrappers are <section> (J10: every div inside an article is the app's). RED on v1.0.23: the subtitle not said, «a<br>b»
 * and unwrapped blocks glued, the placeholder said.
 */
const SEL = 'h1.card__title, .aview__subtitle, .aview__lead > *, .aview__body > *';
let BUNDLE = '';
test.beforeAll(async () => {
  const r = await build({
    stdin: { contents: `import * as H from '@/components/HtmlLite'; import * as R from '@/state/readAloudText'; import { articleLead } from '@/data/repo/articles';
      export const prep = (h) => (H.asParagraphs ? H.asParagraphs(H.sanitize(h, true)) : H.sanitize(h)); export const san = H.sanitize; export const lead = articleLead;
      export const blocks = R.readableBlocks; export const text = R.blockText;`, resolveDir: process.cwd(), loader: 'ts' },
    bundle: true, write: false, format: 'iife', globalName: 'S', alias: { '@': `${process.cwd()}/src` }, jsx: 'automatic', logLevel: 'error',
    define: { 'import.meta.env': '{}' }, loader: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.webp': 'empty', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.jpg': 'empty', '.gz': 'empty' },
  });
  BUNDLE = r.outputFiles[0].text;
});

test('T4 A-262 random markup (seed 42, 3 000 texts): every word said once, in order, never glued', async ({ page }) => {
  await page.goto('about:blank'); await page.addScriptTag({ content: BUNDLE });
  const r = await page.evaluate((sel) => {
    const S = (window as unknown as { S: Record<string, (...a: unknown[]) => unknown> }).S;
    let seed = 42; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648); const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
    let w = 0; const word = () => `w${++w}`; const words = () => Array.from({ length: 1 + Math.floor(rnd() * 3) }, word).join(' ');
    const inl = (d: number): string => { const k = rnd(); if (k < 0.5 || d > 2) return words(); if (k < 0.58) return `${words()}<br>${words()}`; const t = pick(['strong', 'em', 'u', 'span', 'b', 'i', 'font']); return ` <${t}>${inl(d + 1)}</${t}> ${words()}`; };
    const blk = (d: number): string => { const k = rnd();
      if (k < 0.2) return ` ${inl(0)} `; if (k < 0.26) return '<br>'; if (k < 0.3) return ' '; if (k < 0.36) return ' <!-- a note --> ';
      if (k < 0.46) return `<ul>${Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => `<li>${inl(1)}${rnd() < 0.2 && d < 2 ? `<ul><li>${inl(1)}</li><li>${inl(1)}</li></ul>` : ''}</li>`).join('')}</ul>`;
      if (k < 0.52) return `<table><tr><td>${inl(1)}</td><td>${inl(1)}</td></tr><tr><td>${inl(1)}</td></tr></table>`;
      const t = pick(['p', 'p', 'p', 'h2', 'h3', 'div', 'blockquote', 'section', 'center']);
      return /^(div|blockquote|section|center)$/.test(t) && d < 3 ? `<${t}>${Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => blk(d + 1)).join('')}</${t}>` : `<${t}>${inl(0)}</${t}>`; };
    let bad = 0; const ex: string[] = [];
    for (let i = 0; i < 3000; i++) {
      w = 0; const L = blk(0) + (rnd() < 0.5 ? blk(0) : ''), B = Array.from({ length: 1 + Math.floor(rnd() * 5) }, () => blk(0)).join('');
      const art = document.createElement('article');
      art.innerHTML = `<h1 class="card__title">title</h1><p class="aview__subtitle">sub</p><section class="aview__lead">${S.prep(L)}</section><section class="aview__body">${S.prep(B)}</section>`;
      const got = (S.blocks(art, sel) as { text: string }[]).map((x) => x.text).join(' ').split(/\s+/).filter(Boolean).join(' ');
      const want = ['title', 'sub', ...Array.from({ length: w }, (_, j) => `w${j + 1}`)].join(' ');
      if (got !== want) { bad++; if (ex.length < 3) ex.push(`${(L + ' ## ' + B).slice(0, 160)} -> ${got.slice(0, 80)}`); }
    }
    return { bad, ex };
  }, SEL);
  expect(r.ex).toEqual([]);
  expect(r.bad).toBe(0);
});

test('T4 A-262 every fixture article x 3 languages: said = the words on screen = the author\'s words', async ({ page }) => {
  await page.goto('about:blank'); await page.addScriptTag({ content: BUNDLE });
  const items = readdirSync('fixtures').filter((f) => /^articles.*\.json$/.test(f)).flatMap((f) => {
    const d = JSON.parse(readFileSync(`fixtures/${f}`, 'utf8')); const l = Array.isArray(d) ? d : Array.isArray(d.items) ? d.items : [d];
    return (l as { title?: unknown; body?: unknown }[]).filter((a) => a && typeof a.title === 'string' && typeof a.body === 'string');
  });
  expect(items.length).toBeGreaterThan(5);
  const r = await page.evaluate(([its, sel]) => {
    const S = (window as unknown as { S: Record<string, (...a: unknown[]) => unknown> }).S;
    const n = (s: string) => s.replace(/[\s\u00ad]+/g, '');
    const bad: string[] = [];
    for (const a of its as { id: number; title: string; subtitle?: string; lead?: string; body?: string }[]) {
      const art = document.createElement('article');
      art.innerHTML = '<h1 class="card__title"></h1><p class="aview__subtitle"></p><section class="aview__lead"></section><section class="aview__body"></section>';
      art.children[0].textContent = a.title; art.children[1].textContent = a.subtitle ?? '';
      const lead = (S.lead(a) as string | null) ?? '';
      art.children[2].innerHTML = S.prep(lead) as string; art.children[3].innerHTML = S.prep(a.body ?? '') as string;
      const o = document.createElement('section'); o.innerHTML = (S.san(lead) as string) + ' ' + (S.san(a.body ?? '') as string);
      o.querySelectorAll('img, figure, figcaption, sup, .gallery').forEach((x) => x.remove());
      const want = n(a.title) + n(a.subtitle ?? '') + n(o.textContent ?? '');
      const said = n((S.blocks(art, sel) as { text: string }[]).map((y) => y.text).join(''));
      if (said !== want) bad.push(`${a.id}: said ${said.length} of ${want.length}`);
    }
    return bad;
  }, [items, SEL] as const);
  expect(r).toEqual([]);
});

test('T4 A-262 (c) / A-265: <div>a</div><div>b</div> is never «ab»; a photo\'s placeholder and buttons are never said', async ({ page }) => {
  await page.goto('about:blank'); await page.addScriptTag({ content: BUNDLE });
  const r = await page.evaluate((sel) => {
    const S = (window as unknown as { S: Record<string, (...a: unknown[]) => unknown> }).S;
    const art = document.createElement('article');
    art.innerHTML = `<h1 class="card__title">T</h1><section class="aview__lead">${S.prep('<div>a</div><div>b</div>')}</section><section class="aview__body">${S.prep('<p>c</p>')}<p><span class="body-pic"><div class="photo-wait"><div class="photo-wait__reason">Фото чекає Wi-Fi</div><button>Налаштування</button></div></span></p><p>d<button class="q-para">В цитати</button></p></section>`;
    return (S.blocks(art, sel) as { text: string }[]).map((x) => x.text);
  }, SEL);
  expect(r).toEqual(['T', 'a', 'b', 'c', 'd']);
});
