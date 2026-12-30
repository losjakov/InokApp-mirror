import { test, expect, type Page } from '@playwright/test';
import { onShown } from './settle';
import { KYIV } from './shared';
import { axeRest, bigText, cutWords, I18N, LOOKS, PAGE, shot, use } from './help';

/**
 * cloud_54, 1.0.27 (A-317): «Поруч» with a system that gives a place seldom. The browser plays the system (`sys`): it answers when told, else it is
 * silent to the end of the ask. Android's own half (the last place after a new start) = tests/unit/place1027.test.ts and scripts/emu_near.sh.
 */
const T = I18N.uk;
type Sys = { gives: boolean; asks: number; pending: (() => void)[]; denied: boolean };
const system = (p: Page, gives: boolean, state: 'granted' | 'prompt' | 'denied' = 'granted') => p.addInitScript(([g, st, at]) => {
  const w = window as unknown as { __sys: Sys }; w.__sys = { gives: g, asks: 0, pending: [], denied: st === 'denied' };
  const pos = () => ({ timestamp: Date.now(), coords: { ...at, accuracy: 1500, altitude: null, altitudeAccuracy: null, heading: null, speed: null } });
  const get = (ok: (x: unknown) => void, no: (e: unknown) => void, o?: { timeout?: number }) => {
    const s = w.__sys; s.asks++;
    if (s.denied) { setTimeout(() => no({ code: 1, message: 'User denied Geolocation' }), 20); return; }
    if (s.gives) { setTimeout(() => ok(pos()), 20); return; }
    let done = false; const t = setTimeout(() => { if (!done) { done = true; no({ code: 3, message: 'Timeout expired' }); } }, o?.timeout ?? 1e9);
    s.pending.push(() => { if (!done) { done = true; clearTimeout(t); ok(pos()); } });
  };
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: get, watchPosition: (ok: never, no: never, o: never) => { get(ok, no, o); return 1; }, clearWatch: () => undefined } });
  const q = navigator.permissions.query.bind(navigator.permissions);
  navigator.permissions.query = (d) => (d.name === 'geolocation' ? Promise.resolve({ state: w.__sys.denied ? 'denied' : st, onchange: null } as unknown as PermissionStatus) : q(d));
}, [gives, state, KYIV] as const);
const arrives = (p: Page) => p.evaluate(() => { const s = (window as unknown as { __sys: Sys }).__sys; s.gives = true; s.pending.splice(0).forEach((f) => f()); });
const silent = (p: Page) => p.evaluate(() => { (window as unknown as { __sys: Sys }).__sys.gives = false; });
const later = (p: Page, min: number) => p.evaluate((m) => { const d = Date.now; Date.now = () => d.call(Date) + m * 60_000; }, min); // the person comes back after `min`
const back = (p: Page) => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
const row = (p: Page) => p.locator(`${PAGE} .mrow__dist`).locator('visible=true').first();
const home = (p: Page) => onShown(p, 'home-locate');

for (const l of LOOKS) test.describe(`A-317 the words of the place, ${l.name}`, () => {
  test.use(use(l));
  test('«Головна» and «Монастирі»: finding -> not found after 20 s -> the late place takes the words off', async ({ page }) => {
    test.setTimeout(120_000);
    await bigText(page, l.font); await system(page, false);
    await page.goto('/home'); await expect(home(page)).toHaveText(T['place.finding'], { timeout: 30_000 });
    await page.waitForTimeout(1500); await home(page).evaluate((e) => e.scrollIntoView({ block: 'center' })); expect(await cutWords(page, `${PAGE} [data-testid=home-locate]`)).toEqual([]); await shot(page, 'place-finding', l);
    await expect(home(page)).toHaveText(T['place.not_found'], { timeout: 25_000 });
    expect(await cutWords(page, `${PAGE} [data-testid=home-locate]`)).toEqual([]); await axeRest(page, `${PAGE} [data-testid=home-locate]`); await home(page).evaluate((e) => e.scrollIntoView({ block: 'center' })); await shot(page, 'place-not-found', l);
    await page.locator('ion-tab-button[tab=monasteries]').click(); await expect(onShown(page, 'list')).toBeVisible({ timeout: 30_000 });
    await onShown(page, 'filters-open').click(); await page.getByTestId('filter-list').locator('ion-toggle').nth(1).click(); await page.waitForTimeout(400); await page.getByTestId('filters-apply').click();
    await expect(onShown(page, 'list-place')).toHaveText(T['place.finding']); expect(await cutWords(page, `${PAGE} [data-testid=list-place]`)).toEqual([]);
    await expect(onShown(page, 'list-place')).toHaveText(T['place.not_found'], { timeout: 25_000 }); expect(await onShown(page, 'list-place').evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return Math.min(...[...r.getClientRects()].map((x) => x.left)); }), 'every line has the margin').toBeGreaterThanOrEqual(12); await shot(page, 'place-list', l);
    await arrives(page); await expect(row(page)).toBeVisible({ timeout: 15_000 }); await expect(page.getByTestId('list-place')).toHaveCount(0);
    await page.goBack(); await expect(row(page)).toContainText('км від вас'); await expect(page.getByTestId('home-locate')).toHaveCount(0);
  });
  test('«Карта»: the button is not on without a place; the late place draws the circle and the list', async ({ page }) => {
    test.setTimeout(120_000);
    await bigText(page, l.font); await system(page, false);
    await page.goto('/map?near=1'); const say = onShown(page, 'map-place');
    await expect(say).toContainText(T['place.finding'], { timeout: 30_000 }); await expect(onShown(page, 'near-me')).not.toHaveAttribute('fill', 'solid');
    await expect(say).toHaveText(T['place.not_found'], { timeout: 25_000 }); expect(await cutWords(page, `${PAGE} [data-testid=map-place]`)).toEqual([]); await shot(page, 'place-map-words', l);
    await arrives(page); await expect(onShown(page, 'near-list')).toBeVisible({ timeout: 15_000 }); await expect(page.getByTestId('map-place')).toHaveCount(0); await expect(onShown(page, 'near-me')).toHaveAttribute('fill', 'solid');
  });
});

test.describe('A-317 the silence of the system', () => {
  test.use(use(LOOKS[0]));
  test('given, then silent for minutes: «Головна», the list and the map keep the place, no words anywhere; also without a network', async ({ page, context }) => {
    test.setTimeout(120_000);
    await system(page, true); await page.goto('/home'); await expect(row(page)).toContainText('км від вас', { timeout: 30_000 });
    await silent(page); await later(page, 5); await back(page); await context.setOffline(true); await page.waitForTimeout(12_000); // 1.0.26 gave up after 10 s
    await expect(row(page)).toContainText('км від вас');
    await context.setOffline(false); // the browser fetches the map's code; in the app it lies in the package
    await onShown(page, 'home-near').getByRole('link').click();
    await expect(onShown(page, 'near-list')).toBeVisible({ timeout: 11_000 }); await expect(page.getByTestId('map-place')).toHaveCount(0); await expect(page.locator('.map-banner--error')).toHaveCount(0);
  });
  test('the place is said once, politely: «Визначаємо місце…» in a standing live region', async ({ page }) => {
    await page.addInitScript(() => { const w = window as unknown as { __said: string[] }; w.__said = [];
      new MutationObserver(() => { const e = document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=home-locate]'); const live = e?.querySelector('[aria-live]'); const t = e?.textContent?.trim();
        if (live?.getAttribute('aria-live') === 'polite' && t && w.__said.at(-1) !== t) w.__said.push(t); }).observe(document, { subtree: true, childList: true, characterData: true }); });
    await system(page, false); await page.goto('/home'); await expect(home(page)).toHaveText(T['place.finding'], { timeout: 30_000 }); await page.waitForTimeout(3000);
    expect(await page.evaluate(() => (window as unknown as { __said: string[] }).__said)).toEqual([T['place.finding']]);
  });
  test('the permission: never asked = the invitation; refused at the tap = the words of the settings', async ({ page }) => {
    await system(page, false, 'prompt'); await page.goto('/home'); await expect(home(page)).toHaveText(T['home.near_invite'], { timeout: 30_000 });
    await page.evaluate(() => { (window as unknown as { __sys: Sys }).__sys.denied = true; });
    await home(page).click(); await expect(home(page)).toHaveText(T['monasteries.no_location']);
  });
});

for (const lang of ['uk', 'ru', 'en'] as const) test.describe(`A-317 the filter's «reset» at 320 px / 200 %, ${lang}`, () => {
  test.use(use({ ...LOOKS[3] }, { uk: 'uk-UA', ru: 'ru-RU', en: 'en-GB' }[lang]));
  test('whole, inside the sheet, at least 48 px', async ({ page }) => {
    await bigText(page, 200); await page.goto('/monasteries'); await onShown(page, 'filters-open').click();
    const b = page.getByTestId('filters-reset'); await expect(b).toHaveText(I18N[lang]['monasteries.reset']); await page.waitForTimeout(500);
    expect(await cutWords(page, '[data-testid=filter-sheet] .form-sheet__top')).toEqual([]);
    const r = (await b.boundingBox())!; expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(321); expect(r.height).toBeGreaterThanOrEqual(48);
    if (lang !== 'uk') await shot(page, `filter-${lang}`, LOOKS[3]);
  });
});
