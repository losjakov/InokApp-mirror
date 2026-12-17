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
});
