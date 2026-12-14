import { test, expect, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { ANDROID_UA, localPictures } from './shared';
import AxeBuilder from '@axe-core/playwright';
import { A11Y_TAGS, axeScreen } from './a11y';

/**
 * A-245 (cloud_50, variant A) rewrote the paths below: a background failure = a NOTE (the screen keeps working); a render error in one
 * screen = the error INSIDE that screen (tabs + «На головну»); a failure outside every route = the stop screen whose «Спробувати ще раз»
 * opens Home; the kept error = a closable CARD on Home; the same error twice at start = safe start on Home. Each view shows the facts block.
 * A-48 (a): the app NEVER dies white. The field case (Sony G3412, Chrome 98): Home renders, 2-3 s later - when the background work
 * (the feed, live status, push) re-renders it - the page goes white and «Back» closes the app. Planted here the same way:
 * 1. a RENDER error that comes only when the fresh feed arrives after the first screen (an engine that throws on a date format -
 *    exactly the old-engine class): THE error screen with the code R-… and the error's first line, not a white page; review shots × 3;
 * 2. an unhandled promise rejection while the app runs -> the screen with P-…;
 * 3. the crash is kept: the next launch shows it again; «Спробувати ще раз» clears it and the app goes on;
 * 4. a window `error` without an Error object (ResizeObserver loop notice) is NOT a crash.
 */
const profiles = JSON.parse(readFileSync(new URL('./profiles.json', import.meta.url), 'utf8')) as Record<string, { viewport: { width: number; height: number }; deviceScaleFactor: number; colorScheme: 'light' | 'dark'; locale: string }>;
const OUT = new URL('./out/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const REVIEW = ['phone-light', 'phone-dark', 'tablet'];

/** An engine whose long-month date format throws - the feed rows of Home use it, the first screen does not. */
const BREAK_LONG_DATES = () => {
  const Orig = Intl.DateTimeFormat;
  const Fake = function (this: unknown, locale?: string | string[], opts?: Intl.DateTimeFormatOptions) {
    const f = new Orig(locale, opts);
    // cloud_43 (A-147): Home's article rows print the SHORT date (month 2-digit, formatToParts) - the probe breaks both forms
    const boom = () => { throw new RangeError('probe: long month format'); };
    if (opts && (opts.month === 'long' || opts.month === '2-digit')) return { format: boom, formatToParts: boom, resolvedOptions: () => f.resolvedOptions() } as unknown as Intl.DateTimeFormat;
    return f;
  } as unknown as typeof Intl.DateTimeFormat;
  Object.assign(Fake, { supportedLocalesOf: Orig.supportedLocalesOf });
  (Intl as { DateTimeFormat: typeof Intl.DateTimeFormat }).DateTimeFormat = Fake;
};

const crashScreen = async (p: Page, code: RegExp) => {
  const c = p.getByTestId('crash');
  await expect(c).toBeVisible({ timeout: 20_000 });
  await expect(c).toHaveAttribute('data-code', code);
  await expect(p.getByTestId('crash-code')).toContainText(code);
  await expect(p.getByTestId('crash-retry')).toBeVisible();
  return c;
};
/** the facts block = the «Надіслати» lines: code, message · where, «inok.info <v> (<build>)», OS, model?, «Екран: <path>» */
const factsOk = async (p: Page, scope: ReturnType<Page['getByTestId']>, code: string, path: string) => {
  const f = scope.getByTestId('crash-facts');
  await expect(f).toBeVisible();
  const txt = (await f.innerText()).split('\n');
  expect(txt[0]).toBe(`Код: ${code}`);
  expect(txt.some((l) => /^inok\.info \d+\.\d+\.\d+ \(\d+\)$/.test(l))).toBe(true);
  expect(txt.some((l) => /^(Android|iOS)\b/.test(l))).toBe(true);
  expect(txt[txt.length - 1]).toBe(`Екран: ${path}`);
  await expect(f).toHaveAttribute('role', 'note');
  expect(await f.getAttribute('aria-label')).toBe(txt.join('. '));
  // fits: never wider than the screen, never past its right edge
  const b = await f.boundingBox(); const vw = p.viewportSize()!.width;
  expect(b!.x).toBeGreaterThanOrEqual(0); expect(b!.x + b!.width).toBeLessThanOrEqual(vw + 0.5);
  return txt;
};
const plant = (p: Page, what: string) => p.addInitScript((w) => { if (!sessionStorage.getItem('planted')) { sessionStorage.setItem('planted', '1'); localStorage.setItem('inok.plant', w); } }, what);
const unplant = (p: Page) => p.evaluate(() => localStorage.removeItem('inok.plant'));

for (const profile of REVIEW) {
  const cfg = profiles[profile];
  test.describe(`A-245 error views ${profile}`, () => {
    test.use({ viewport: cfg.viewport, deviceScaleFactor: cfg.deviceScaleFactor, colorScheme: cfg.colorScheme, locale: cfg.locale, userAgent: ANDROID_UA });
    test('a render error in Home = the error INSIDE Home, tabs work, the facts block, axe 0', async ({ page }) => {
      await page.addInitScript(BREAK_LONG_DATES);
      await localPictures(page);
      await page.goto('/home');
      const v = page.getByTestId('crash-screen');
      await expect(v).toBeVisible({ timeout: 20_000 });
      await expect(v).toHaveAttribute('data-code', /^R-RangeError-[0-9a-f]{4}$/);
      await expect(page.getByTestId('crash')).toHaveCount(0); // never the whole-app stop screen
      await expect(v).toContainText('Цей екран не відкрився');
      const facts = await factsOk(page, v, (await v.getAttribute('data-code'))!, '/home');
      expect(facts[1]).toContain('probe: long month format');
      await expect(page.locator('ion-tab-bar')).toBeVisible();
      await page.screenshot({ path: `${OUT}crash-screen__${profile}.png` });
      expect(await axeScreen(page, 'crash-screen', profile)).toEqual([]);
      await page.locator('ion-tab-button[tab="more"]').click(); // the rest of the app works
      await expect(page).toHaveURL(/\/more$/);
    });
    test('a background failure = the NOTE above the tabs, the screen keeps working; closable; axe 0', async ({ page }) => {
      await localPictures(page);
      await page.goto('/home');
      await expect(page.getByTestId('tiles')).toBeVisible({ timeout: 30_000 });
      await page.evaluate(() => { void Promise.reject(new TypeError('probe: rejection')); });
      const n = page.getByTestId('crash-note');
      await expect(n).toBeVisible();
      await expect(n).toHaveAttribute('role', 'status');
      await expect(n).toHaveAttribute('data-code', /^P-TypeError-[0-9a-f]{4}$/);
      await expect(n).toContainText('Щось не вдалося, але можна працювати далі.');
      await factsOk(page, n, (await n.getAttribute('data-code'))!, '/home');
      await expect(page.getByTestId('crash')).toHaveCount(0);
      const nb = await n.boundingBox(); const tb = await page.locator('ion-tab-bar').boundingBox();
      expect(nb!.y + nb!.height).toBeLessThanOrEqual(tb!.y + 1); // above the tab bar, the tabs stay tappable
      await page.screenshot({ path: `${OUT}crash-note__${profile}.png` });
      // the note itself (it lies over the page for 8 s; what it covers is the page's own check)
      expect((await new AxeBuilder({ page }).include('#inok-note').withTags(A11Y_TAGS).analyze()).violations.map((v) => v.id)).toEqual([]);
      await page.getByTestId('tile-monasteries').click(); // the screen works under the note
      await expect(page).toHaveURL(/\/monasteries/);
      await page.getByTestId('crash-note-close').click();
      await expect(n).toHaveCount(0);
    });
    test('the error kept from the last launch = a closable CARD at the top of Home (never full screen); axe 0', async ({ page }) => {
      await localPictures(page);
      await page.addInitScript(() => { if (!sessionStorage.getItem('k')) { sessionStorage.setItem('k', '1'); localStorage.setItem('inok.crash', JSON.stringify({ code: 'R-TypeError-1a2b', line: 'probe: kept', where: 'index-x.js:1:2', at: '2026-12-14T08:00:00Z', path: '/bible/mt/5' })); } });
      await page.goto('/');
      const card = page.getByTestId('crash-card');
      await expect(card).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId('crash')).toHaveCount(0);
      await expect(card).toContainText('Минулого разу застосунок зупинився через помилку.');
      await factsOk(page, card, 'R-TypeError-1a2b', '/bible/mt/5');
      await page.screenshot({ path: `${OUT}crash-card__${profile}.png` });
      expect(await axeScreen(page, 'crash-card', profile)).toEqual([]);
      await page.getByTestId('crash-card-close').click();
      await expect(card).toHaveCount(0);
      await page.reload();
      await expect(page.getByTestId('tiles')).toBeVisible({ timeout: 30_000 });
      await expect(page.getByTestId('crash-card')).toHaveCount(0);
    });
  });
}

test.describe('A-245 paths', () => {
  test.use({ viewport: profiles['phone-light'].viewport, deviceScaleFactor: 1, locale: 'uk-UA', userAgent: ANDROID_UA });
  test('a failure outside every route = the stop screen; «Спробувати ще раз» opens HOME (never the same URL); the card there', async ({ page }) => {
    await localPictures(page);
    await plant(page, 'shell');
    await page.goto('/more/settings');
    const c = await crashScreen(page, /R-TypeError-/);
    await factsOk(page, c, (await c.getAttribute('data-code'))!, '/more/settings');
    await page.screenshot({ path: `${OUT}crash__phone-light.png` });
    await unplant(page);
    await page.getByTestId('crash-retry').click();
    await expect(page).toHaveURL(/\/home$/, { timeout: 30_000 });
    await expect(page.getByTestId('crash')).toHaveCount(0);
    await expect(page.getByTestId('crash-card')).toBeVisible();
  });
  test('a planted render failure in one screen: tabs work, «На головну» works, «Спробувати ще раз» re-mounts it', async ({ page }) => {
    await localPictures(page);
    await page.goto('/more');
    await expect(page.getByTestId('more-list')).toBeVisible({ timeout: 30_000 });
    await page.evaluate(() => localStorage.setItem('inok.plant', 'render:/more/settings'));
    await page.goto('/more/settings');
    const v = page.getByTestId('crash-screen');
    await expect(v).toBeVisible({ timeout: 20_000 });
    await page.evaluate(() => localStorage.removeItem('inok.plant'));
    await page.getByTestId('crash-screen-retry').click(); // re-mounted without the plant = the settings screen
    await expect(v).toHaveCount(0);
    await page.evaluate(() => localStorage.setItem('inok.plant', 'render:/more/about'));
    await page.locator('ion-tab-button[tab="more"]').click();
    await page.goto('/more/about');
    await expect(page.getByTestId('crash-screen').locator('visible=true')).toBeVisible({ timeout: 20_000 });
    await page.getByTestId('crash-screen-home').locator('visible=true').click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByTestId('tiles').locator('visible=true')).toBeVisible();
  });
  test('the same error twice right after start -> the next start is SAFE: Home, the screen not restored; usable in <= 2 taps', async ({ page }) => {
    await localPictures(page);
    await page.addInitScript(() => localStorage.setItem('inok.plant', 'render:/more/about'));
    await page.goto('/more/about'); // start 1: the error at once
    await expect(page.getByTestId('crash-screen')).toBeVisible({ timeout: 30_000 });
    await page.reload(); // start 2: the same error
    await expect(page.getByTestId('crash-screen')).toBeVisible({ timeout: 30_000 });
    await page.evaluate(() => localStorage.removeItem('inok.plant'));
    await page.addInitScript(() => localStorage.removeItem('inok.plant'));
    await page.goto('/more/about'); // start 3 (the system restores the same URL): safe start
    await expect(page).toHaveURL(/\/home$/, { timeout: 30_000 });
    await expect(page.getByTestId('tiles')).toBeVisible();
    await expect(page.getByTestId('crash-card')).toBeVisible();
    await page.getByTestId('crash-card-close').click(); // tap 1
    await page.locator('ion-tab-button[tab="more"]').click(); // tap 2: the app is in the person's hands
    await expect(page).toHaveURL(/\/more$/);
  });
  test('a planted background rejection (the device seam) = the note, never the stop screen', async ({ page }) => {
    await localPictures(page);
    await plant(page, 'reject');
    await page.goto('/home');
    await expect(page.getByTestId('crash-note')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('crash-note')).toContainText('planted: background');
    await expect(page.getByTestId('crash')).toHaveCount(0);
    await expect(page.getByTestId('crash-screen')).toHaveCount(0);
  });
  test('the facts block fits at 320 px and 200 % text (wraps / scrolls inside, never off-screen)', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style'); st.textContent = 'html { font-size: 200% !important; }'; document.head.append(st); }));
    await localPictures(page);
    await page.addInitScript(() => { if (!sessionStorage.getItem('k')) { sessionStorage.setItem('k', '1'); localStorage.setItem('inok.crash', JSON.stringify({ code: 'R-TypeError-1a2b', line: 'probe: a long message '.repeat(6), where: 'index-CwbzdXFE.js:1:1530', at: '2026-12-14T08:00:00Z', path: '/bible/mt/5' })); } });
    await page.goto('/');
    const card = page.getByTestId('crash-card');
    await expect(card).toBeVisible({ timeout: 30_000 });
    await factsOk(page, card, 'R-TypeError-1a2b', '/bible/mt/5');
    const over = await card.getByTestId('crash-facts').evaluate((f) => f.scrollWidth > f.clientWidth + 1);
    expect(over, 'no sideways overflow').toBe(false);
    await page.screenshot({ path: `${OUT}crash-card-font200__phone-light.png` });
  });
  // A-181 (1): every error = ONE fire-and-forget POST error-report with exactly the contract keys; the same code again today = none
  test('A-181: an error sends ONE anonymous report (the contract keys, no screen path), the same code again sends none', async ({ page }) => {
    const posts: Record<string, unknown>[] = [];
    await page.route('**/api/app/v1/error-report', (r) => { posts.push(r.request().postDataJSON()); return r.fulfill({ status: 404 }); }); // 404 = dropped silently
    await page.addInitScript(() => localStorage.setItem('inok.errreport', 'on')); // the browser seam (a native app always sends)
    await localPictures(page);
    await page.goto('/home');
    await expect(page.getByTestId('tiles')).toBeVisible({ timeout: 30_000 });
    await page.evaluate(() => { setTimeout(() => { throw new SyntaxError('probe: reported'); }, 0); });
    await expect(page.getByTestId('crash-note')).toBeVisible();
    await expect.poll(() => posts.length).toBe(1);
    expect(Object.keys(posts[0]).sort()).toEqual(['app_version', 'at', 'build', 'code', 'kind', 'lang', 'line', 'model', 'os_version', 'platform', 'where']);
    expect(posts[0]).toMatchObject({ kind: 'auto', line: 'probe: reported', lang: 'uk' });
    await page.evaluate(() => { setTimeout(() => { throw new SyntaxError('probe: reported'); }, 0); });
    await page.waitForTimeout(500);
    expect(posts).toHaveLength(1);
  });
  // A-181 (2): the button opens the site's form prefilled; without a network the text is copied and the view says so (A-125)
  test('A-181: «Надіслати розробнику» - online the site form with THE facts text; offline the text copied + the note', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.addInitScript(() => { (window as unknown as { __opened: string[] }).__opened = []; window.open = ((u: string) => { (window as unknown as { __opened: string[] }).__opened.push(u); return null; }) as typeof window.open; });
    await localPictures(page);
    await page.goto('/home');
    await expect(page.getByTestId('tiles')).toBeVisible({ timeout: 30_000 });
    await page.evaluate(() => { setTimeout(() => { throw new SyntaxError('probe: send'); }, 0); });
    const n = page.getByTestId('crash-note');
    await expect(n).toBeVisible();
    const code = await n.getAttribute('data-code');
    const facts = await factsOk(page, n, code!, '/home');
    await n.getByTestId('crash-send').click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __opened: string[] }).__opened.length)).toBe(1);
    const url = new URL(await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened[0]));
    expect(`${url.origin}${url.pathname}`).toBe('https://inok.info/app/');
    expect(url.searchParams.get('lang')).toBe('uk');
    expect(url.hash.startsWith('#report=')).toBe(true); // the fragment: never reaches the server (its cache), the form reads it
    const text = decodeURIComponent(url.hash.slice('#report='.length));
    expect(text).toBe(facts.join('\n')); // ONE source: the block on the screen = the text sent
    await page.evaluate(() => localStorage.setItem('inok.net', JSON.stringify({ connected: false, metered: false, dataSaver: false })));
    await n.getByTestId('crash-send').click();
    await expect(page.getByTestId('crash-send-offline')).toBeVisible();
    await expect(page.getByTestId('crash-send-offline')).toHaveAttribute('role', 'status');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
    await page.screenshot({ path: `${OUT}crash-send-offline__phone-light.png` });
  });
  test('a window error without an Error object (ResizeObserver notice) is not an error', async ({ page }) => {
    await localPictures(page);
    await page.goto('/home');
    await expect(page.getByTestId('tiles')).toBeVisible({ timeout: 30_000 });
    await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { message: 'ResizeObserver loop completed with undelivered notifications.' })));
    await page.waitForTimeout(300);
    await expect(page.getByTestId('crash')).toHaveCount(0);
    await expect(page.getByTestId('crash-note')).toHaveCount(0);
  });
});
