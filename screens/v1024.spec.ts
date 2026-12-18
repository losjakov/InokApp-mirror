import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { ANDROID_UA } from './shared';

/**
 * cloud_51 - the 1.0.24 screens (A-258 ... A-268): what the browser can prove; the native halves are the device walks (emu_chapter.sh,
 * ios_sim_tour). One file for the version. Each block names its item; each was RED on the dist of v1.0.23 first (JOURNAL).
 */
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

// ---- T1 (A-267): the phone is told «our menu» at the finger's pointerdown on a reading text, BEFORE any selection; elsewhere «system's».
// RED on v1.0.23: nothing was told before a selection existed (the long press's system menu was already being built).
test.describe('T1 A-267 told at pointerdown', () => {
  test.use({ viewport: profiles['phone-light'].viewport, userAgent: ANDROID_UA, locale: 'uk-UA' });
  test('a verse -> ours; the search field -> the system\'s; an article -> ours', async ({ page }) => {
    await page.goto('/bible/mt/5');
    const v = shown(page, '[data-testid=bible-chapter] [data-v="5"]');
    await v.waitFor({ timeout: 30_000 });
    await v.dispatchEvent('pointerdown', { bubbles: true });
    expect(await page.evaluate(() => (window as { __inokOwnSel?: boolean }).__inokOwnSel)).toBe(true);
    await page.goto('/bible');
    const f = shown(page, '[data-testid=bs-field] input');
    await f.waitFor({ timeout: 30_000 });
    await f.dispatchEvent('pointerdown', { bubbles: true });
    expect(await page.evaluate(() => (window as { __inokOwnSel?: boolean }).__inokOwnSel)).toBe(false);
    await page.goto('/articles?id=2869');
    const p = shown(page, '[data-testid=article] .aview__body p');
    await p.waitFor({ timeout: 30_000 });
    await p.dispatchEvent('pointerdown', { bubbles: true });
    expect(await page.evaluate(() => (window as { __inokOwnSel?: boolean }).__inokOwnSel)).toBe(true);
  });
  // CD S406 (1): a finger on OUR bar (or its «Ще» sheet) while the selection lives is not «outside a reading text». RED before the fix:
  // the bar's button sent «system's» -> after «Поділитися» / «Перекласти» and Back a new ActionMode could take the system's path.
  test('a touch inside our selection bar and its «Ще» sheet keeps «ours»', async ({ page }) => {
    const told = () => page.evaluate(() => (window as { __inokOwnSel?: boolean }).__inokOwnSel);
    await page.goto('/bible/mt/5');
    await shown(page, '[data-testid=bible-chapter] [data-testid=rv-5]').waitFor({ timeout: 30_000 });
    await selectIn(page, 5, 2, 20);
    await expect(page.getByTestId('selbar')).toBeVisible();
    expect(await told()).toBe(true);
    await page.getByTestId('selbar-share').dispatchEvent('pointerdown', { bubbles: true });
    expect(await told()).toBe(true);
    await page.getByTestId('selbar-more').click();
    const sheet = page.getByTestId('selbar-more-sheet');
    await expect(sheet.getByTestId('selbar-select-all')).toBeVisible();
    await sheet.getByTestId('selbar-select-all').dispatchEvent('pointerdown', { bubbles: true });
    expect(await told()).toBe(true);
  });
});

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
  const F = JSON.parse(readFileSync(new URL('./fixtures/quotes_1024.json', import.meta.url), 'utf8')) as Record<string, unknown>;
  await p.evaluate((file) => { (window as { __inokQuotesSeeded?: string }).__inokQuotesSeeded = ''; window.dispatchEvent(new CustomEvent('inok-quotes-import', { detail: { file, clear: true } })); }, F[lang]);
  await expect.poll(() => p.evaluate(() => (window as { __inokQuotesSeeded?: string }).__inokQuotesSeeded), { timeout: 15_000 }).toMatch(/^\d+$/);
};
const keep = (p: Page, key: string, v: unknown) => p.addInitScript(([k, x]) => localStorage.setItem(`CapacitorStorage.${k}`, x), [key, JSON.stringify(v)] as const);

// ---- T2 (A-258 (1)(2)): the reader's ground decides every colour of the page, whatever the app's theme: 2 themes x 3 grounds, with a
// second text, the day's reading block (pills, heading), the saved quotes' marks and the arrival light. RED on v1.0.23: the words took the app's
// --ion-text-color (1:1 - 1.55:1 on the «wrong» pairs) and the reading pills the app's tokens.
for (const app of ['light', 'dark'] as const) for (const ground of ['white', 'sepia', 'dark'] as const) {
  test.describe(`T2 A-258 app ${app} x ground ${ground}`, () => {
    test.use({ viewport: profiles['phone-light'].viewport, userAgent: ANDROID_UA, locale: 'uk-UA', colorScheme: app });
    test('every text >= 4.5:1 on its ground, the verse = --rd-ink, axe colour 0', async ({ page }) => {
      await keep(page, 'settings', { theme: app });
      await keep(page, 'reader.v1', { text: 'uk', second: 'ru', ground });
      await page.goto('/bible/mt/5?r=1-12');
      await shown(page, '[data-testid=bible-chapter] [data-v="3"]').waitFor({ timeout: 30_000 });
      await seedQuotes(page);
      await page.waitForTimeout(600);
      const [ink, want] = await shown(page, '[data-testid=bible-chapter] [data-v="3"]').evaluate((v) => [getComputedStyle(v).color, getComputedStyle(v.closest('.rd-page')!).getPropertyValue('--rd-ink').trim()]);
      const hex = (h: string) => `rgb(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)})`;
      expect(ink).toBe(hex(want));
      expect(await textContrast(page, '[data-testid=bible-chapter]')).toEqual([]);
      const r = await new AxeBuilder({ page }).withRules(['color-contrast']).include('.ion-page:not(.ion-page-hidden) [data-testid=bible-chapter]').analyze();
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
      await page.screenshot({ path: `${OUT}reader-ground-${ground}-app-${app}__phone.png` });
    });
  });
}

// ---- T2 (A-258 (5)): a chapter opened by a link `?lang=en`, then ONLY the ground changed -> the kept text stays the person's (v1.0.23: en kept)
test.describe('T2 A-258 (5) a link\'s language is never kept by another choice', () => {
  test.use({ viewport: profiles['phone-light'].viewport, userAgent: ANDROID_UA, locale: 'ru-RU' });
  test('?lang=en + the ground -> kept text unchanged', async ({ page }) => {
    await keep(page, 'reader.v1', { text: 'ru' });
    await page.goto('/bible/mt/5?lang=en');
    await shown(page, '[data-testid=bible-chapter] [data-v="3"]').waitFor({ timeout: 30_000 });
    await shown(page, '[data-testid=rd-settings]').click();
    await page.locator('[data-testid^=rp-ground-sepia]').first().click();
    await page.waitForTimeout(500);
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('CapacitorStorage.reader.v1') ?? '{}'));
    expect(kept.ground).toBe('sepia');
    expect(kept.text).toBe('ru');
  });
});

// ---- T2 (A-258 (4)): the sample's third line is the last one drawn: no pixel of line 4, at all 7 sizes, a long cs verse
test.describe('T2 A-258 (4) the sample is cut clean', () => {
  test.use({ viewport: profiles['phone-light'].viewport, userAgent: ANDROID_UA, locale: 'uk-UA' });
  test('line 4 never shows under the third line', async ({ page }) => {
    for (let i = 0; i < 7; i++) {
      if (i === 0) await page.addInitScript(() => { if (!localStorage.getItem('CapacitorStorage.reader.v1')) localStorage.setItem('CapacitorStorage.reader.v1', JSON.stringify({ text: 'cs', size: 0 })); });
      else await page.evaluate((n) => localStorage.setItem('CapacitorStorage.reader.v1', JSON.stringify({ text: 'cs', size: n })), i);
      await page.goto('/bible/lk/1');
      await shown(page, '[data-testid=bible-chapter] [data-v="1"]').waitFor({ timeout: 30_000 });
      await shown(page, '[data-testid=rd-settings]').click();
      const sample = page.getByTestId('rp-sample').first();
      await sample.waitFor();
      // overflow:hidden clips at the PADDING box: the room under the text that can still paint = clientHeight - padding-top
      const c = await sample.evaluate((el) => { const cs = getComputedStyle(el); return { lh: parseFloat(cs.lineHeight), room: el.clientHeight - parseFloat(cs.paddingTop), size: cs.fontSize }; });
      expect(c.room, `size ${i} (${c.size})`).toBeLessThanOrEqual(Math.ceil(c.lh * 3) + 1);
    }
  });
});

// ---- T2 (A-258 (3) «А»): the header hidden on scroll -> the status bar's part of the reader's line is the header's colour (the clock readable
// on white / sepia); the line below keeps the ground. An iPhone-sized top inset (59 px) is set as the app sets it. RED on v1.0.23: the ground
// ran under the white clock.
for (const ground of ['white', 'sepia', 'dark'] as const) {
  test.describe(`T2 A-258 (3) the strip under the clock, ground ${ground}`, () => {
    test.use({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, locale: 'uk-UA' });
    test('the safe-area part = --inok-toolbar-bg while bare', async ({ page }) => {
      await keep(page, 'reader.v1', { text: 'uk', ground });
      await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.documentElement.style.setProperty('--safe-area-inset-top', '59px')));
      await page.goto('/bible/mt/5');
      await shown(page, '[data-testid=bible-chapter] [data-v="3"]').waitFor({ timeout: 30_000 });
      await page.evaluate(async () => { const c = Array.from(document.querySelectorAll('ion-content.rd-page')).pop() as HTMLIonContentElement; await c.scrollToPoint(0, 900, 0); await new Promise((r) => setTimeout(r, 120)); await c.scrollToPoint(0, 1400, 0); });
      await expect(shown(page, '[data-testid=bible-chapter]')).toHaveClass(/rd--bare/, { timeout: 5000 });
      const bg = await shown(page, '[data-testid=rd-line]').evaluate((l) => { const t = getComputedStyle(document.documentElement).getPropertyValue('--inok-toolbar-bg').trim(); return { img: getComputedStyle(l).backgroundImage, pad: getComputedStyle(l).paddingTop, t }; });
      expect(bg.pad).toBe('63px');
      expect(bg.img).toMatch(/linear-gradient\(rgb\(12, 100, 134\) 59px, rgb\(\d+, \d+, \d+\) 59px\)/);
      await page.screenshot({ path: `${OUT}reader-strip-${ground}__iphone.png`, clip: { x: 0, y: 0, width: 393, height: 140 } });
    });
  });
}

// ---- T3 (A-266 + J6): every door opens with the person's «Аа»; after each door the kept settings are byte for byte the same.
// RED on v1.0.23: the calendar's `?lang=ru` showed ru alone (cs + ru kept); a quote of another text replaced the first text.
const texts = (p: Page) => p.evaluate(() => {
  const box = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden) [data-testid=rd-text]')).pop();
  const a = box?.querySelector('.rv__a')?.getAttribute('lang') ?? box?.getAttribute('lang') ?? null;
  const b = box?.querySelector('.rv__b [data-v], .rv__b')?.closest('.rv__b')?.getAttribute('lang') ?? null;
  return `${a}+${b}`;
});
const keptNow = (p: Page) => p.evaluate(() => localStorage.getItem('CapacitorStorage.reader.v1'));
test.describe('T3 A-266 the doors', () => {
  test.use({ viewport: profiles['phone-light'].viewport, userAgent: ANDROID_UA, locale: 'ru-RU' });
  const KEPT = { text: 'cs', second: 'ru', size: 4, ground: 'sepia' };
  test('the calendar link ?lang=ru with cs + ru kept -> cs + ru', async ({ page }) => {
    await keep(page, 'reader.v1', KEPT);
    await page.goto('/bible/mt/5?r=1-5&lang=ru');
    await shown(page, '[data-testid=bible-chapter] [data-v="3"]').waitFor({ timeout: 30_000 });
    const before = await keptNow(page);
    expect(await texts(page)).toBe('cu-Cyrs+ru');
    expect(await keptNow(page)).toBe(before);
  });
  test('nothing kept + ?lang=en -> en (the link counts)', async ({ page }) => {
    await page.goto('/bible/mt/5?lang=en');
    await shown(page, '[data-testid=bible-chapter] [data-v="3"]').waitFor({ timeout: 30_000 });
    expect(await texts(page)).toBe('en+null');
    expect(await keptNow(page)).toBeNull();
  });
  test('a quote in a text NOT open -> cs + that text for this opening; › gives the person\'s pair back', async ({ page }) => {
    await keep(page, 'reader.v1', KEPT);
    await page.goto('/more/quotes');
    await page.waitForTimeout(800);
    await seedQuotes(page, 'uk'); // Mt 5:3 in uk
    const row = shown(page, '[data-testid^=qrow-]');
    await row.click();
    await shown(page, '[data-testid=quote-goto]').click();
    await shown(page, '[data-testid=bible-chapter] [data-v="3"]').waitFor({ timeout: 30_000 });
    await expect.poll(() => texts(page)).toBe('cu-Cyrs+uk');
    await expect(shown(page, '[data-testid=bible-chapter] .rv__b .q-mark').first()).toBeAttached(); // the words lit in the SECOND text (2a)
    const before = await keptNow(page);
    await shown(page, '[data-testid=rd-next]').click();
    await expect.poll(() => texts(page)).toBe('cu-Cyrs+ru');
    expect(await keptNow(page)).toBe(before);
  });
});
// J6: two columns (a tablet) - a uk quote's marks are drawn only in the uk column, never at random places of the cs words
test.describe('T3 J6 marks only in their own text, two columns', () => {
  test.use({ viewport: { width: 1000, height: 800 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  test('uk + cs, a uk quote of Mt 5:3: ❝ and the underline in the uk column only', async ({ page }) => {
    await keep(page, 'reader.v1', { text: 'uk', second: 'cs' });
    await page.goto('/bible/mt/5');
    await shown(page, '[data-testid=bible-chapter] [data-v="3"]').waitFor({ timeout: 30_000 });
    await seedQuotes(page, 'uk');
    await expect.poll(() => page.locator('.ion-page:not(.ion-page-hidden) .rv__a .q-mark').count()).toBeGreaterThan(0);
    // the uk quotes stand at 5:3 and 5:8 (the fixture's 5:7 is a cs quote: its mark belongs in the cs column)
    expect(await page.locator('.ion-page:not(.ion-page-hidden) .rv__b [data-testid=q-mark-3], .ion-page:not(.ion-page-hidden) .rv__b [data-testid=q-mark-8]').count()).toBe(0);
    expect(await page.locator('.ion-page:not(.ion-page-hidden) .rv__a [data-testid=q-mark-7]').count()).toBe(0);
    await page.screenshot({ path: `${OUT}reader-two-cols-marks__tablet.png` });
  });
});

// ---- T5 (A-263 + J7): every sheet's head stands; the body scrolls; nothing under the bottom inset; the word at the right closes it.
// RED on v1.0.23: scrolled to the end, the title left the sheet's box (the whole sheet scrolled), no word in the head.
const sheetFacts = (p: Page) => p.evaluate(() => {
  const body = Array.from(document.querySelectorAll<HTMLElement>('ion-modal.form-sheet .form-sheet__body')).pop()!;
  const sc = [body, ...Array.from(body.querySelectorAll<HTMLElement>('*'))].find((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 2) ?? body;
  sc.scrollTop = sc.scrollHeight;
  const b = body.getBoundingClientRect(); const h = body.querySelector('.form-sheet__title')!.getBoundingClientRect();
  const last = Array.from(body.querySelectorAll<HTMLElement>('ion-button, button, ion-toggle, p, label')).filter((e) => e.getClientRects().length).pop()!.getBoundingClientRect();
  const inset = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-bottom')) || 0;
  const done = body.querySelector('.form-sheet__done')?.getBoundingClientRect() ?? null;
  return { titleIn: h.top >= b.top - 1 && h.bottom <= b.bottom, lastAbove: last.bottom <= innerHeight - inset + 1, wide: body.scrollWidth <= body.clientWidth + 1 && Array.from(body.querySelectorAll<HTMLElement>('*')).every((e) => !e.getClientRects().length || e.getBoundingClientRect().right <= b.right + 1), // RUN 2 mirror: «Церковнослов’янська» 330 px in 280
    done: done ? { w: Math.round(done.width), h: Math.round(done.height), right: Math.round(b.right - done.right), over: done.left < h.right - 3 && done.top < h.bottom - 3 && done.bottom > h.top + 3 } : null };
});
// RUN 3: the mirror's fonts are wider than this sandbox's -> a third case draws everything in a wide font (DejaVu Sans) so a word that only
// just fits here is caught here, not in the mirror («Налаштування» 42 px out)
for (const vp of [{ name: 'phone', w: 360, h: 640, font: 100, wide: '' }, { name: '320-font200', w: 320, h: 640, font: 200, wide: '' }, { name: '320-font200-wide', w: 320, h: 640, font: 200, wide: "* { font-family: 'DejaVu Sans' !important; }" }] as const) {
  test.describe(`T5 A-263 the reader panel's head stands, ${vp.name}`, () => {
    test.use({ viewport: { width: vp.w, height: vp.h }, userAgent: ANDROID_UA, locale: 'uk-UA' });
    test('scrolled to the end: title + «Готово» in the box, nothing under a 48 px inset, the word closes, the setting kept', async ({ page }) => {
      await page.addInitScript((f) => document.addEventListener('DOMContentLoaded', () => {
        const st = document.createElement('style'); st.textContent = `html { font-size: ${f.font}% !important; --safe-area-inset-bottom: 48px; } ${f.wide}`; document.head.append(st); }), { font: vp.font, wide: vp.wide });
      await page.goto('/bible/mt/5');
      await shown(page, '[data-testid=bible-chapter] [data-v="3"]').waitFor({ timeout: 30_000 });
      await shown(page, '[data-testid=rd-settings]').click();
      await page.getByTestId('rp-ground-sepia').first().click();
      await page.waitForTimeout(400);
      const f = await sheetFacts(page);
      await page.screenshot({ path: `${OUT}sheet-head-reader__${vp.name}.png` });
      if (vp.name === '320-font200') { await page.evaluate(() => document.querySelector('ion-modal.form-sheet [data-testid$=-cs]')?.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200);
        await page.screenshot({ path: `${OUT}sheet-reader-texts__${vp.name}.png` }); }
      expect(f.titleIn, 'the title in the sheet after scrolling').toBe(true);
      expect(f.lastAbove, 'nothing under the bottom inset').toBe(true);
      expect(f.wide, 'no side overflow').toBe(true);
      expect(await page.evaluate(() => Array.from(document.querySelectorAll('ion-modal.form-sheet .rpanel__toggle')).filter((t) => { const l = t.shadowRoot?.querySelector<HTMLElement>('[part=label]');
        return !!l && l.scrollWidth > l.clientWidth + 1; }).length), 'no toggle label cut to «…»').toBe(0);
      expect(f.done).not.toBeNull();
      expect(f.done!.h).toBeGreaterThanOrEqual(48); expect(f.done!.w).toBeGreaterThanOrEqual(48); expect(f.done!.over).toBe(false);
      await axe0(page, 'ion-modal.form-sheet');
      await page.getByTestId('reader-panel-top-done').click();
      await expect(page.locator('ion-modal.form-sheet .form-sheet__body')).toHaveCount(0);
      expect(JSON.parse((await keptNow(page)) ?? '{}').ground).toBe('sepia');
    });
  });
}

// T6 A-261: THE day's head and body on the block and on «День» - the date in three lines, the week line, the arrows in place,
// the lead paragraph, the reading rows (one link each, >= 44), two equal buttons; red day; no side overflow; axe 0
const calFacts = (p: Page, root: string) => p.evaluate((sel) => {
  const box = document.querySelector<HTMLElement>(`.ion-page:not(.ion-page-hidden) ${sel}`)!;
  const r = (e: Element | null) => (e ? e.getBoundingClientRect() : null);
  const rows = Array.from(box.querySelectorAll<HTMLElement>('.cal-rw__row'));
  const same = rows.filter((a) => a.tagName === 'A').every((a) => {
    a.scrollIntoView({ block: 'center' });
    const [l, z] = [a.querySelector('.cal-rw__left > span'), a.querySelector('.cal-rw__ref')].map((e) => r(e)!);
    const hit = (x: DOMRect) => document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2)?.closest('a');
    return hit(l) === a && hit(z) === a && a.querySelectorAll('a, button, [tabindex]').length === 0;
  });
  const bt = Array.from(box.querySelectorAll('.cal-bt ion-button')).map((b) => r(b)!);
  const date = box.querySelector('.cal-hd__date')!;
  const red = getComputedStyle(document.documentElement).getPropertyValue('--inok-red').trim();
  const prev = r(box.querySelector('[data-testid$="-prev"]'))!; const next = r(box.querySelector('[data-testid$="-next"]'))!; const mid = r(box.querySelector('.cal-hd__mid'))!;
  return {
    lines: date.querySelectorAll(':scope > span:not(.sr-only)').length,
    dateColor: getComputedStyle(date).color, weekColor: getComputedStyle(box.querySelector('.cal-heading') ?? date).color, red,
    feast: box.querySelectorAll('.cal-hd .sr-only').length,
    arrows: prev.right <= mid.left + 1 && next.left >= mid.right - 1 && Math.abs(prev.top - next.top) < 1,
    rows: rows.map((a) => Math.round(r(a)!.height)), same,
    bt: bt.map((b) => ({ w: Math.round(b.width), h: Math.round(b.height), y: Math.round(b.top) })),
    fontSize: parseFloat(getComputedStyle(box).fontSize),
    wide: document.documentElement.scrollWidth <= innerWidth + 1 && box.scrollWidth <= box.clientWidth + 1,
    chips: box.querySelectorAll('.cal-chips, .cal-sec__h:not(.sr-only)').length,
    away: box.querySelector('.cal-hd')!.classList.contains('cal-hd--away'),
  };
}, root);
const rgbOf = async (p: Page, c: string) => p.evaluate((v) => { const d = document.createElement('i'); d.style.color = v; document.body.append(d); const x = getComputedStyle(d).color; d.remove(); return x; }, c);
const T6_VP = [
  { name: 'phone-light', w: 390, h: 844, scheme: 'light', font: 100 }, { name: 'phone-dark', w: 390, h: 844, scheme: 'dark', font: 100 },
  { name: '320-font200', w: 320, h: 640, scheme: 'light', font: 200 }, { name: 'tablet', w: 800, h: 1280, scheme: 'light', font: 100 },
] as const;
for (const vp of T6_VP) {
  test.describe(`T6 A-261 the calendar, ${vp.name}`, () => {
    test.use({ viewport: { width: vp.w, height: vp.h }, colorScheme: vp.scheme, userAgent: ANDROID_UA, locale: 'uk-UA' });
    const font = async (page: Page) => page.addInitScript((f) => document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style'); st.textContent = `html { font-size: ${f}% !important; }`; document.head.append(st); }), vp.font);
    test('the block: a red day unfolded, then an ordinary day', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-11-02T07:00:00Z')); await font(page);
      await page.goto('/home');
      const cal = shown(page, '[data-testid=calendar]');
      await expect(cal.getByTestId('cal-heading')).toBeVisible({ timeout: 30_000 });
      await cal.getByTestId('cal-day-prev').click(); // 1 Nov: a red Sunday
      await expect(cal).toHaveAttribute('data-date', '2026-11-01');
      await cal.getByTestId('calendar-toggle').click();
      await expect(cal.getByTestId('cal-lead')).toHaveText('Глас 5. Посту немає.');
      const f = await calFacts(page, '[data-testid=calendar]');
      await cal.evaluate((e) => e.scrollIntoView()); await page.screenshot({ path: `${OUT}cal-block-red__${vp.name}.png` });
      const red = await rgbOf(page, f.red);
      expect(f.lines, 'three date lines').toBe(3);
      expect([f.dateColor, f.weekColor], 'a red day: the date and the week line red').toEqual([red, red]);
      expect(f.feast, '«свято» said once').toBe(1);
      expect(f.arrows, 'the arrows at the sides, level').toBe(true);
      expect(f.away, '«Сьогодні» off its own day').toBe(true);
      expect(f.fontSize, 'the secondary type').toBe(14 * vp.font / 100);
      expect(f.rows.length).toBeGreaterThan(0); expect(Math.min(...f.rows)).toBeGreaterThanOrEqual(44);
      expect(f.same, 'label / zachalo / ref = ONE link').toBe(true);
      expect(f.bt.length).toBe(2); expect(Math.abs(f.bt[0].w - f.bt[1].w), 'equal width').toBeLessThanOrEqual(1); expect(Math.min(f.bt[0].h, f.bt[1].h)).toBeGreaterThanOrEqual(44);
      expect(f.wide, 'no side overflow').toBe(true);
      expect(f.chips, 'no chips, no visible headings').toBe(0);
      await axe0(page, '[data-testid=calendar]');
      await cal.getByTestId('cal-day-today').click();
      await expect(cal).toHaveAttribute('data-date', '2026-11-02');
      const g = await calFacts(page, '[data-testid=calendar]');
      expect(g.away).toBe(false); expect(g.dateColor).not.toBe(red); expect(g.feast).toBe(0);
      await cal.evaluate((e) => e.scrollIntoView()); await page.screenshot({ path: `${OUT}cal-block__${vp.name}.png` });
    });
    test('«День»: the eye and the picker under the arrows; every reading row opens its place', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-12-14T07:00:00Z')); await font(page);
      await page.goto('/calendar/2026-12-13');
      const v = shown(page, '[data-testid=cal-day-view]');
      await expect(v.getByTestId('cal-heading')).toBeVisible({ timeout: 30_000 });
      const f = await calFacts(page, '[data-testid=cal-day-view]');
      await page.screenshot({ path: `${OUT}cal-day-red__${vp.name}.png`, fullPage: true });
      expect(f.lines).toBe(3); expect(f.away).toBe(true); expect(f.arrows).toBe(true); expect(f.same).toBe(true); expect(f.wide).toBe(true);
      expect(f.bt.length, 'the page folds nothing: no buttons').toBe(0);
      await expect(v.getByTestId('cal-lead')).toHaveText(/^Глас 3\. Різдвяний піст\. Риба/);
      await expect(v.locator('.cal-hd__side').last().getByTestId('cal-pick-input')).toHaveAttribute('aria-label', I18N.uk['calendar.pick']);
      await axe0(page, '[data-testid=cal-day-view]');
      const names = await v.getByTestId('cal-reading').evaluateAll((as) => as.map((a) => Array.from(a.querySelectorAll('.cal-rw__left > span, .cal-rw__ref')).map((e) => e.textContent).join(' ')));
      for (const [i, n] of names.entries()) await expect(v.getByTestId('cal-reading').nth(i), 'one spoken name = what is shown, in its order').toHaveAccessibleName(n);
      const row = v.getByTestId('cal-reading').first();
      const url = new URL((await row.getAttribute('data-url'))!);
      await row.locator('.cal-rw__left').click();
      await expect(page).toHaveURL(new RegExp(`/bible/${url.pathname.split('/')[2]}/`));
      await page.goto('/calendar/2026-11-02'); // the eye (its count is in the fixtures for this day) under ‹
      await expect(shown(page, '[data-testid=cal-day-view] .cal-hd__side [data-testid=views]')).toHaveAttribute('data-views', '57', { timeout: 30_000 });
    });
  });
}
test.describe('T6 A-261 offline, outside the range, legacy', () => {
  test.use({ viewport: { width: 360, height: 740 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  test('a day never kept: the head in one line + the notice; outside: the range line; the site silent: the old text with the same buttons', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-02T07:00:00Z'));
    await page.goto('/calendar/2026-11-20');
    const v = shown(page, '[data-testid=cal-day-view]');
    await expect(v.getByTestId('calendar-offline')).toBeVisible({ timeout: 30_000 });
    expect((await calFacts(page, '[data-testid=cal-day-view]')).lines).toBe(1);
    await page.screenshot({ path: `${OUT}cal-day-offline__phone.png` });
    await page.route(/fixtures\/calendar\.json/, (r) => r.abort());
    await page.goto('/home');
    const cal = shown(page, '[data-testid=calendar]');
    await expect(cal).toHaveAttribute('data-legacy', '1', { timeout: 30_000 });
    expect(await cal.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBe(14);
    await expect(cal.locator('.cal-bt ion-button')).toHaveCount(2);
    await expect(cal.getByTestId('calendar-toggle')).toHaveText('Розгорнути');
    await cal.evaluate((e) => e.scrollIntoView()); await page.screenshot({ path: `${OUT}cal-legacy__phone.png` });
  });
});

// T7 A-260: «Усі книги ›», «Усі єпархії ›», «Усі цитати ›» - ONE link component; a normal step (Back returns); the list as if just opened;
// 320 px x 3 languages + 200 %: never cut (under the heading when narrow); a tablet's pane has no link (the list stands beside it)
const linkFacts = (p: Page, id: string) => p.evaluate((tid) => {
  const a = document.querySelector<HTMLElement>(`.ion-page:not(.ion-page-hidden) [data-testid=${tid}]`)!;
  const r = a.getBoundingClientRect(); const row = a.parentElement!; const h = row.firstElementChild !== a ? row.firstElementChild!.getBoundingClientRect() : null;
  return { tag: a.tagName, h: Math.round(r.height), inside: r.left >= 0 && r.right <= innerWidth + 0.5, whole: a.scrollWidth <= a.clientWidth + 1,
    over: !!h && h.right > r.left + 1 && h.bottom > r.top + 1 && h.top < r.bottom - 1, under: !!h && r.top >= h.bottom - 1, text: a.textContent };
}, id);
test.describe('T7 A-260 the three links, phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  test('a chapter: «Мф. 5 ▾» -> «Усі книги ›» = 2 taps; Back returns', async ({ page }) => {
    await page.goto('/bible/mt/5');
    await shown(page, '[data-testid=rd-label]').click();
    const a = shown(page, '[data-testid=all-books]');
    await expect(a).toHaveText(I18N.uk['scripture.all_books']);
    await expect(a).toHaveRole('link');
    await page.waitForTimeout(800); await page.screenshot({ path: `${OUT}all-books__phone-light.png` });
    await axe0(page, '[data-testid=bible-book]');
    await a.click();
    await expect(page).toHaveURL(/\/bible$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/bible\/mt$/);
  });
  test('an eparchy: «Усі єпархії ›» -> the list as if just opened; Back returns', async ({ page }) => {
    await page.goto('/more/eparchies');
    const s = shown(page, '[data-testid=eparchy-search] input');
    await s.fill('Київ');
    const row = shown(page, '[data-testid^=erow-]');
    await row.click();
    const a = shown(page, '[data-testid=all-eparchies]');
    await expect(a).toHaveText(I18N.uk['eparchies.all']);
    await page.waitForTimeout(800); await page.screenshot({ path: `${OUT}all-eparchies__phone-light.png` });
    await axe0(page, '[data-testid=eparchy]');
    await a.click();
    await expect(page).toHaveURL(/\/more\/eparchies$/);
    await expect(shown(page, '[data-testid=eparchy-search] input')).toHaveValue('');
    await page.goBack();
    await expect(shown(page, '[data-testid=all-eparchies]')).toBeVisible();
  });
  test('a quote: «Усі цитати ›» at the right of the place; the list without the old filter / search', async ({ page }) => {
    await page.goto('/more/quotes');
    await page.waitForTimeout(800);
    await seedQuotes(page, 'uk');
    await shown(page, '[data-testid=quotes-f-scripture]').click();
    await shown(page, '[data-testid^=qrow-]').click();
    const a = shown(page, '[data-testid=all-quotes]');
    await expect(a).toHaveText(I18N.uk['quotes.all']);
    const f = await linkFacts(page, 'all-quotes');
    expect([f.tag, f.inside, f.whole, f.over]).toEqual(['A', true, true, false]);
    await page.waitForTimeout(800); await page.screenshot({ path: `${OUT}all-quotes__phone-light.png` });
    await axe0(page, '[data-testid=quote-card]');
    await a.click();
    await expect(page).toHaveURL(/\/more\/quotes$/);
    await expect(shown(page, '[data-testid=quotes-f-all]')).toHaveAttribute('aria-pressed', 'true');
  });
});
for (const lang of ['uk', 'ru', 'en'] as const) for (const font of [100, 200]) {
  test.describe(`T7 A-260 320 px ${lang} ${font} %`, () => {
    test.use({ viewport: { width: 320, height: 640 }, userAgent: ANDROID_UA, locale: lang === 'uk' ? 'uk-UA' : lang === 'ru' ? 'ru-RU' : 'en-US' });
    test('the book: the link whole, inside, never over the heading, >= 48', async ({ page }) => {
      await page.addInitScript((f) => document.addEventListener('DOMContentLoaded', () => {
        const st = document.createElement('style'); st.textContent = `html { font-size: ${f}% !important; }`; document.head.append(st); }), font);
      await page.goto('/bible/lk');
      await shown(page, '[data-testid=all-books]').waitFor({ timeout: 30_000 });
      const f = await linkFacts(page, 'all-books');
      expect(f.text).toBe(I18N[lang]['scripture.all_books']);
      expect([f.inside, f.whole, f.over]).toEqual([true, true, false]);
      expect(f.h).toBeGreaterThanOrEqual(48);
      if (font === 200) await page.screenshot({ path: `${OUT}all-books__320-${lang}-font200.png` });
    });
  });
}
test.describe('T7 A-260 tablet: no link beside its own list', () => {
  test.use({ viewport: { width: 1000, height: 800 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  test('the eparchy pane and the quote pane carry no link; the book page carries one', async ({ page }) => {
    await page.goto('/more/eparchies');
    await shown(page, '[data-testid^=erow-]').click();
    await expect(shown(page, '[data-testid=eparchy-pane] [data-testid=eparchy]')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('[data-testid=all-eparchies]')).toHaveCount(0);
    await page.goto('/more/quotes');
    await page.waitForTimeout(800);
    await seedQuotes(page, 'uk');
    await expect(shown(page, '[data-testid=quote-card]')).toBeVisible();
    await expect(page.locator('[data-testid=all-quotes]')).toHaveCount(0);
    await page.goto('/bible/mt');
    await expect(page.locator('.ion-page:not(.ion-page-hidden) [data-testid=all-books]')).toHaveCount(1);
  });
});

// T8 A-259: the find in a chapter - the glass, «N з M» inside the field, ︿ ﹀ wrap, Enter, the current stop framed and in view under the
// line, the similar words strip, nothing -> «Шукати в книзі ›» (the book page with the words), ✕ / Back close it and keep the place
const findFacts = (p: Page) => p.evaluate(() => {
  const box = document.querySelector<HTMLElement>('.ion-page:not(.ion-page-hidden) [data-testid=bible-chapter]')!;
  const line = box.querySelector('[data-testid=rd-find]')?.getBoundingClientRect();
  const cur = Array.from(box.querySelectorAll<HTMLElement>('mark.f-hit--cur')).map((e) => e.getBoundingClientRect());
  return { marks: box.querySelectorAll('mark.f-hit').length, cur: cur.length, inView: !!cur[0] && !!line && cur[0].top >= line.bottom - 1 && cur[0].bottom <= innerHeight,
    count: box.querySelector('[data-testid=find-count]')?.textContent ?? null, focus: document.activeElement?.getAttribute('data-testid') ?? null,
    wide: document.documentElement.scrollWidth <= innerWidth + 1 && (!line || line.right <= innerWidth + 0.5) };
});
/** the Android Back as Ionic runs it: every listener registers, only the HIGHEST priority handler runs */
export const androidBack = (p: Page) => p.evaluate(() => {
  const hs: Array<[number, () => void]> = [];
  document.dispatchEvent(new CustomEvent('ionBackButton', { detail: { register: (pr: number, h: () => void) => hs.push([pr, h]) } }));
  hs.sort((a, b) => b[0] - a[0])[0]?.[1]();
});
const scrollTop = (p: Page) => p.evaluate(() => (document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=bible-chapter]') as HTMLIonContentElement).getScrollElement().then((e) => Math.round(e.scrollTop)));
for (const vp of [{ name: 'phone', w: 390, h: 844, font: 100, app: 'light', ground: 'white' }, { name: 'phone-dark-sepia', w: 390, h: 844, font: 100, app: 'dark', ground: 'sepia' },
  { name: 'phone-dark', w: 390, h: 844, font: 100, app: 'dark', ground: 'dark' }, { name: '320-font200', w: 320, h: 640, font: 200, app: 'light', ground: 'white' }] as const) {
  test.describe(`T8 A-259 the find in a chapter, ${vp.name}`, () => {
    test.use({ viewport: { width: vp.w, height: vp.h }, colorScheme: vp.app, userAgent: ANDROID_UA, locale: 'ru-RU' });
    test('«блажены» -> 9 similar stops, step, wrap, Enter; ✕ and Back close it in place; «Вифлеем» -> the book', async ({ page }) => {
      await keep(page, 'reader.v1', { text: 'ru', ground: vp.ground });
      await page.addInitScript((f) => document.addEventListener('DOMContentLoaded', () => {
        const st = document.createElement('style'); st.textContent = `html { font-size: ${f}% !important; }`; document.head.append(st); }), vp.font);
      await page.goto('/bible/mt/5');
      await shown(page, '[data-testid=bible-chapter] [data-v="3"]').waitFor({ timeout: 30_000 });
      const glass = shown(page, '[data-testid=rd-find-open]');
      await expect(glass).toHaveAccessibleName(I18N.ru['find.chapter']);
      const lab = await shown(page, '[data-testid=rd-label]').evaluate((e) => e.scrollWidth <= e.clientWidth + 1);
      expect(lab, '«Мф. 5 ▾» not cut beside the glass').toBe(true);
      await glass.click();
      expect((await findFacts(page)).focus, 'the field takes the focus').toBe('find-field');
      await shown(page, '[data-testid=find-field]').fill('блажены');
      await expect(shown(page, '[data-testid=find-count]')).toHaveText('1 из 9', { timeout: 10_000 });
      await expect(shown(page, '[data-testid=find-strip]')).toHaveText(`${I18N.ru['bsearch.similar']}: блаженны`); // the words found HERE
      let f = await findFacts(page);
      expect([f.marks >= 9, f.cur, f.inView, f.wide]).toEqual([true, 1, true, true]);
      await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}find-chapter__${vp.name}.png` });
      await axe0(page, '[data-testid=bible-chapter]');
      for (let i = 2; i <= 4; i++) { await shown(page, '[data-testid=find-next]').click(); await expect(shown(page, '[data-testid=find-count]')).toHaveText(`${i} из 9`); expect((await findFacts(page)).inView, `stop ${i} in view`).toBe(true); }
      await shown(page, '[data-testid=find-field]').press('Enter');
      await expect(shown(page, '[data-testid=find-count]')).toHaveText('5 из 9');
      for (let i = 0; i < 5; i++) await shown(page, '[data-testid=find-prev]').click();
      await expect(shown(page, '[data-testid=find-count]')).toHaveText('9 из 9'); // round the start
      const at = await scrollTop(page);
      await shown(page, '[data-testid=find-close]').click();
      await expect(shown(page, '[data-testid=rd-line]')).toBeVisible();
      f = await findFacts(page); expect(f.marks).toBe(0);
      expect(Math.abs((await scrollTop(page)) - at), 'the place kept').toBeLessThanOrEqual(2);
      await glass.click(); await shown(page, '[data-testid=find-field]').fill('блажены');
      await expect(shown(page, '[data-testid=find-count]')).toHaveText('1 из 9', { timeout: 10_000 });
      await androidBack(page);
      await expect(shown(page, '[data-testid=rd-line]')).toBeVisible();
      await expect(page).toHaveURL(/\/bible\/mt\/5$/);
      await glass.click(); await shown(page, '[data-testid=find-field]').fill('Вифлеем');
      await expect(shown(page, '[data-testid=find-count]')).toHaveText('0', { timeout: 10_000 });
      await expect(shown(page, '[data-testid=find-next]')).toBeDisabled();
      await page.screenshot({ path: `${OUT}find-none__${vp.name}.png` });
      await shown(page, '[data-testid=find-in-book]').click();
      await expect(page).toHaveURL(/\/bible\/mt$/);
      await expect(shown(page, '[data-testid=bs-field] input')).toHaveValue('Вифлеем');
      await page.goBack();
      await expect(page).toHaveURL(/\/bible\/mt\/5$/);
    });
  });
}
test.describe('T8 A-259 two texts and the book', () => {
  test.use({ viewport: { width: 1000, height: 800 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  test('a tablet with uk + ru: both columns searched, the first text then the second in each verse', async ({ page }) => {
    await keep(page, 'reader.v1', { text: 'uk', second: 'ru' });
    await page.goto('/bible/mt/5');
    await shown(page, '[data-testid=bible-chapter] .rv__b').waitFor({ timeout: 30_000 });
    await shown(page, '[data-testid=rd-find-open]').click();
    await shown(page, '[data-testid=find-field]').fill('Царство');
    await expect(shown(page, '[data-testid=find-count]')).toHaveText(/^1 з \d+$/, { timeout: 10_000 });
    const where = await page.evaluate(() => ['0', '1'].map((n) => document.querySelector(`.ion-page:not(.ion-page-hidden) mark[data-stop="${n}"]`)?.closest('p')?.className));
    expect(where).toEqual(['rv__a', 'rv__b']);
    await page.screenshot({ path: `${OUT}find-chapter__tablet.png` });
    await axe0(page, '[data-testid=bible-chapter]');
  });
  test('the book page: «Пошук у книзі», «Ця книга» first, the link hidden while results show; Back returns to the results', async ({ page }) => {
    await page.goto('/bible/mt');
    const f = shown(page, '[data-testid=bs-field] input');
    await expect(f).toHaveAttribute('placeholder', I18N.uk['find.book']);
    await f.fill('Віфлеєм');
    await expect(shown(page, '[data-testid=bs-scope-book]')).toHaveAttribute('aria-pressed', 'true');
    await expect(shown(page, '[data-testid=bs-scope-book]')).toHaveText(I18N.uk['bsearch.scope_book']);
    const hits = page.locator('.ion-page:not(.ion-page-hidden) [data-testid^=bs-hit-]');
    await expect(hits.first()).toBeVisible({ timeout: 10_000 });
    expect((await hits.evaluateAll((es) => es.map((e) => e.getAttribute('data-testid')!.split('-')[2]))).every((c) => c === 'Mt')).toBe(true);
    await expect(page.locator('.ion-page:not(.ion-page-hidden) [data-testid=all-books]')).toHaveCount(0);
    await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}find-book__tablet.png` });
    await axe0(page, '[data-testid=bible-book]');
    await shown(page, '[data-testid=bs-scope-all]').click();
    await expect.poll(() => hits.evaluateAll((es) => es.some((e) => e.getAttribute('data-testid')!.split('-')[2] === 'Lk'))).toBe(true);
    await hits.first().click();
    await expect(page).toHaveURL(/\/bible\/[a-z]+\/\d+/);
    await page.goBack();
    await expect(shown(page, '[data-testid=bs-field] input')).toHaveValue('Віфлеєм');
    await expect(hits.first()).toBeVisible();
  });
});
test.describe('T8 A-259 (6) «Публікації»: one ✕', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  test('✕ shown with the field EMPTY, closes; the Android Back folds the search and stays on the list', async ({ page }) => {
    await page.goto('/home'); await page.goto('/articles');
    await shown(page, '[data-testid=search-open]').click();
    const x = shown(page, '[data-testid=search-close]');
    await expect(x).toBeVisible();
    await expect(x.locator('button')).toHaveAccessibleName(I18N.uk['common.close']);
    await expect(shown(page, '[data-testid=back]')).toHaveCount(0);
    await expect(shown(page, '[data-testid=refresh]')).toHaveCount(0);
    await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}articles-search-open__phone-light.png` });
    await axe0(page, 'ion-header');
    await x.click();
    await expect(shown(page, '[data-testid=search-open]')).toBeVisible();
    await expect(shown(page, '[data-testid=back]')).toBeVisible();
    await shown(page, '[data-testid=search-open]').click();
    await shown(page, '[data-testid=articles-search] input').fill('лавр');
    await androidBack(page);
    await expect(shown(page, '[data-testid=search-open]')).toBeVisible();
    await expect(page).toHaveURL(/\/articles/);
  });
});

// ---- T9 (A-264 (2)): a tap on a verse beside the quotes' selection - one listener, one range, one menu, one toast. Port of CD's matrices
// (proto/a264_matrix*.mjs 01-04, 13-15, 26, 27 + (l)); RED on v1.0.23: a tap on the words did nothing, two numbers lit a gap, Back left the
// page, the menu lay over the player, words of the second text were never quoted, copied verses were glued.
const pickFacts = (p: Page) => p.evaluate(() => {
  const v = (q: string) => [...document.querySelectorAll<HTMLElement>(q)].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  const s = getSelection();
  return { head: v('[data-testid=qpick-head]')[0]?.textContent ?? null, bar: v('[data-testid=selbar]').length,
    lit: v('.ion-page:not(.ion-page-hidden) .rv--pick, .ion-page:not(.ion-page-hidden) .rv--pick2').map((e) => Number(e.dataset.v)),
    lit2: v('.ion-page:not(.ion-page-hidden) .rv--pick2').length, sel: s && !s.isCollapsed ? s.toString().trim() : '', path: location.pathname,
    toasts: v('ion-toast.app-toast').length };
});
/** a point on the WORDS of verse `v` (its first long text line), never on a number or a mark */
const wordsAt = (p: Page, v: number, second = false) => p.evaluate(([v, second]) => {
  const e = [...document.querySelectorAll<HTMLElement>(`.ion-page:not(.ion-page-hidden) [data-testid=${second ? 'rv2' : 'rv'}-${v}]`)].find((x) => x.getClientRects().length)!;
  const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n: Node | null; let best: Text | null = null;
  while ((n = w.nextNode())) if ((n as Text).data.trim().length > 12 && !(n.parentElement?.closest('button, .rv__b') && !second)) { best = n as Text; break; }
  const r = document.createRange(); r.selectNodeContents(best!); const c = r.getClientRects()[0];
  return { x: c.left + Math.min(60, c.width / 2), y: c.top + c.height / 2 };
}, [v, second] as const);
const tapWords = async (p: Page, v: number, second = false) => { const q = await wordsAt(p, v, second); await p.mouse.click(q.x, q.y); await p.waitForTimeout(350); };
const selectIn = (p: Page, v: number, from: number, to: number, v2?: number, second = false) => p.evaluate(([v, from, to, v2, second]) => {
  const tx = (x: number) => { const e = [...document.querySelectorAll<HTMLElement>(`.ion-page:not(.ion-page-hidden) [data-testid=${second ? 'rv2' : 'rv'}-${x}]`)].find((z) => z.getClientRects().length)!;
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n: Node | null; while ((n = w.nextNode())) if ((n as Text).data.trim().length > 12 && (second || !n.parentElement?.closest('.rv__b'))) return n; return null; };
  const r = document.createRange(); r.setStart(tx(v)!, from); r.setEnd(tx(v2 ?? v)!, to); const s = getSelection()!; s.removeAllRanges(); s.addRange(r);
}, [v, from, to, v2 ?? v, second] as const).then(() => p.waitForTimeout(600));
const T9_SPEECH = () => {
  class U { text: string; constructor(t: string) { this.text = t; } }
  (window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = U;
  const V = [{ lang: 'uk-UA', name: 'Г', voiceURI: 'uk', localService: true, default: true }];
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => V, speak() {}, cancel() {}, pause() {}, resume() {}, addEventListener() {}, removeEventListener() {}, speaking: false, paused: false } });
};
test.describe('T9 A-264 (2) the verse tap, phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  const open = async (page: Page, kept: Record<string, unknown> = {}) => {
    await keep(page, 'reader.v1', { text: 'uk', ...kept });
    await page.addInitScript(() => { (window as unknown as { __copied: string[] }).__copied = [];
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (s: string) => { (window as unknown as { __copied: string[] }).__copied.push(s); } } }); });
    await page.goto('/bible/mt/10');
    await shown(page, '[data-testid=bible-chapter] [data-v="5"]').waitFor({ timeout: 30_000 });
    await page.waitForTimeout(800);
  };
  test('01/02 a tap on the WORDS opens the menu, numbers on and off; the hidden number stays a button', async ({ page }) => {
    await open(page, { numbers: false });
    await tapWords(page, 3);
    expect((await pickFacts(page)).head, 'numbers off: the tap on the words opens the menu').toContain('10:3');
    expect((await pickFacts(page)).lit).toEqual([3]);
    const n = shown(page, '[data-testid=rd-n-3]');
    await expect(n).toHaveAttribute('aria-pressed', 'true');
    expect(await n.evaluate((e) => e.getBoundingClientRect().width), 'visually hidden').toBeLessThanOrEqual(1);
    await page.waitForTimeout(300); await page.screenshot({ path: `${OUT}verse-menu-numbers-off__phone-light.png` });
    await axe0(page, '[data-testid=bible-chapter]');
  });
  test('(b) a click with NO pointer of its own (TalkBack / a switch: a synthetic click) opens the menu even after a touch elsewhere', async ({ page }) => {
    // RUN 2 (emulator 50178500179, API 31 + 36): t10-kept «no Закладка» - the synthetic click was compared with the LAST touch (a long press
    // seconds earlier, far away) and dropped; an accessibility click carries no pointerdown of its own
    await open(page);
    await tapWords(page, 4); expect((await pickFacts(page)).head).toContain('10:4');
    await shown(page, '[data-testid=qpick-close]').click(); await page.waitForTimeout(1800);
    await page.evaluate(() => { const t = [...document.querySelectorAll<HTMLElement>('.ion-page:not(.ion-page-hidden) [data-testid=rv-2]')].find((z) => z.getClientRects().length)!;
      t.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: 1, clientY: 1 })); });
    await page.waitForTimeout(500);
    expect((await pickFacts(page)).head, 'the verse menu of verse 2').toContain('10:2');
  });
  test('03 two taps 1 and 3 = ONE range 1-3 lit = what is copied; inside ends it, the edge takes off, the only one closes', async ({ page }) => {
    await open(page);
    await tapWords(page, 1); await tapWords(page, 3);
    const f = await pickFacts(page);
    expect([f.head?.includes('10:1-3'), f.lit]).toEqual([true, [1, 2, 3]]);
    await shown(page, '[data-testid=qpick-copy]').click(); await page.waitForTimeout(300);
    const copied = await page.evaluate(() => (window as unknown as { __copied: string[] }).__copied[0] ?? '');
    expect(copied, 'the copy holds the three lit verses').toContain('10:1-3');
    await tapWords(page, 1); await tapWords(page, 3); await tapWords(page, 2);
    expect((await pickFacts(page)).lit, 'inside: the range ends at the tapped verse').toEqual([1, 2]);
    await tapWords(page, 1);
    expect((await pickFacts(page)).lit, 'the edge: that verse goes').toEqual([2]);
    await tapWords(page, 2);
    expect((await pickFacts(page)).head, 'the only verse: the menu closes').toBeNull();
  });
  test('04 menu open, then words selected: the menu goes, only the bar', async ({ page }) => {
    await open(page);
    await tapWords(page, 1);
    expect((await pickFacts(page)).head).not.toBeNull();
    await selectIn(page, 2, 3, 20);
    const f = await pickFacts(page);
    expect([f.head, f.bar]).toEqual([null, 1]);
  });
  test('(l) copy across verses = one space between them; one toast', async ({ page }) => {
    await open(page);
    await selectIn(page, 2, 0, 8, 3);
    await shown(page, '[data-testid=selbar-copy]').click(); await page.waitForTimeout(300);
    const copied = await page.evaluate(() => (window as unknown as { __copied: string[] }).__copied.at(-1) ?? '');
    expect(copied, 'no two words glued at the verse border').not.toMatch(/[.,;:!?»][А-ЯІЇЄҐA-Z]/u);
    expect((await pickFacts(page)).toasts, 'ONE toast').toBeLessThanOrEqual(1);
  });
  test('13 Back with the menu open closes the menu, the page stays; a page turn closes it', async ({ page }) => {
    await open(page);
    await tapWords(page, 1);
    await androidBack(page); await page.waitForTimeout(400);
    let f = await pickFacts(page);
    expect([f.head, f.path]).toEqual([null, '/bible/mt/10']);
    await tapWords(page, 1);
    await shown(page, '[data-testid=rd-next]').click(); await page.waitForTimeout(800);
    f = await pickFacts(page);
    expect(f.head, 'another chapter: no menu').toBeNull();
  });
  test('14 menu + the player: the pause stays reachable; 15 a verse low on the screen is not left under the menu', async ({ page }) => {
    await page.addInitScript(T9_SPEECH);
    await open(page);
    const low = await page.evaluate(() => { const tb = document.querySelector('ion-tab-bar')!.getBoundingClientRect().top;
      return [...document.querySelectorAll<HTMLElement>('.ion-page:not(.ion-page-hidden) .rd-text [data-v]')].filter((e) => { const r = e.getBoundingClientRect(); return r.height && r.bottom < tb - 10; }).map((e) => Number(e.dataset.v)).pop()!; });
    await tapWords(page, low); await page.waitForTimeout(700);
    const cov = await page.evaluate((v) => { const e = document.querySelector(`.ion-page:not(.ion-page-hidden) [data-testid=rv-${v}]`)!.getBoundingClientRect(), d = document.querySelector('[data-testid=qpick]')!.getBoundingClientRect(); return Math.round(e.bottom - d.top); }, low);
    expect(cov, `verse ${low}: not under the menu`).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${OUT}verse-menu__phone-light.png` });
    await shown(page, '[data-testid=qpick-close]').click();
    await shown(page, '[data-testid=ra-listen]').click(); await page.waitForTimeout(700);
    await tapWords(page, 1); await page.waitForTimeout(500);
    const r = await page.evaluate(() => { const t = document.querySelector('[data-testid=ra-toggle]'); if (!t) return 'no player'; const b = t.getBoundingClientRect();
      const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return `pause ${!!e?.closest('[data-testid=ra-toggle]')}, menu ${!!document.querySelector('[data-testid=qpick]')}`; });
    expect(r).toBe('pause true, menu true');
    await page.screenshot({ path: `${OUT}verse-menu-player__phone-light.png` });
  });
});
test.describe('T9 A-264 (2h) two texts', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  test('26 words selected in the SECOND text are quoted from it; 27 a tap on it lights only that text and the head names it', async ({ page }) => {
    await keep(page, 'reader.v1', { text: 'uk', second: 'cs' });
    await page.goto('/bible/mt/10');
    await shown(page, '[data-testid=rv2-2]').waitFor({ timeout: 30_000 }); await page.waitForTimeout(800);
    await selectIn(page, 2, 0, 10, undefined, true);
    expect((await pickFacts(page)).bar).toBe(1);
    await shown(page, '[data-testid=selbar-add]').click();
    await expect(page.locator('[data-testid=quote-toast]')).toBeVisible({ timeout: 5000 });
    await page.evaluate(() => getSelection()?.removeAllRanges()); await page.waitForTimeout(600);
    await tapWords(page, 1, true);
    const f = await pickFacts(page);
    expect([f.lit2, f.head?.includes(I18N.uk['scripture.name_cs'])]).toEqual([1, true]);
    const ground = await page.evaluate(() => { const r = document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=rv-1]')!;
      return [getComputedStyle(r.querySelector('.rv__a')!).backgroundColor, getComputedStyle(r.querySelector('.rv__b')!).backgroundColor]; });
    expect(ground[0], 'the first text not lit').toBe('rgba(0, 0, 0, 0)');
    expect(ground[1]).not.toBe('rgba(0, 0, 0, 0)');
    await page.screenshot({ path: `${OUT}verse-menu-second-text__phone-light.png` });
  });
});

// ---- T10 (A-264): the bookmarks. RED on v1.0.23: no «Закладка» in the verse menu, no header icon, no «Мої закладки», no block on /bible.
/** the words of `css` (shown page) that a line break cuts inside: a word drawn on two lines = its own range has 2+ line boxes */
export const brokenWords = (p: Page, css: string) => p.evaluate((sel) => {
  const out: string[] = [];
  for (const e of Array.from(document.querySelectorAll(`.ion-page:not(.ion-page-hidden) ${sel}`))) {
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
test.describe('T10 A-264 the bookmarks, phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  test('new from the verse menu -> the ribbon, the filled icon; move + undo; the chapter\'s end; offline', async ({ page, context }) => {
    await keep(page, 'reader.v1', { text: 'uk' });
    await page.goto('/bible/mt/10');
    await shown(page, '[data-testid=bible-chapter] [data-v="5"]').waitFor({ timeout: 30_000 });
    await page.waitForTimeout(800);
    await context.setOffline(true);
    await expect(shown(page, '[data-testid=bm-icon] button')).toHaveAccessibleName(I18N.uk['bookmarks.icon_a11y']);
    await tapWords(page, 3);
    await expect(page.locator('[data-testid=qpick-mark]')).toHaveText(I18N.uk['bookmarks.word']);
    await page.screenshot({ path: `${OUT}verse-menu-bookmark__phone-light.png` });
    await page.locator('[data-testid=qpick-mark]').click();
    const sheet = page.locator('[data-testid=bm-new]');
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText('Мф.\u00a010:3');
    await expect(page.locator('[data-testid=bm-name-gospel]')).toHaveAttribute('aria-checked', 'true');
    await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}bookmark-new__phone-light.png` });
    await axe0(page, '[data-testid=bm-new]');
    await sheet.getByRole('button', { name: I18N.uk['chron.done'] }).click();
    await expect(page.locator('[data-testid=bm-toast]')).toBeVisible();
    await expect(shown(page, '[data-testid=bm-mark-3]')).toHaveAccessibleName(`Закладка «${I18N.uk['bookmarks.name_gospel']}»`);
    await expect(shown(page, '[data-testid=bm-icon] button')).toHaveAccessibleName(I18N.uk['bookmarks.icon_on_a11y']);
    // move: the verse menu on 5 -> the sheet lists it, «Переставити» -> the ribbon at 5; «Скасувати» -> back at 3
    await page.waitForTimeout(3000);
    await tapWords(page, 5);
    await page.locator('[data-testid=qpick-mark]').click();
    await expect(page.locator('[data-testid=bm-sheet]')).toContainText(I18N.uk['bookmarks.lead_verse']);
    await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}bookmark-sheet__phone-light.png` });
    await axe0(page, '[data-testid=bm-sheet]');
    await page.locator('[data-testid=bm-move-0]').click();
    await expect(shown(page, '[data-testid=bm-mark-5]')).toHaveCount(1);
    expect(await page.locator('.ion-page:not(.ion-page-hidden) [data-testid=bm-mark-3]').count()).toBe(0);
    await page.locator('[data-testid=bm-toast-retry]').click();
    await expect(shown(page, '[data-testid=bm-mark-3]')).toHaveCount(1);
    // the chapter's end: «Главу прочитано?» + «На Мф. 11» -> «✓ Закладка на Мф. 11» + «Скасувати»; the page does not turn
    const end = shown(page, '[data-testid=bm-end]');
    await end.scrollIntoViewIfNeeded();
    await expect(end).toContainText(I18N.uk['bookmarks.read_q']);
    await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}bookmark-end__phone-light.png` });
    await shown(page, '[data-testid=bm-end-go]').click();
    await expect(end).toContainText('✓ Закладка на Мф.\u00a011');
    expect(new URL(page.url()).pathname).toBe('/bible/mt/10');
    await shown(page, '[data-testid=bm-end-undo]').click();
    await expect(end).toContainText(I18N.uk['bookmarks.read_q']);
  });
});
for (const vp of [{ name: 'phone-light', w: 390, h: 844, app: 'light', font: 100 }, { name: 'phone-dark', w: 390, h: 844, app: 'dark', font: 100 },
  { name: 'tablet', w: 1000, h: 800, app: 'light', font: 100 }, { name: '320-font200', w: 320, h: 640, app: 'light', font: 200 }] as const) {
  test.describe(`T10 A-264 «Мої закладки», the start block, «Моє», ${vp.name}`, () => {
    test.use({ viewport: { width: vp.w, height: vp.h }, colorScheme: vp.app, userAgent: ANDROID_UA, locale: 'uk-UA' });
    test('three seeded cards, progress, today, the Optina card under them; /bible block; «Моє» count', async ({ page }) => {
      await page.addInitScript((f) => document.addEventListener('DOMContentLoaded', () => {
        const st = document.createElement('style'); st.textContent = `html { font-size: ${f}% !important; }`; document.head.append(st); }), vp.font);
      await page.goto('/more/bookmarks');
      await shown(page, '[data-testid=bm-page]').waitFor({ timeout: 30_000 });
      await expect(shown(page, '[data-testid=bm-optina]')).toBeVisible(); // empty: the explanation + the Optina card
      await seedBookmarks(page, 'uk');
      await expect(page.locator('.ion-page:not(.ion-page-hidden) [data-testid=bm-card]')).toHaveCount(3);
      const cards = await page.locator('.ion-page:not(.ion-page-hidden) [data-testid=bm-card]').allInnerTexts();
      expect(cards[0]).toContain('Євангеліє'); expect(cards[0]).toContain('10 з 89 глав'); expect(cards[0]).toContain(I18N.uk['bookmarks.today']);
      expect(cards[1]).toContain('4 з 171 глави');
      const cut = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.ion-page:not(.ion-page-hidden) .bm-card *')].filter((e) => {
        const c = e.closest('.bm-card')!.getBoundingClientRect(), r = e.getBoundingClientRect(); return (e.children.length === 0 && e.scrollWidth > e.clientWidth + 1) || r.right > c.right + 1; }).length);
      expect(cut, 'nothing cut').toBe(0);
      expect(await brokenWords(page, '.bm-card__t b'), 'no name broken inside a word').toEqual([]);
      await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}bookmarks__${vp.name}.png`, fullPage: false });
      await axe0(page, '[data-testid=bm-page]');
      const inApp = (to: string) => page.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')); }, to); // the browser's db lives in the page
      await inApp('/bible');
      await expect(page.locator('.ion-page:not(.ion-page-hidden) [data-testid=bm-srow]')).toHaveCount(3, { timeout: 30_000 });
      expect(await brokenWords(page, '.bm-srow__t b, .bm-srow__t span'), 'no name broken inside a word (320 @ 200 %: «Єванге|ліє» was)').toEqual([]);
      await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}bible-bookmarks__${vp.name}.png` });
      await axe0(page, '[data-testid=bm-start]');
      await inApp('/more');
      await expect(page.locator('.ion-page:not(.ion-page-hidden)').getByText('3 закладки')).toBeVisible({ timeout: 30_000 });
    });
  });
}
test.describe('T10 A-264 (10) the Optina rule button', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: ANDROID_UA, locale: 'ru-RU' });
  test('one button = two bookmarks, Евангелие Mt 1 (1 a day) and Апостол Acts 1 (2 a day); the card goes', async ({ page }) => {
    await page.goto('/more/bookmarks');
    await shown(page, '[data-testid=bm-optina-go]').click();
    await expect(page.locator('.ion-page:not(.ion-page-hidden) [data-testid=bm-card]')).toHaveCount(2);
    const t = (await page.locator('.ion-page:not(.ion-page-hidden) [data-testid=bm-page]').innerText()).replace(/\u00a0/g, ' ');
    expect(t).toContain('Евангелие'); expect(t).toContain('Апостол'); expect(t).toContain('в день: 2 главы'); expect(t).toContain('0 из 89 глав');
    expect(await page.locator('.ion-page:not(.ion-page-hidden) [data-testid=bm-optina]').count()).toBe(0);
  });
});

// ---- T11 (A-268): Q6 a search of 1-2 letter words only says so; Q8 a broken bundled manifest = the screen's error card; Q18 the text's name
// in the interface's language; Q19 «Продовжити читання» follows the language. Each RED on v1.0.23 (JOURNAL).
test.describe('T11 A-268 Q6 / Q8 / Q18', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: ANDROID_UA, locale: 'ru-RU' });
  test('Q6 «и я», «в» -> the short-words line (start page, book page, the chapter\'s find); a phrase with short words still searches', async ({ page }) => {
    await page.goto('/bible');
    const f = shown(page, '[data-testid=bs-field] input');
    await f.waitFor({ timeout: 30_000 });
    for (const q of ['и я', 'в']) {
      await f.fill(q);
      await expect(shown(page, '[data-testid=bs-count]')).toHaveText(I18N.ru['bsearch.short'], { timeout: 10_000 });
      await expect(page.locator('.ion-page:not(.ion-page-hidden) [role=status]').filter({ hasText: I18N.ru['bsearch.short'] })).toHaveCount(1); // the reader hears it
    }
    await f.fill('"и я"');
    await expect(shown(page, '[data-testid=bs-count]')).not.toHaveText(I18N.ru['bsearch.short'], { timeout: 10_000 });
    await page.goto('/bible/mt');
    const fb = shown(page, '[data-testid=bs-field] input');
    await fb.waitFor({ timeout: 30_000 });
    await fb.fill('в');
    await expect(shown(page, '[data-testid=bs-count]')).toHaveText(I18N.ru['bsearch.short'], { timeout: 10_000 });
    await page.goto('/bible/mt/5');
    await shown(page, '[data-testid=bible-chapter] [data-v="3"]').waitFor({ timeout: 30_000 });
    await shown(page, '[data-testid=rd-find-open]').click();
    await shown(page, '[data-testid=find-field]').fill('и я');
    await expect(shown(page, '[data-testid=find-short]')).toHaveText(I18N.ru['bsearch.short'], { timeout: 10_000 });
  });
  test('Q8 a broken bundled manifest -> the error card with its buttons on /bible, a book, a chapter; Home works', async ({ page }) => {
    await page.route(/\/fixtures\/bible_manifest\.json(\?.*)?$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"texts": [' }));
    await page.goto('/home'); // ONE launch (a second launch after an error is the safe start on Home, A-245), in-app to each screen
    await shown(page, '[data-testid=tiles]').waitFor({ timeout: 20_000 });
    for (const path of ['/bible', '/bible/mt', '/bible/mt/5']) {
      await page.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')); }, path);
      const card = shown(page, '[data-testid=crash-screen]');
      await expect(card, path).toBeVisible({ timeout: 20_000 });
      await expect(card.getByTestId('crash-screen-retry')).toBeVisible();
      await expect(card.getByTestId('crash-screen-home')).toBeVisible();
    }
    await shown(page, '[data-testid=crash-screen-home]').click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(shown(page, '[data-testid=tiles]')).toBeVisible({ timeout: 20_000 });
  });
  test('Q8 the same broken manifest: the quotes (which only ADD the text\'s source) open, their rows shown', async ({ page }) => {
    await page.route(/\/fixtures\/bible_manifest\.json(\?.*)?$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"texts": [' }));
    await page.goto('/more/quotes');
    await page.waitForTimeout(1500);
    await seedQuotes(page, 'uk');
    await expect(shown(page, '[data-testid^=qrow-]')).toContainText(I18N.ru['scripture.name_uk'], { timeout: 15_000 });
    await expect(page.locator('[data-testid=crash-screen]:visible, [data-testid=crash]')).toHaveCount(0);
  });
  test('Q18 a saved verse shows its text\'s name in the interface\'s language (list row, card), never the stored English-or-other title', async ({ page }) => {
    await page.goto('/more/quotes');
    await page.waitForTimeout(1500);
    await seedQuotes(page, 'uk'); // saved by 1.0.23 in uk: title «Український текст … (blagovist.info)»
    const row = shown(page, '[data-testid^=qrow-]');
    await expect(row).toContainText(`Мф. 5:3 · ${I18N.ru['scripture.name_uk']}`, { timeout: 15_000 });
    await expect(row).not.toContainText('blagovist');
    await row.click();
    await expect(shown(page, '.qcard__line')).toContainText(I18N.ru['scripture.name_uk']);
    await expect(shown(page, '.qcard__line')).not.toContainText('blagovist');
  });
});

test.describe('T11 A-268 Q19 the continue card follows the language', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  const RU = (JSON.parse(readFileSync(new URL('../fixtures/articles_ru.json', import.meta.url), 'utf8')) as { items: Array<{ id: number; title: string }> }).items.find((a) => a.id === 2869)!;
  const place = async (p: Page) => { // read 2869 past its first screen for > 20 s, back to the list: the card
    await p.clock.install();
    await p.goto('/articles?id=2869');
    const a = shown(p, '[data-testid=article]');
    await expect(a).toBeVisible({ timeout: 20_000 });
    await a.evaluate(async (x) => { const el = await (x.closest('ion-content') as HTMLIonContentElement).getScrollElement(); const b = x.querySelector('.aview__body') as HTMLElement;
      el.scrollTop = b.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop + b.offsetHeight * 0.45; el.dispatchEvent(new Event('scroll')); });
    await p.waitForTimeout(400);
    await a.evaluate(async (x) => { const el = await (x.closest('ion-content') as HTMLIonContentElement).getScrollElement(); el.scrollTop += 2; el.dispatchEvent(new Event('scroll')); });
    await p.clock.fastForward(21_000); await p.waitForTimeout(1500);
    await shown(p, '[data-testid=back]').click();
    await expect(shown(p, '[data-testid=continue] .continue__title')).toHaveText('Обитель дитячої радості', { timeout: 10_000 });
  };
  const inApp = (p: Page, to: string) => p.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')); }, to);
  const switchTo = async (p: Page, l: string) => { await inApp(p, '/more/language'); await shown(p, `[data-testid=lang-${l}]`).click(); await expect.poll(() => p.evaluate(() => document.documentElement.lang)).toBe(l); await inApp(p, '/articles'); };
  test('uk -> ru, not cached: ONE request, the Russian title; back to uk: the cached one, no request; a new start: no request', async ({ page }) => {
    let asked = 0; let ru = false;
    await page.route(/\/fixtures\/articles\.json\?item=2869$/, async (r) => { if (!ru) return r.fallback(); asked++; const j = await (await r.fetch()).json() as { items: Array<{ id: number }> };
      await r.fulfill({ json: { ...j, items: j.items.map((x) => (x.id === 2869 ? { ...x, title: RU.title } : x)) } }); });
    await page.route(/\/fixtures\/articles_ru\.json/, async (r) => { const j = await (await r.fetch()).json() as { items: Array<{ id: number }> }; await r.fulfill({ json: { ...j, items: j.items.filter((x) => x.id !== 2869) } }); }); // not cached in ru
    await place(page);
    ru = true;
    await switchTo(page, 'ru');
    await expect(shown(page, '[data-testid=continue] .continue__title')).toHaveText(RU.title, { timeout: 15_000 });
    expect(asked, 'once per (id, language)').toBe(1);
    await switchTo(page, 'uk');
    await expect(shown(page, '[data-testid=continue] .continue__title')).toHaveText('Обитель дитячої радості', { timeout: 15_000 });
    await page.waitForTimeout(1500);
    expect(asked, 'uk is cached: no request').toBe(1);
  });
  test('uk -> ru offline: the old words stay, no message', async ({ page, context }) => {
    await place(page);
    await context.setOffline(true);
    await switchTo(page, 'ru');
    await page.waitForTimeout(2500);
    await expect(shown(page, '[data-testid=continue] .continue__title')).toHaveText('Обитель дитячої радості');
    await expect(page.locator('ion-alert, ion-toast.app-toast:not(.app-banner)')).toHaveCount(0);
  });
});

test.describe('RUN 2 device probes (emulator 50178500179)', () => {
  test.use({ viewport: { width: 360, height: 740 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  test('t3-facts: verse 5 cut by a saved quote into short pieces still gets a planted range -> OUR bar of 5 (API 36 said «no text»)', async ({ page }) => {
    await page.goto('/bible/mt/5');
    await shown(page, '[data-testid=bible-chapter] [data-v="5"]').waitFor({ timeout: 30_000 });
    await page.waitForTimeout(800);
    // a quote in the middle of verse 5 (as the walk's «В цитати» step leaves it): every text node of the verse shorter than 30
    await page.evaluate(() => { const e = [...document.querySelectorAll<HTMLElement>('.ion-page:not(.ion-page-hidden) [data-testid=rv-5]')].find((z) => z.getClientRects().length)!;
      const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n: Node | null; while ((n = w.nextNode())) if ((n as Text).data.trim().length > 30) break;
      const r = document.createRange(); r.setStart(n!, 14); r.setEnd(n!, 24); getSelection()!.removeAllRanges(); getSelection()!.addRange(r); });
    await page.waitForTimeout(600);
    await shown(page, '[data-testid=selbar-add]').click(); await page.waitForTimeout(1500);
    const longest = await page.evaluate(() => { const e = document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=rv-5]')!;
      const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let m = 0, n: Node | null; while ((n = w.nextNode())) m = Math.max(m, (n as Text).data.trim().length); return m; });
    expect(longest, 'the quote really cut the verse').toBeLessThan(30);
    const f = await page.evaluate(readFileSync(new URL('../scripts/sel_facts.js', import.meta.url), 'utf8').replace('__MODE__', 'plant')) as string;
    expect(f).toMatch(/^bar=5 coll=false len=\d+ in=true /);
  });
});

// ---- CD S406 (Q2): the copy-file restore - «Додати {a} цитат» counts quotes ONLY; the bookmarks say their own approved line beside it;
// 0 new quotes + N bookmarks = the bookmark line alone (button and toast). RED before: the button said «Додати 1 цитат» for a bookmark.
test.describe('Q2 restore counts', () => {
  test.use({ viewport: profiles['phone-light'].viewport, userAgent: ANDROID_UA, locale: 'uk-UA' });
  const T = I18N.uk;
  const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k]));
  const BM = { name: 'Ранок', code: 'mt', ch: 5, v: 3, color: 0 };
  const QT = { text: 'Блаженні чисті серцем, бо вони Бога побачать.', anchor: { kind: 'scripture', code: 'mt', ch: 5, v1: 8, v2: 8, tr: 'ukr' }, comments: [], created_at: '2026-12-01T10:00:00.000Z' };
  const file = (quotes: unknown[]) => ({ name: 'inok-quotes-2026-12-18.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'inok-quotes', version: 1, exported_at: '2026-12-18T00:00:00.000Z', app_version: '1.0.24', quotes, bookmarks: [BM] })) });
  test('0 quotes + 1 bookmark -> the bookmark line alone; 1 quote + 1 bookmark -> «Додати 1 цитат» + the bookmark line in the text', async ({ page }) => {
    const bm = fill(T['bookmarks.restore_sum'], { n: 1, a: 1 });
    await page.goto('/more/quotes');
    await page.getByTestId('quotes-file').waitFor({ state: 'attached', timeout: 30_000 });
    await page.getByTestId('quotes-file').setInputFiles(file([]));
    const sum = page.getByTestId('quotes-restore-sum');
    await expect(sum).toBeVisible();
    await expect(sum.locator('.alert-message')).toHaveText(bm);
    await expect(sum.locator('.alert-button:not(.alert-button-role-cancel)')).toHaveText(bm);
    await sum.locator('.alert-button:not(.alert-button-role-cancel)').click();
    await expect(page.getByTestId('quotes-restored')).toContainText(bm);
    await expect(page.getByTestId('quotes-restored')).not.toContainText(fill(T['quotes.restored'], { a: 1 }));
    await expect(sum).toHaveCount(0);
    await page.getByTestId('quotes-file').setInputFiles(file([{ ...QT }]));
    await expect(sum).toBeVisible();
    await expect(sum.locator('.alert-button:not(.alert-button-role-cancel)')).toHaveText(fill(T['quotes.restore_add'], { a: 1 }));
  });
});
