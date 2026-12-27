import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { ANDROID_UA, fakeSpeech, localPictures } from './shared';
import { onShown, SHOWN as SHOWN_PAGE } from './settle';

/**
 * cloud_50 - the 1.0.23 screens (A-245 ... A-250): what the browser can prove; the native halves are the device walks (emu_chapter.sh,
 * ios_sim_tour a3_cloud50). One file for the version (the screen ring's own spec keeps its 1.0.22 cases).
 */
const profiles = JSON.parse(readFileSync(new URL('./profiles.json', import.meta.url), 'utf8')) as Record<string, { viewport: { width: number; height: number }; deviceScaleFactor: number; colorScheme: 'light' | 'dark'; locale: string }>;
const OUT = new URL('./out/', import.meta.url).pathname;
const I18N: Record<string, Record<string, string>> = Object.fromEntries(['uk', 'ru', 'en'].map((l) => [l, JSON.parse(readFileSync(new URL(`../src/i18n/${l}.json`, import.meta.url), 'utf8'))]));
const words = async (p: Page, keys: string[]) => { const l = (await p.evaluate(() => document.documentElement.lang)) || 'uk'; return keys.map((k) => I18N[l][k]); };
mkdirSync(OUT, { recursive: true });
const appTheme = (p: Page, theme: 'light' | 'dark') => p.addInitScript((t) => localStorage.setItem('CapacitorStorage.settings', JSON.stringify({ theme: t })), theme);
/** WCAG contrast of two computed colours (rgb / rgba over the ground) */
const contrast = (p: Page, fg: string, bg: string) => p.evaluate(([f, b]) => {
  const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
  const lum = ([r, g, bl]: number[]) => { const c = [r, g, bl].map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const a = lum(rgb(f)), c = lum(rgb(b)); return (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
}, [fg, bg]);

// A-249 (1): the APP's theme decides every colour, in all four combinations phone light / dark x app light / dark. RED on 1.0.22 (phone dark
// + app light: the read-aloud icons white on the white bar - the root's CanvasText)
for (const phone of ['light', 'dark'] as const) for (const app of ['light', 'dark'] as const) {
  test.describe(`A-249 theme phone ${phone} x app ${app}`, () => {
    test.use({ viewport: profiles['phone-light'].viewport, deviceScaleFactor: 2, colorScheme: phone, locale: 'uk-UA', userAgent: ANDROID_UA });
    test('the read-aloud bar, the note and the page follow the app: icons visible, axe colour-contrast 0', async ({ page }) => {
      await appTheme(page, app);
      await fakeSpeech(page, true);
      await localPictures(page);
      await page.goto('/articles?id=2869');
      await onShown(page, 'ra-listen').click({ timeout: 30_000 });
      const bar = page.getByTestId('ra-bar');
      await expect(bar).toBeVisible();
      await expect(page.locator('html')).toHaveCSS('color-scheme', app);
      const ground = await bar.evaluate((b) => getComputedStyle(b).backgroundColor);
      for (const id of ['ra-voice', 'ra-prev', 'ra-toggle', 'ra-next', 'ra-speed', 'ra-stop']) {
        const [ink, own] = await page.getByTestId(id).evaluate((b) => [getComputedStyle(b).color, getComputedStyle(b).backgroundColor]);
        const bg = /rgba\(.*,\s*0\)|transparent/.test(own) ? ground : own; // a filled button (▶) on its own ground
        expect(await contrast(page, ink, bg), `${id} ${ink} on ${bg}`).toBeGreaterThanOrEqual(3);
      }
      await page.evaluate(() => { void Promise.reject(new TypeError('probe: theme')); }); // the A-245 note in the same theme
      await expect(page.getByTestId('crash-note')).toBeVisible();
      const r = await new AxeBuilder({ page }).withRules(['color-contrast']).include('[data-testid=ra-bar]').include('#inok-note').analyze();
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
      await page.screenshot({ path: `${OUT}theme-${phone}-phone-${app}-app__phone.png` });
    });
  });
}

// A-250: stepping swaps in ONE frame - every frame keeps the heading / text, the arrows never disabled, the line never an ISO date, the
// element below the block keeps its y while the next is read. RED on 1.0.22 (useCal null -> the bare date line, arrows off, the block shrank).
const PROBE = (sel: { box: string; must: string; line: string; arrows: string }) => {
  const w = window as any; w.__frames = [];
  const f = () => {
    const pages = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)'));
    const box = pages.map((p) => p.querySelector<HTMLElement>(sel.box)).filter(Boolean).pop() ?? null;
    const below = box?.nextElementSibling as HTMLElement | null;
    w.__frames.push({ must: !!box?.querySelector(sel.must), line: box?.querySelector(sel.line)?.textContent ?? '', off: Array.from(box?.querySelectorAll<HTMLButtonElement>(sel.arrows) ?? []).some((b) => b.disabled),
      y: below ? Math.round(below.getBoundingClientRect().top) : null, ready: box?.dataset.ready ?? '', key: box?.dataset.date ?? box?.dataset.ch ?? '' });
    if (w.__frames.length < 45) requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
};
type Frame = { must: boolean; line: string; off: boolean; y: number | null; ready: string; key: string };
const frames = (p: Page) => p.evaluate(() => (window as any).__frames as Frame[]);
test.describe('A-250 one-frame swap', () => {
  test.use({ viewport: profiles['phone-light'].viewport, deviceScaleFactor: 1, locale: 'uk-UA', userAgent: ANDROID_UA });
  test('Home calendar block: › and ‹ - no frame without the heading, arrows on, no ISO line, the page below never jumps', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-02T07:00:00Z'));
    await localPictures(page);
    await page.goto('/home');
    const cal = onShown(page, 'calendar');
    await expect(cal.getByTestId('cal-heading')).toBeVisible({ timeout: 30_000 });
    for (const [dir, want] of [['next', '2026-11-03'], ['prev', '2026-11-02'], ['prev', '2026-11-01']] as const) {
      await page.evaluate(PROBE, { box: '[data-testid=calendar]', must: '[data-testid=cal-heading]', line: '[data-testid=cal-day-line]', arrows: '.cal-step__arrow' });
      await cal.getByTestId(`cal-day-${dir}`).click();
      await expect(cal).toHaveAttribute('data-date', want);
      await page.waitForTimeout(800);
      const fr = await frames(page);
      expect(fr.length).toBeGreaterThan(10);
      expect(fr.filter((f) => !f.must), `${dir}: frames without the heading`).toEqual([]);
      expect(fr.filter((f) => f.off), `${dir}: frames with an arrow disabled`).toEqual([]);
      expect(fr.filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f.line.trim())), `${dir}: an ISO date line`).toEqual([]);
      const y0 = fr[0].y; expect(fr.filter((f) => f.ready === '0' && f.y !== y0), `${dir}: the page below moved while reading`).toEqual([]);
    }
  });
  test('the calendar page day / month / year: the same in every view', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-02T07:00:00Z'));
    await localPictures(page);
    await page.goto('/calendar/2026-11-02');
    const v = onShown(page, 'cal-day-view');
    await expect(v.getByTestId('cal-heading')).toBeVisible({ timeout: 30_000 });
    await page.evaluate(PROBE, { box: '[data-testid=cal-day-view]', must: '[data-testid=cal-heading]', line: '[data-testid=cal-page-day-line]', arrows: '.cal-step__arrow' });
    await v.getByTestId('cal-page-day-next').click();
    await expect(v).toHaveAttribute('data-date', '2026-11-03');
    await page.waitForTimeout(800);
    let fr = await frames(page);
    expect(fr.filter((f) => !f.must || f.off)).toEqual([]);
    await onShown(page, 'cal-view-month').click();
    const mv = onShown(page, 'cal-month-view');
    await expect(mv.getByTestId('cal-grid')).toBeVisible({ timeout: 20_000 });
    await page.evaluate(PROBE, { box: '[data-testid=cal-month-view]', must: '[data-testid=cal-grid]', line: '[data-testid=cal-page-month-line]', arrows: '.cal-step__arrow' });
    await mv.getByTestId('cal-page-month-next').click(); // December (in the fixture)
    await expect(mv).toHaveAttribute('data-ym', '2026-12', { timeout: 20_000 });
    await page.waitForTimeout(800);
    fr = await frames(page);
    expect(fr.filter((f) => !f.must || f.off), 'month frames').toEqual([]);
  });
  test('a slow day (2.5 s): the old content stays, the progress line from 300 ms, the new one at once after', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-02T07:00:00Z'));
    await localPictures(page);
    // from the start: the read-ahead of 03.11 is slow too, so the step meets a day not yet in memory
    await page.route(/calendar\.json\?day.*2026-11-03/, async (r) => { await new Promise((ok) => setTimeout(ok, 2500)); await r.continue(); });
    await page.goto('/home');
    const cal = onShown(page, 'calendar');
    await expect(cal.getByTestId('cal-heading')).toBeVisible({ timeout: 30_000 });
    const before = await cal.getByTestId('cal-heading').textContent();
    await cal.getByTestId('cal-day-next').click();
    await page.waitForTimeout(150);
    await expect(cal.getByTestId('cal-day-busy')).toHaveCount(0); // no indicator before 300 ms
    await expect(cal.getByTestId('cal-heading')).toHaveText(before!);
    await expect(cal.getByTestId('cal-day-busy')).toBeVisible({ timeout: 1000 });
    await expect(cal.getByTestId('cal-day-busy')).toHaveAttribute('role', 'progressbar');
    await expect(cal.getByTestId('cal-heading')).toHaveText(before!); // still the old day
    await page.screenshot({ path: `${OUT}calendar-slow__phone-light.png` });
    await expect(cal).toHaveAttribute('data-date', '2026-11-03', { timeout: 5000 });
    await expect(cal.getByTestId('cal-day-busy')).toHaveCount(0);
  });
  test('a chapter: › swaps in place (no page animation), every frame has verses; system Back = the previous chapter', async ({ page }) => {
    await localPictures(page);
    await page.goto('/bible/mt/5');
    const v = onShown(page, 'bible-chapter');
    await expect(v.locator('[data-v="3"]')).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(600); // the neighbours read ahead
    await page.evaluate(() => {
      const w = window as any; w.__frames = [];
      const f = () => { const pg = Array.from(document.querySelectorAll<HTMLElement>('ion-router-outlet .ion-page:not(.ion-page-hidden)')).filter((x) => x.querySelector('[data-testid=bible-chapter]'));
        const shown = pg.filter((x) => getComputedStyle(x).opacity !== '0' && x.getBoundingClientRect().left === 0);
        w.__frames.push({ pages: pg.length, verses: shown.map((x) => x.querySelectorAll('[data-v]').length), moved: pg.some((x) => { const tr = getComputedStyle(x).transform; return tr !== 'none' && tr !== 'matrix(1, 0, 0, 1, 0, 0)'; }) });
        if (w.__frames.length < 40) requestAnimationFrame(f); };
      requestAnimationFrame(f);
    });
    const t0 = Date.now();
    await v.getByTestId('rd-next').click();
    await expect(page).toHaveURL(/\/bible\/mt\/6$/);
    await expect(onShown(page, 'bible-chapter').locator('[data-v="1"]')).toBeVisible();
    const took = Date.now() - t0;
    await page.waitForTimeout(500);
    const fr = await page.evaluate(() => (window as any).__frames as { pages: number; verses: number[]; moved: boolean }[]);
    expect(fr.filter((f) => f.moved), 'an Ionic page transition').toEqual([]);
    expect(fr.filter((f) => !f.verses.some((n) => n > 0)), 'a frame without verses').toEqual([]);
    expect(took).toBeLessThan(1500);
    await page.goBack();
    await expect(page).toHaveURL(/\/bible\/mt\/5$/);
    await expect(onShown(page, 'bible-chapter').locator('[data-v="3"]')).toBeVisible();
  });
});

// the device walk (scripts/swap_walk.js, Android + iPhone) is the same walk as here: it must read clean in the browser first
test.describe('RUN 10 the reader line under a notch', () => {
  test.use({ viewport: { width: 393, height: 852 }, userAgent: ANDROID_UA });
  // RUN 10 App Store 02-scripture (iPhone 6.3" + 6.9"): the header hidden on scroll -> the fixed «‹ Мф. 5 › Aa» line at y 0, under the Dynamic
  // Island. With the header hidden the line keeps the safe area itself (the notch = --safe-area-inset-top, as the iOS bridge sets it)
  test('the header hidden: every button of the line below the top safe area', async ({ page }) => {
    await localPictures(page);
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.documentElement.style.setProperty('--safe-area-inset-top', '59px')));
    await page.goto('/bible/mt/5');
    const v = onShown(page, 'bible-chapter');
    await expect(v.locator('[data-v="7"]')).toBeVisible({ timeout: 30_000 });
    await page.evaluate(async () => { const c = Array.from(document.querySelectorAll('ion-content.rd-page')).pop() as HTMLIonContentElement; const sc = await c.getScrollElement();
      for (let i = 1; i <= 8; i++) { sc.scrollTop = i * 60; sc.dispatchEvent(new Event('scroll')); await new Promise((r) => setTimeout(r, 80)); } });
    await expect(page.locator('.pghdr--hidden').first()).toBeAttached({ timeout: 5_000 });
    const top = await v.getByTestId('rd-prev').evaluate((e) => e.getBoundingClientRect().top);
    expect(top, 'the line\'s buttons start below the notch').toBeGreaterThanOrEqual(59);
  });
});

test.describe('RUN 11 the store scripture frame under a notch', () => {
  test.use({ viewport: { width: 402, height: 874 }, userAgent: ANDROID_UA });
  // RUN 11 App Store iphone63 / iphone: «SCRIPTURE FAIL … out 62 line 115» - readerFrame placed verse 3 under the line while the header was
  // shown; the scroll hid the header, the content moved up by the header (with the notch) -> verse 3 under the line
  test('readerFrame (the frames\' own action) leaves verse 3 just below the reader line with a 59 px notch', async ({ page }) => {
    // @ts-expect-error - plain .mjs
    const { ACTIONS } = await import('../scripts/store_checks.mjs');
    await localPictures(page);
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.documentElement.style.setProperty('--safe-area-inset-top', '59px')));
    await page.goto('/bible/mt/5');
    const v = onShown(page, 'bible-chapter');
    await expect(v.locator('[data-v="3"]')).toBeVisible({ timeout: 30_000 });
    expect(await page.evaluate(async (x) => String(await (0, eval)(x)), ACTIONS.seedQuotes)).toBe('ok');
    await expect.poll(() => page.evaluate(async (x) => String(await (0, eval)(x)), ACTIONS.readerFrame), { timeout: 30_000 }).toBe('ok');
    await page.waitForTimeout(800);
    const gap = await page.evaluate(() => { const pg = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)')).filter((p) => p.querySelector('[data-testid=bible-chapter]')).pop()!;
      return Math.round(pg.querySelector('[data-v="3"]')!.getBoundingClientRect().top - pg.querySelector('[data-testid=rd-line]')!.getBoundingClientRect().bottom); });
    expect(gap, 'verse 3 below the line').toBeGreaterThanOrEqual(0);
    expect(gap, 'and right under it (the frame starts at verse 3)').toBeLessThanOrEqual(60);
  });
});

test.describe('A-250 device walk in the browser', () => {
  test.use({ viewport: profiles['phone-light'].viewport, deviceScaleFactor: 1, locale: 'uk-UA', userAgent: ANDROID_UA });
  test('swap_walk.js: the calendar block 1 › + 1 ‹, a chapter 3 › + Back', async ({ page }) => {
    const walk = readFileSync(new URL('../scripts/swap_walk.js', import.meta.url), 'utf8');
    await page.clock.setFixedTime(new Date('2026-11-02T07:00:00Z'));
    await localPictures(page);
    await page.goto('/home');
    await expect(onShown(page, 'calendar').getByTestId('cal-heading')).toBeVisible({ timeout: 30_000 });
    const w1 = await page.evaluate(`(${walk})('calendar', '[data-testid=cal-heading]', 'cal-day-next', 'cal-day-prev', 1, 'date')`);
    expect(w1).toMatch(/^steps=2 stuck=0 .*blank=0 off=0 iso=0 moved=0 /);
    await page.goto('/bible/mt/5');
    await expect(onShown(page, 'bible-chapter').locator('[data-v]').first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(600);
    const w2 = await page.evaluate(`(${walk})('bible-chapter', '[data-v]', 'rd-next', '', 3, 'path')`);
    expect(w2).toMatch(/^steps=3 stuck=0 .*blank=0 off=0 iso=0 moved=0 .*back=\/bible\/mt\/7 /);
  });
});

// A-248: ❝ at the quote's first word + a bold underline of EXACTLY its words (no ground on the verse / paragraph), in every ground / theme;
// the arrival lights exactly the words 3 s then fades 1 s; toasts with a button 5.5 s, with a screen reader until closed. RED on b0245a59.
const lum = (c: string) => { const [r, g, b] = (c.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number).map((x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const addVerse3 = async (p: Page) => {
  const v = onShown(p, 'bible-chapter');
  await expect(v.getByTestId('rv-3')).toBeVisible({ timeout: 30_000 });
  await v.getByTestId('rd-n-3').click(); await p.getByTestId('qpick-add').click();
  await expect(v.getByTestId('q-mark-3')).toBeVisible();
  return v;
};
test.describe('A-248 the quote in the text', () => {
  for (const [ground, app] of [['white', 'light'], ['sepia', 'light'], ['dark', 'dark']] as const) {
    test.describe(`${ground}`, () => {
      test.use({ viewport: profiles['phone-light'].viewport, deviceScaleFactor: 2, colorScheme: app, locale: 'uk-UA', userAgent: ANDROID_UA });
      test(`a chapter (${ground}): ❝ before the first word, the underline only under the verse's words, no ground; contrast >= 3`, async ({ page }) => {
        await localPictures(page);
        await page.goto('/bible/mt/5');
        let v = onShown(page, 'bible-chapter');
        await expect(v.getByTestId('rv-3')).toBeVisible({ timeout: 30_000 });
        if (ground !== (app === 'dark' ? 'dark' : 'white')) {
          await v.getByTestId('rd-settings').click(); await page.getByTestId(`rp-ground-${ground}`).click(); await page.getByTestId('reader-panel-top-done').click();
        }
        v = await addVerse3(page);
        await expect(v).toHaveAttribute('data-ground', ground);
        const r = await v.getByTestId('rv-3').evaluate((el) => {
          const u = Array.from(el.querySelectorAll<HTMLElement>('.q-u')); const mark = el.querySelector('.q-mark');
          const first = u[0]; const cs = first ? getComputedStyle(first) : null;
          const words = (el.querySelector('.rv__t, [lang]') ?? el).textContent ?? '';
          return { n: u.length, under: u.map((x) => x.textContent).join(''), markFirst: !!mark && !!first && (mark.compareDocumentPosition(first) & 4) > 0,
            line: cs?.textDecorationLine, thick: cs?.textDecorationThickness, color: cs?.textDecorationColor, verseBg: getComputedStyle(el).backgroundColor,
            bg: getComputedStyle(el.closest('ion-content')!).getPropertyValue('--rd-bg').trim(), outside: Array.from(document.querySelectorAll('.q-u')).filter((x) => !el.contains(x)).length, words };
        });
        expect(r.n).toBeGreaterThan(0);
        expect(r.markFirst, '❝ right before the first underlined word').toBe(true);
        expect(r.line).toContain('underline');
        expect(r.thick).toBe('3px');
        expect(r.verseBg, 'no ground on the verse').toBe('rgba(0, 0, 0, 0)');
        expect(r.outside, 'no underline outside the quote').toBe(0);
        expect(r.under.replace(/\s+/g, ' ').trim().length).toBeGreaterThan(30);
        const bgRgb = await page.evaluate((hex) => { const d = document.createElement('div'); d.style.color = hex; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; }, r.bg);
        expect(ratio(r.color!, bgRgb), `underline ${r.color} on ${bgRgb}`).toBeGreaterThanOrEqual(3);
        await page.screenshot({ path: `${OUT}quote-underline-${ground}__phone-${app}.png` });
        const ax = await new AxeBuilder({ page }).include(SHOWN_PAGE).withTags(['wcag2a', 'wcag2aa']).analyze();
        expect(ax.violations.map((x) => `${x.id}: ${x.nodes.length}`)).toEqual([]);
      });
    });
  }
  test.describe('publication', () => {
    test.use({ viewport: profiles['phone-light'].viewport, deviceScaleFactor: 1, locale: 'uk-UA', userAgent: ANDROID_UA });
    test('a publication: the selection quoted -> ❝ + the underline under exactly the selected words; the paragraph text unchanged', async ({ page }) => {
      await localPictures(page);
      await page.goto('/articles?id=2866');
      const a = onShown(page, 'article');
      await expect(a.locator('.q-para')).not.toHaveCount(0, { timeout: 30_000 });
      const before = await page.evaluate((s) => { const el = document.querySelector(`${s} .aview__body p`)!; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (t) => ((t.textContent ?? '').trim().length > 80 ? 1 : 3) });
        const t = w.nextNode()!; const r = document.createRange(); r.setStart(t, 10); r.setEnd(t, 70); const g = getSelection()!; g.removeAllRanges(); g.addRange(r);
        const c = (t.parentElement!.closest('.aview__body > *') as HTMLElement).cloneNode(true) as HTMLElement; c.querySelectorAll('.q-para').forEach((x) => x.remove());
        return { words: g.toString(), para: c.textContent ?? '' }; }, SHOWN_PAGE);
      await page.evaluate(() => window.dispatchEvent(new Event('inok-quote-selection')));
      await expect(a.locator('.q-mark')).not.toHaveCount(0);
      await page.evaluate(() => getSelection()?.removeAllRanges());
      const r = await a.locator('.q-u').first().evaluate((u) => {
        const host = u.closest('.aview__body > *') as HTMLElement; const all = Array.from(host.querySelectorAll('.q-u'));
        const c = host.cloneNode(true) as HTMLElement; c.querySelectorAll('.q-mark, .q-para').forEach((x) => x.remove());
        return { under: all.map((x) => x.textContent).join(''), hostBg: getComputedStyle(host).backgroundImage + '|' + getComputedStyle(host).backgroundColor, text: c.textContent ?? '',
          markBefore: (host.querySelector('.q-mark')!.compareDocumentPosition(all[0]) & 4) > 0, thick: getComputedStyle(u).textDecorationThickness };
      });
      expect(r.under.replace(/\s+/g, ' ').trim()).toBe(before.words.replace(/\s+/g, ' ').trim());
      expect(r.markBefore).toBe(true);
      expect(r.thick).toBe('3px');
      expect(r.hostBg, 'no ground on the paragraph').toBe('none|rgba(0, 0, 0, 0)');
      expect(r.text.replace(/\s+/g, ' ').trim(), 'the words a copy / a reader gets are unchanged').toBe(before.para.replace(/\s+/g, ' ').trim());
      await page.screenshot({ path: `${OUT}quote-underline-article__phone-light.png` });
    });
  });
  test.describe('arrival', () => {
    test.use({ viewport: profiles['phone-light'].viewport, deviceScaleFactor: 1, locale: 'uk-UA', userAgent: ANDROID_UA });
    for (const reduced of [false, true]) {
      test(`«Перейти до місця»: exactly the words lit at 0.5 s, gone by ${reduced ? '3.1' : '4.2'} s, the underline stays${reduced ? ' (reduced motion: no fade)' : ''}`, async ({ page }) => {
        if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
        await localPictures(page);
        await page.goto('/bible/mt/5');
        const v = onShown(page, 'bible-chapter');
        await expect(v.getByTestId('rv-3')).toBeVisible({ timeout: 30_000 });
        await v.getByTestId('rd-n-9').click(); await page.getByTestId('qpick-comment').click();
        const c = onShown(page, 'quote-card');
        await expect(c.getByTestId('quote-goto')).toBeVisible({ timeout: 15_000 });
        await c.getByTestId('quote-goto').click();
        const w = onShown(page, 'bible-chapter');
        await expect(w.locator('.q-u--lit').first()).toBeVisible({ timeout: 3000 });
        const t0 = Date.now();
        const lit = await w.locator('.q-u--lit').evaluateAll((xs) => xs.map((x) => x.closest('[data-v]')?.getAttribute('data-v')));
        expect(new Set(lit)).toEqual(new Set(['9']));
        const mark = await w.getByTestId('q-mark-9').boundingBox(); const vh = page.viewportSize()!.height;
        expect(mark!.y, 'the first word at ~1/3 of the screen').toBeGreaterThan(vh * 0.15); expect(mark!.y).toBeLessThan(vh * 0.55);
        const bg = await w.locator('.q-u--lit').first().evaluate((x) => getComputedStyle(x).backgroundColor);
        expect(bg).not.toBe('rgba(0, 0, 0, 0)');
        await page.waitForTimeout((reduced ? 3100 : 4200) - (Date.now() - t0) + 300);
        await expect(w.locator('.q-u--lit')).toHaveCount(0);
        const after = await w.locator('[data-v="9"] .q-u').first().evaluate((x) => ({ bg: getComputedStyle(x).backgroundColor, line: getComputedStyle(x).textDecorationLine, tr: getComputedStyle(x).transitionDuration }));
        expect(after.bg).toBe('rgba(0, 0, 0, 0)');
        expect(after.line).toContain('underline');
        if (reduced) expect(after.tr).toMatch(/^0s/);
      });
    }
  });
  test.describe('arrival kept', () => {
    test.use({ viewport: profiles['phone-light'].viewport, deviceScaleFactor: 1, locale: 'uk-UA', userAgent: ANDROID_UA });
    // mirror screens 49259353517: on a loaded machine verse 9 stayed under the screen (y 862 of 780) after «Перейти до місця» - a slow phone
    test('a slow phone (CPU x6): when the light shows, the first word is already at ~1/3', async ({ page }) => {
      await localPictures(page);
      await page.goto('/bible/mt/5');
      const v = onShown(page, 'bible-chapter');
      await expect(v.getByTestId('rv-3')).toBeVisible({ timeout: 30_000 });
      await v.getByTestId('rd-n-9').click(); await page.getByTestId('qpick-comment').click();
      const c = onShown(page, 'quote-card');
      await expect(c.getByTestId('quote-goto')).toBeVisible({ timeout: 15_000 });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
      await c.getByTestId('quote-goto').click();
      const w = onShown(page, 'bible-chapter');
      await expect(w.locator('.q-u--lit').first()).toBeVisible({ timeout: 10_000 });
      // the light starts WITH the jump: the moment it shows, the word is already in place (screens 49280404848: lit, then the scroll)
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      const mark = await w.getByTestId('q-mark-9').boundingBox(); const vh = page.viewportSize()!.height;
      expect(mark!.y).toBeGreaterThan(vh * 0.15); expect(mark!.y).toBeLessThan(vh * 0.55);
    });
  });
  test.describe('toasts', () => {
    test.use({ viewport: profiles['phone-light'].viewport, deviceScaleFactor: 1, locale: 'uk-UA', userAgent: ANDROID_UA });
    test('a toast with a button stays 5.5 s', async ({ page }) => {
      await localPictures(page);
      await page.goto('/bible/mt/5');
      const v = onShown(page, 'bible-chapter');
      await expect(v.getByTestId('rv-3')).toBeVisible({ timeout: 30_000 });
      await v.getByTestId('rd-n-3').click(); await page.getByTestId('qpick-add').click();
      const toast = page.getByTestId('quote-toast');
      await expect(toast).toBeVisible();
      await page.waitForTimeout(4800);
      await expect(toast, 'still shown at ~5 s (it was 2.5 s)').toBeVisible();
      await expect(toast).toBeHidden({ timeout: 2500 });
    });
    test('a screen reader on: the toast with a button stays until its ✕', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('inok.reader', '{"on":true,"ms":5500}'));
      await localPictures(page);
      await page.goto('/bible/mt/5');
      const v = onShown(page, 'bible-chapter');
      await expect(v.getByTestId('rv-3')).toBeVisible({ timeout: 30_000 });
      await v.getByTestId('rd-n-3').click(); await page.getByTestId('qpick-add').click();
      const toast = page.getByTestId('quote-toast');
      await page.waitForTimeout(8000);
      await expect(toast).toBeVisible();
      const close = toast.locator('[data-testid=quote-toast-close]');
      await expect(close).toHaveAttribute('aria-label', /.+/);
      await close.click();
      await expect(toast).toBeHidden();
    });
  });
});

test.describe('A-248 device check in the browser', () => {
  test.use({ viewport: profiles['phone-light'].viewport, deviceScaleFactor: 1, locale: 'uk-UA', userAgent: ANDROID_UA });
  test('quote_check.js reads clean here first (the reader answer is the device\'s)', async ({ page }) => {
    await localPictures(page);
    await page.goto('/bible/mt/5');
    await expect(onShown(page, 'bible-chapter').locator('[data-v="3"]')).toBeVisible({ timeout: 30_000 });
    await page.evaluate(() => { (window as unknown as { Capacitor: unknown }).Capacitor = { Plugins: { InokQuote: { reader: async () => ({ on: false, ms: 5500 }) } } }; });
    const r = await page.evaluate(readFileSync(new URL('../scripts/quote_check.js', import.meta.url), 'utf8'));
    expect(r).toBe('n=1 line=underline thick=3px mark=first bg=rgba(0,0,0,0) toast5s=shown reader=off/5500');
  });
});

// A-246: a selection inside a reading text -> OUR bar (role toolbar, five buttons in order, icon + word, 48 dp), below the selection and not
// over it; the verse bar = the same five buttons (one list); outside a reading text nothing of ours. RED on b0245a59 (no bar).
const selectIn = async (p: Page, sel: string, from = 10, to = 60) => p.evaluate(([s, a, b]) => {
  const el = document.querySelector(s as string); if (!el) return 0;
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (t) => ((t.textContent ?? '').trim().length > (b as number) ? 1 : 3) });
  const t = w.nextNode(); if (!t) return 0;
  (t.parentElement as HTMLElement).scrollIntoView({ block: 'center' });
  const r = document.createRange(); r.setStart(t, a as number); r.setEnd(t, b as number); const g = getSelection()!; g.removeAllRanges(); g.addRange(r);
  return g.toString().length; }, [sel, from, to] as const);
const FIVE = ['selbar-copy', 'selbar-add', 'selbar-comment', 'selbar-share', 'selbar-more'];
test.describe('A-246 the selection bar', () => {
  for (const [prof, scheme] of [['phone-light', 'light'], ['phone-dark', 'dark'], ['tablet', 'light']] as const) {
    test.describe(prof, () => {
      test.use({ viewport: profiles[prof].viewport, deviceScaleFactor: 1, colorScheme: scheme, locale: 'uk-UA', userAgent: ANDROID_UA });
      test(`a chapter and a publication: the bar with five buttons, below the words, axe 0 (${prof})`, async ({ page }) => {
        await localPictures(page);
        for (const [path, root, sel] of [['/bible/mt/5', 'bible-chapter', '[data-v="5"]'], ['/articles?id=2866', 'article', '.aview__body p']] as const) {
          await page.goto(path);
          await expect(onShown(page, root)).toBeVisible({ timeout: 30_000 });
          await page.waitForTimeout(500);
          expect(await selectIn(page, `${SHOWN_PAGE} ${sel}`, 2, 30)).toBeGreaterThan(20);
          const bar = page.getByTestId('selbar');
          await expect(bar).toBeVisible();
          await expect(bar).toHaveAttribute('role', 'toolbar');
          await expect(bar.locator('button')).toHaveCount(5);
          expect(await bar.locator('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('data-testid')))).toEqual(FIVE);
          for (const b of await bar.locator('button').all()) { const bb = (await b.boundingBox())!; expect(bb.height).toBeGreaterThanOrEqual(48); expect(bb.width).toBeGreaterThanOrEqual(44); }
          await expect(bar.locator('.selbar__word').first()).not.toBeEmpty();
          const over = await page.evaluate(() => { const r = getSelection()!.getRangeAt(0).getBoundingClientRect(); const b = document.querySelector('[data-testid=selbar]')!.getBoundingClientRect();
            return { overlap: !(b.bottom <= r.top || b.top >= r.bottom), inside: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight }; });
          expect(over).toEqual({ overlap: false, inside: true });
          await page.screenshot({ path: `${OUT}selbar-${root}__${prof}.png` });
          const ax = await new AxeBuilder({ page }).include('[data-testid=selbar]').withTags(['wcag2a', 'wcag2aa']).analyze();
          expect(ax.violations.map((x) => `${x.id}: ${x.nodes.length}`)).toEqual([]);
          await page.evaluate(() => getSelection()?.removeAllRanges());
          await expect(bar).toHaveCount(0);
        }
      });
    });
  }
  // A-170 x A-246: on a phone Ionic puts `user-select: none` on ion-app (html.plt-mobile); WebKit (iOS) then refuses ANY selection - a person's
  // and the page's own - so a reading text must say `text` itself. RED on 0367a52 (the chapter: none/none - iOS walk 49296568884 «no bar»).
  test.describe('selectable on a phone', () => {
    test.use({ viewport: profiles['phone-light'].viewport, deviceScaleFactor: 1, locale: 'uk-UA', userAgent: ANDROID_UA, isMobile: true, hasTouch: true });
    test('a chapter and a publication: user-select text (+ -webkit-) under plt-mobile', async ({ page }) => {
      await localPictures(page);
      for (const [path, sel] of [['/bible/mt/5', '[data-v="5"]'], ['/articles?id=2866', '.aview__body p']] as const) {
        await page.goto(path);
        await expect(page.locator(`${SHOWN_PAGE} ${sel}`).first()).toBeVisible({ timeout: 30_000 });
        const us = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return 'none found'; const c = getComputedStyle(e);
          return `${document.documentElement.classList.contains('plt-mobile')} ${c.userSelect}/${c.webkitUserSelect}`; }, `${SHOWN_PAGE} ${sel}`);
        expect(us, path).toBe('true text/text');
      }
    });
  });
  test.describe('the selection facts (cloud_50 R1: ONE probe with the iOS walk)', () => {
    test.use({ viewport: profiles['phone-light'].viewport, deviceScaleFactor: 1, locale: 'uk-UA', userAgent: ANDROID_UA, isMobile: true, hasTouch: true });
    test('after the chapter walk + the quote check: a planted range -> OUR bar of 5, the app saw the change and owned it; the facts say why when not', async ({ page }) => {
      await localPictures(page);
      await page.goto('/bible/mt/5');
      await expect(page.locator(`${SHOWN_PAGE} [data-testid="bible-chapter"] [data-v="5"]`)).toBeVisible({ timeout: 30_000 });
      const src = readFileSync(new URL('../scripts/sel_facts.js', import.meta.url), 'utf8');
      // the device walk's own order (ios run 8): the T7 chapter walk leaves hidden chapter pages in the tab, then «go /bible/mt/5»
      await page.evaluate(`(${readFileSync(new URL('../scripts/swap_walk.js', import.meta.url), 'utf8')})('bible-chapter', '[data-v]', 'rd-next', '', 3, 'path')`);
      await page.evaluate(() => { const st = { ...history.state }; history.pushState(st, '', '/bible/mt/5'); dispatchEvent(new PopStateEvent('popstate', { state: st })); });
      await expect(page.locator(`${SHOWN_PAGE} [data-testid="bible-chapter"] [data-v="5"]`).first()).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(1500);
      await page.evaluate(readFileSync(new URL('../scripts/quote_check.js', import.meta.url), 'utf8'));
      const f = await page.evaluate(src.replace('__MODE__', 'plant')) as string;
      expect(f).toMatch(/^bar=5 coll=false len=26 in=true chg=[1-9]\d* app=[1-9]\d*\/scripture tnode=true us=\S+ menu=/);
      const xy = await page.evaluate(src.replace('__MODE__', 'arm')) as string;
      expect(xy).toMatch(/^\d+,\d+$/);
      const [x, y] = xy.split(',').map(Number);
      expect(await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest('[data-v]')?.getAttribute('data-v'), [x, y])).toBe('5');
    });
  });
  test.describe('actions', () => {
    test.use({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, locale: 'uk-UA', userAgent: ANDROID_UA });
    test('В цитати saves (toast + ❝); Копіювати = the words; Ще: select all + search publications; no Перекласти without a translator', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await localPictures(page);
      await page.goto('/articles?id=2866');
      await expect(onShown(page, 'article').locator('.q-para')).not.toHaveCount(0, { timeout: 30_000 });
      await selectIn(page, `${SHOWN_PAGE} .aview__body p`);
      const words = await page.evaluate(() => getSelection()!.toString().replace(/\s+/g, ' ').trim());
      await page.getByTestId('selbar-copy').click();
      await expect(page.getByTestId('selbar')).toHaveCount(0);
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(words);
      await selectIn(page, `${SHOWN_PAGE} .aview__body p`);
      await page.getByTestId('selbar-add').click();
      await expect(page.getByTestId('quote-toast')).toBeVisible();
      await expect(onShown(page, 'article').locator('.q-mark')).not.toHaveCount(0);
      await selectIn(page, `${SHOWN_PAGE} .aview__body p`, 80, 140);
      await page.getByTestId('selbar-more').click();
      const sheet = page.getByTestId('selbar-more-sheet');
      await expect(sheet.getByTestId('selbar-select-all')).toBeVisible();
      await expect(sheet.getByTestId('selbar-search')).toBeVisible();
      await expect(sheet.getByTestId('selbar-translate')).toHaveCount(0);
      await sheet.getByTestId('selbar-search').click();
      await expect(page).toHaveURL(/\/articles$/);
    });
    test('the verse bar = the same five buttons; outside a reading text (a search field) nothing of ours; a translator present -> Перекласти', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('inok.translators', '1'));
      await localPictures(page);
      await page.goto('/bible/mt/5');
      const v = onShown(page, 'bible-chapter');
      await expect(v.getByTestId('rv-3')).toBeVisible({ timeout: 30_000 });
      await v.getByTestId('rd-n-3').click();
      const bar = page.getByTestId('qpick');
      expect(await bar.locator('.selbar__btn').evaluateAll((bs) => bs.map((b) => b.getAttribute('data-testid')))).toEqual(FIVE.map((x) => x.replace('selbar', 'qpick')));
      await page.screenshot({ path: `${OUT}qpick-icons__phone-light.png` });
      await bar.getByTestId('qpick-more').click();
      const sheet = page.getByTestId('qpick-more-sheet');
      await expect(sheet.getByTestId('qpick-translate')).toBeVisible();
      await expect(sheet.getByTestId('qpick-select-all')).toHaveCount(0);
      await page.keyboard.press('Escape');
      await page.goto('/monasteries');
      const input = onShown(page, 'search').locator('input').first();
      await input.fill('Лавра Києво-Печерська');
      await input.evaluate((i: HTMLInputElement) => i.setSelectionRange(0, 5));
      await page.waitForTimeout(300);
      await expect(page.getByTestId('selbar')).toHaveCount(0);
    });
  });
});

// A-249 (2)-(5): ⚙ at the LEFT of the bar (⚙ ⏮ ▶❚❚ ⏭ 1× ✕), fits 320 px with 44 px targets; the sheet lists ONLY the text's language voices,
// «Як у телефоні» first; «Прослухати» speaks the sample with that voice; the choice is kept per language across a restart; the reading uses
// it; a voice gone from the phone -> the default, the pick cleared. RED on b0245a59 (no ⚙).
test.describe('A-249 the voice picker', () => {
  test.use({ viewport: { width: 320, height: 640 }, deviceScaleFactor: 1, locale: 'uk-UA', userAgent: ANDROID_UA });
  test('⚙ first, the sheet of uk voices only, Прослухати, the choice kept after a restart and used by the reading', async ({ page }) => {
    await fakeSpeech(page, true);
    await localPictures(page);
    await page.goto('/articles?id=2869');
    await onShown(page, 'ra-listen').click({ timeout: 30_000 });
    const bar = page.getByTestId('ra-bar');
    expect(await bar.locator('.ra-bar__ctl > button').evaluateAll((bs) => bs.map((b) => b.getAttribute('data-testid')))).toEqual(['ra-voice', 'ra-prev', 'ra-toggle', 'ra-next', 'ra-speed', 'ra-stop']);
    for (const b of await bar.locator('.ra-bar__ctl > button').all()) { const bb = (await b.boundingBox())!; expect(bb.height).toBeGreaterThanOrEqual(44); expect(bb.x + bb.width).toBeLessThanOrEqual(320); }
    const [a11y] = await words(page, ['read.settings_a11y']);
    await expect(page.getByTestId('ra-voice')).toHaveAttribute('aria-label', a11y);
    await page.getByTestId('ra-voice').click();
    const sheet = page.getByTestId('voice-sheet');
    const [forUk, def] = await words(page, ['read.voice_for_uk', 'read.voice_default']);
    await expect(sheet.getByTestId('voice-for')).toHaveText(forUk);
    const rows = sheet.locator('.vs-row');
    await expect(rows).toHaveCount(3); // default + Ukrainian A + Ukrainian B (never ru / en)
    await expect(rows.first()).toContainText(def);
    await expect(sheet.getByTestId('voice-0')).toBeChecked();
    await expect(sheet).not.toContainText('Russian');
    await expect(sheet.getByTestId('voice-try-2')).toHaveAttribute('aria-label', /Ukrainian B$/);
    await page.screenshot({ path: `${OUT}voice-sheet__phone-light.png` });
    const ax = await new AxeBuilder({ page }).include('[data-testid=voice-sheet]').withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(ax.violations.map((x) => `${x.id}: ${x.nodes.length}`)).toEqual([]);
    await sheet.getByTestId('voice-try-2').click();
    const [sample] = await words(page, ['read.voice_sample']);
    await expect.poll(() => page.evaluate(() => { const w = window as unknown as { __said: string[]; __sv: string[] }; return `${w.__said.at(-1)}|${w.__sv.at(-1)}`; })).toBe(`${sample}|uk-b`);
    await sheet.getByTestId('voice-2').check();
    await page.keyboard.press('Escape');
    await page.reload();
    await onShown(page, 'ra-listen').click({ timeout: 30_000 });
    await expect.poll(() => page.evaluate(() => (window as unknown as { __sv: string[] }).__sv.at(-1))).toBe('uk-b');
    await page.getByTestId('ra-voice').click();
    await expect(page.getByTestId('voice-sheet').getByTestId('voice-2')).toBeChecked();
    expect(await page.evaluate(() => localStorage.getItem('CapacitorStorage.readVoice.ru'))).toBeNull(); // uk's choice never ru's
  });
  test('a voice gone from the phone -> the default voice, the pick cleared, no message', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('CapacitorStorage.readVoice.uk', '{"id":"uk-gone"}'));
    await fakeSpeech(page, true);
    await localPictures(page);
    await page.goto('/articles?id=2869');
    await onShown(page, 'ra-listen').click({ timeout: 30_000 });
    await expect.poll(() => page.evaluate(() => (window as unknown as { __sv: string[] }).__sv.at(-1))).toBe('uk-a');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('CapacitorStorage.readVoice.uk'))).toBeNull();
    await expect(page.locator('ion-alert')).toHaveCount(0);
  });
});

// A-247: the Scripture search - the field on «Святе Письмо», results with marks, chips, did-you-mean, nothing; a hit lands on the verse lit.
// RED on 1.0.22 (no search anywhere: app, site).
test.describe('A-247 the Scripture search', () => {
  for (const [prof, scheme] of [['phone-light', 'light'], ['phone-dark', 'dark'], ['tablet', 'light']] as const) {
    test.describe(prof, () => {
      test.use({ viewport: profiles[prof].viewport, deviceScaleFactor: 1, colorScheme: scheme, locale: 'uk-UA', userAgent: ANDROID_UA });
      test(`the field, exact hits with marks, «Схожі слова», did-you-mean, nothing; axe 0 (${prof})`, async ({ page }) => {
        await appTheme(page, scheme);
        await page.goto('/bible');
        const field = onShown(page, 'bs-field').locator('input');
        await expect(field).toHaveAttribute('aria-label', I18N.uk['bsearch.field'], { timeout: 30_000 });
        await page.screenshot({ path: `${OUT}bsearch-home__${prof}.png` });
        await field.fill('блаженні вбогі');
        const res = onShown(page, 'bs-results');
        await expect(res.getByTestId('bs-did')).toHaveText(I18N.uk['bsearch.did_you_mean'].replace('{word}', 'блаженні убогі'), { timeout: 15_000 });
        await expect(res.getByTestId('bs-similar')).toBeVisible();
        const hits = res.locator('[data-testid=bs-tier2] .bs__hit');
        expect(await hits.evaluateAll((h) => h.slice(0, 2).map((x) => x.getAttribute('data-testid')))).toEqual(['bs-hit-Mt-5-3', 'bs-hit-Lk-6-20']);
        expect(await hits.first().locator('mark').allTextContents()).toEqual(expect.arrayContaining(['Блаженні']));
        await expect(hits.first()).toHaveAccessibleName(/^Мф\. 5:3/); // cloud_51 T8: the name = the row's own words (axe label-content-name-mismatch)
        await page.screenshot({ path: `${OUT}bsearch-similar__${prof}.png` });
        let ax = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
        expect(ax.violations.map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(" ") + " " + n.html.slice(0, 80) + " " + n.failureSummary).join(", ")}`)).toEqual([]);
        await res.getByTestId('bs-did').click();
        await expect(field).toHaveValue('блаженні убогі');
        await expect(res.locator('[data-testid=bs-tier1] .bs__hit').first()).toHaveAttribute('data-testid', 'bs-hit-Mt-5-3');
        await expect(res.getByTestId('bs-count')).toHaveText(/Знайдено \d+ ві/);
        await expect(page.getByRole('status').filter({ hasText: /Знайдено/ })).toHaveCount(1);
        await page.screenshot({ path: `${OUT}bsearch-results__${prof}.png` });
        await field.fill('«Царство Небесне»');
        await expect(res.locator('[data-testid=bs-tier1] .bs__hit').first()).toHaveAttribute('data-testid', 'bs-hit-Mt-3-2', { timeout: 15_000 });
        await page.getByTestId('bs-scope-apostle').click();
        await expect(page.getByTestId('bs-scope-apostle')).toHaveAttribute('aria-pressed', 'true');
        await field.fill('щщщщщщ');
        await expect(res.getByTestId('bs-count')).toHaveText(I18N.uk['bsearch.none'], { timeout: 15_000 });
        await page.screenshot({ path: `${OUT}bsearch-none__${prof}.png` });
        ax = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
        expect(ax.violations.map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
      });
    });
  }
  test.describe('200 %', () => {
    test.use({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, locale: 'uk-UA', userAgent: ANDROID_UA });
    test('the field and the hits at 200 % text: no sideways scroll, the chips one sideways row', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('CapacitorStorage.settings', JSON.stringify({ fontScale: 2 })));
      await page.goto('/bible');
      await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
      const field = onShown(page, 'bs-field').locator('input');
      await field.fill('миротворці', { timeout: 30_000 });
      await expect(onShown(page, 'bs-results').locator('.bs__hit').first()).toHaveAttribute('data-testid', 'bs-hit-Mt-5-9', { timeout: 15_000 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      await page.screenshot({ path: `${OUT}bsearch-results__font200.png` });
    });
  });
  test.describe('texts and landing', () => {
    test.use({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, locale: 'uk-UA', userAgent: ANDROID_UA });
    test('the text chip (cs without titla, grc without accents), a hit opens the chapter at the verse lit + the pill; Back = the results', async ({ page }) => {
      await page.goto('/bible');
      const field = onShown(page, 'bs-field').locator('input');
      await field.fill('блжени нищии', { timeout: 30_000 });
      await page.getByTestId('bs-text-cs').click();
      const res = onShown(page, 'bs-results');
      await expect(res.locator('.bs__hit').first()).toHaveAttribute('data-testid', 'bs-hit-Mt-5-3', { timeout: 20_000 });
      await page.getByTestId('bs-text-grc').click();
      await field.fill('μακαριοι πτωχοι');
      await expect(res.locator('.bs__hit').first()).toHaveAttribute('data-testid', 'bs-hit-Mt-5-3', { timeout: 20_000 });
      await page.getByTestId('bs-text-uk').click();
      await field.fill('миротворці');
      await res.getByTestId('bs-hit-Mt-5-9').click();
      const v = onShown(page, 'bible-chapter').locator('[data-v="9"]').first();
      await expect(v).toHaveClass(/rv--lit/, { timeout: 15_000 });
      await expect(v).toBeInViewport();
      await expect(page.getByTestId('bs-pill')).toHaveText('Мф. 5:9');
      await page.waitForTimeout(3_300);
      await expect(v).not.toHaveClass(/rv--lit/);
      await page.goBack();
      await expect(onShown(page, 'bs-field').locator('input')).toHaveValue('миротворці');
    });
    test('«Шукати в Писанні» from a chapter selection opens the search with the words', async ({ page }) => {
      await page.goto('/bible/mt/5');
      await expect(onShown(page, 'bible-chapter')).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(500);
      await selectIn(page, `${SHOWN_PAGE} [data-v="9"]`, 2, 30);
      await page.getByTestId('selbar-more').click();
      await page.getByTestId('selbar-search').click();
      await expect(onShown(page, 'bs-field').locator('input')).not.toHaveValue('', { timeout: 15_000 });
      await expect(onShown(page, 'bs-results').getByTestId('bs-count')).not.toBeEmpty({ timeout: 20_000 });
    });
  });
});
for (const locale of ['uk-UA', 'en-US']) {
  // en-US: the emulator runs in English - the text chip followed the app language and the Ukrainian queries found nothing (49259357167)
  test.describe(`A-247 device check in the browser (${locale})`, () => {
    test.use({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, locale, userAgent: ANDROID_UA });
    test('bsearch_check.js answers «ok» here first (the device walks run the same file)', async ({ page }) => {
      await page.goto('/bible');
      await expect(onShown(page, 'bs-field').locator('input')).toBeVisible({ timeout: 30_000 });
      const r = await page.evaluate(readFileSync(new URL('../scripts/bsearch_check.js', import.meta.url), 'utf8')) as string;
      console.log(`bsearch_check: ${r}`);
      expect(r).toMatch(/^ok first=\d+ next=\d+ jank=\d+ hits=\d+\/\d+ worker=yes$/);
    });
  });
}

// A-254: the mini-map holds NO GL context after its first frame (the picture of that frame stands in its box); coming back = the picture, no
// new context; a context lost before the frame = the stub, never a loop; the main map never leaves more than its one context. RED on
// b44af92 (the mini-map kept its live context: live 1, no picture).
const glWatch = (p: Page, loseMini = false) => p.addInitScript((lose) => {
  const all: { g: WebGLRenderingContext; c: HTMLCanvasElement }[] = [];
  const orig = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, t: string, o?: unknown) => unknown;
  (HTMLCanvasElement.prototype as unknown as { getContext: unknown }).getContext = function (this: HTMLCanvasElement, t: string, o?: unknown) {
    const g = orig.call(this, t, o) as WebGLRenderingContext | null;
    if (g && /webgl/.test(t) && !all.some((x) => x.g === g)) {
      all.push({ g, c: this });
      // the planted iPhone loss: a mini-map's context lost at its FIRST draw call (before its frame) - never a timer (screens RUN 9: a
      // 300 ms timer raced the CI runner's first frame)
      if (lose && this.closest('[data-testid=minimap-canvas]')) {
        const gx = g as unknown as Record<string, (...a: unknown[]) => unknown>;
        for (const k of ['drawElements', 'drawArrays']) {
          const f = gx[k].bind(g); let once = false;
          gx[k] = (...a: unknown[]) => { if (!once) { once = true; g.getExtension('WEBGL_lose_context')?.loseContext(); } return f(...a); };
        }
      }
    }
    return g;
  };
  const maps = () => all.filter((x) => x.c.classList.contains('maplibregl-canvas'));
  (window as unknown as { __gl: () => unknown }).__gl = () => ({ live: all.filter((x) => !x.g.isContextLost()).length, maps: maps().length,
    mapsLive: maps().filter((x) => !x.g.isContextLost()).length });
}, loseMini);
type Gl = { live: number; maps: number; mapsLive: number };
const gl = (p: Page) => p.evaluate(() => (window as unknown as { __gl: () => Gl }).__gl());
test.describe('A-254 the mini-map without a GL context', () => {
  test.use({ viewport: profiles['phone-light'].viewport, deviceScaleFactor: 1, locale: 'uk-UA', userAgent: ANDROID_UA });
  test('«Про Комісію»: the first frame -> a picture, 0 live contexts; away and back = the picture, no new context', async ({ page }) => {
    await glWatch(page);
    await page.goto('/more/commission?at=contacts');
    const mini = page.locator(`${SHOWN_PAGE} [data-testid=contacts-minimap] [data-testid=minimap-canvas]`);
    await expect(mini).toHaveAttribute('data-drawn', '1', { timeout: 30_000 });
    await expect(mini.getByTestId('minimap-frame')).toBeVisible({ timeout: 10_000 });
    expect(await mini.getByTestId('minimap-frame').getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    await expect.poll(() => gl(page)).toEqual({ live: 0, maps: 1, mapsLive: 0 });
    // the picture fills the box (no visible change: the same box, the label over it)
    const [bw, bh, iw, ih] = await mini.evaluate((b) => { const i = b.querySelector('img')!.getBoundingClientRect(); const r = b.getBoundingClientRect(); return [r.width, r.height, i.width, i.height]; });
    expect([iw, ih]).toEqual([bw, bh]);
    const ax = await new AxeBuilder({ page }).include('[data-testid=contacts-minimap]').withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(ax.violations.map((x) => `${x.id}: ${x.nodes.length}`)).toEqual([]);
    await page.screenshot({ path: `${OUT}minimap-frame__phone-light.png` });
    // away (another tab) and back by the app's own navigation: the kept picture at once, no new map, no context
    await page.evaluate(() => { history.pushState(null, '', '/more'); dispatchEvent(new PopStateEvent('popstate')); });
    await expect(page.locator(`${SHOWN_PAGE} [data-testid=more-list]`)).toBeVisible({ timeout: 10_000 });
    await page.evaluate(() => { history.pushState(null, '', '/more/commission?at=contacts'); dispatchEvent(new PopStateEvent('popstate')); });
    await expect(page.locator(`${SHOWN_PAGE} [data-testid=contacts-minimap] [data-testid=minimap-frame]`)).toBeVisible({ timeout: 10_000 });
    expect(await gl(page)).toEqual({ live: 0, maps: 1, mapsLive: 0 });
  });
  test('an eparchy: the same - a picture, 0 live contexts', async ({ page }) => {
    await glWatch(page);
    await page.goto('/more/eparchies/1');
    const mini = page.locator(`${SHOWN_PAGE} [data-testid=eparchy-map] [data-testid=minimap-canvas]`);
    await mini.scrollIntoViewIfNeeded();
    await expect(mini.getByTestId('minimap-frame')).toBeVisible({ timeout: 30_000 });
    await expect(mini).toHaveAttribute('data-markers', '8');
    await expect.poll(() => gl(page)).toEqual({ live: 0, maps: 1, mapsLive: 0 });
  });
  test('a context lost before the frame (the iPhone\'s loop): the stub, the map gone, no second try', async ({ page }) => {
    await glWatch(page, true);
    await page.goto('/more/commission?at=contacts');
    await expect(page.locator(`${SHOWN_PAGE} [data-testid=contacts-minimap] [data-testid=minimap-stub]`)).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(4000);
    expect(await gl(page)).toEqual({ live: 0, maps: 1, mapsLive: 0 });
    await expect(page.locator(`${SHOWN_PAGE} [data-testid=contacts-minimap] [data-testid=minimap-canvas]`)).toHaveCount(0);
  });
  test('the main map: an eparchy -> its map -> back, x5 - never more than the main map\'s one context; the mini-maps hold none', async ({ page }) => {
    await glWatch(page);
    await page.goto('/more/eparchies/1');
    for (let i = 0; i < 5; i++) {
      const m = page.locator(`${SHOWN_PAGE} [data-testid=eparchy-map]`);
      await m.scrollIntoViewIfNeeded();
      await expect(m.getByTestId('minimap-frame')).toBeVisible({ timeout: 30_000 });
      await m.click();
      await expect(page).toHaveURL(/\/map\?eparchy=1$/);
      await expect(page.locator('[data-testid=map-canvas], .maplibregl-canvas').first()).toBeVisible({ timeout: 30_000 });
      await page.goBack();
      await expect(page).toHaveURL(/\/more\/eparchies\/1$/);
      const g = await gl(page);
      expect(g.mapsLive, `round ${i + 1}: ${JSON.stringify(g)}`).toBeLessThanOrEqual(1);
    }
  });
});
