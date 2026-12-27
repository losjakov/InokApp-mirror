import { test, expect, type Page } from '@playwright/test';
import { ANDROID_UA, longPress } from './shared';
import { onShown, settled } from './settle';
import { androidBack, axe0, brokenWords, I18N, keep, OUT, seedBookmarks, shown, tapWords } from './help';

/**
 * cloud_52 - the 1.0.25 screens (A-269 ... A-293): what the browser can prove; the native halves are the device walks (emu_writes.sh,
 * emu_chapter.sh, ios_sim_tour.sh). One file for the version. Each block names its item; each was RED on v1.0.24 first (JOURNAL).
 */
const T = I18N.uk;
const PAGE = '.ion-page:not(.ion-page-hidden)';
/** in-app: the browser's database lives in the page, a reload would empty it */
const inApp = (p: Page, to: string) => p.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')); }, to);
const cards = (p: Page) => p.locator(`${PAGE} [data-testid=bm-card]`);
/** the open web overlays (never two sheets at once) */
const OPEN = 'ion-modal:not(.overlay-hidden), ion-action-sheet:not(.overlay-hidden), ion-alert:not(.overlay-hidden)';
const openCount = (p: Page) => p.evaluate((sel) => Array.from(document.querySelectorAll(sel)).filter((e) => e.getBoundingClientRect().width > 0).length, OPEN);
const readChapter = async (p: Page) => { // a chapter opened and read: the place row is written (0.7 s after the arrival), the LAST write
  await inApp(p, '/bible/mt/10');
  await shown(p, '[data-testid=bible-chapter] [data-v="5"]').waitFor({ timeout: 30_000 });
  await p.waitForTimeout(4000); // the start's own downloads (rows of `cache`, `article`) are over: nothing hides the place's write
  await p.mouse.move(200, 500); await p.mouse.wheel(0, 500);
  await p.waitForTimeout(1500);
};

// ---- T1 (A-270). RED on v1.0.24 with the plugin-true test database: after a chapter a deleted card stays, the star and the mark come back;
// «Колір стрічки» / «Скільки читати» / «Прокласти маршрут» open nothing.
test.describe('T1 A-270 (1) no write is lost after a chapter', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  test('chapter -> delete the three bookmarks -> no card; the toast\'s undo gives one back', async ({ page }) => {
    await page.goto('/more/bookmarks');
    await shown(page, '[data-testid=bm-page]').waitFor({ timeout: 30_000 });
    await seedBookmarks(page, 'uk');
    await readChapter(page);
    await inApp(page, '/more/bookmarks');
    for (let n = 3; n > 0; n--) {
      await expect(cards(page)).toHaveCount(n);
      await cards(page).first().locator('[data-testid=bm-dots]').click();
      const old = page.locator('ion-action-sheet .action-sheet-destructive'), del = page.locator('[data-testid=bm-delete]');
      await old.or(del).first().click();
      await expect(page.locator('[data-testid=bm-toast]')).toBeVisible();
      await expect(cards(page)).toHaveCount(n - 1);
      await expect.poll(() => openCount(page)).toBe(0);
    }
    await page.locator('[data-testid=bm-toast-retry]').last().click();
    await expect(cards(page)).toHaveCount(1);
  });
  test('the place read is kept: Scripture\'s start page, opened AFTER the reading, offers that chapter', async ({ page }) => {
    await page.goto('/home'); // never `/bible` first: it reads the place when it mounts, a page kept under the chapter would stay without it
    await shown(page, '[data-testid=tiles]').waitFor({ timeout: 30_000 });
    await readChapter(page);
    await inApp(page, '/bible');
    await expect(shown(page, '[data-testid=bible-continue-open]')).toContainText(/Мф\.\s?10:\d/, { timeout: 15_000 });
  });
  test('C11 the long press\'s «Прокласти маршрут» opens the maps\' sheet, one sheet at a time', async ({ page }) => {
    await page.goto('/monasteries');
    const row = shown(page, '[data-testid=mrow-37]');
    await row.waitFor({ timeout: 30_000 });
    await longPress(page, row);
    await page.locator('ion-action-sheet [data-testid=qs-route]').click();
    await page.waitForTimeout(900);
    await expect(page.locator('ion-action-sheet:not(.overlay-hidden)')).toContainText(T['card.directions']);
    expect(await openCount(page)).toBe(1);
  });
});

/** the four looks of a changed screen: phone light / dark, tablet, 320 px at 200 % */
const LOOKS = [{ name: 'phone-light', w: 390, h: 844, app: 'light', font: 100 }, { name: 'phone-dark', w: 390, h: 844, app: 'dark', font: 100 },
  { name: 'tablet', w: 1000, h: 800, app: 'light', font: 100 }, { name: '320-font200', w: 320, h: 640, app: 'light', font: 200 }] as const;
type Look = (typeof LOOKS)[number];
const use = (l: Look, locale = 'uk-UA') => ({ viewport: { width: l.w, height: l.h }, colorScheme: l.app, userAgent: ANDROID_UA, locale } as const);
const bigText = (p: Page, f: number) => p.addInitScript((x) => document.addEventListener('DOMContentLoaded', () => {
  const st = document.createElement('style'); st.textContent = `html { font-size: ${x}% !important; }`; document.head.append(st); }), f);
/** axe on a sheet AT REST: in its opening slide the colours are half transparent */
const axeRest = async (p: Page, css: string) => { await p.waitForTimeout(450); await axe0(p, css); };
const shot = async (p: Page, name: string, l: Look) => { await p.waitForTimeout(450); await p.screenshot({ path: `${OUT}${name}__${l.name}.png` }); };
/** nothing inside `css` wider than its box or past the right edge of it */
const cutIn = (p: Page, css: string) => p.evaluate((sel) => [...document.querySelectorAll<HTMLElement>(`${sel} *`)].filter((e) => { const r = e.getBoundingClientRect(); const c = e.closest(sel)!.getBoundingClientRect();
  return r.width > 0 && !e.closest('svg, ion-icon, ion-input') && ((e.children.length === 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') || r.right > c.right + 1); }).map((e) => e.className || e.tagName), css);
const top = (p: Page, css: string) => p.locator(`${PAGE} ${css}`).first().evaluate((e) => e.getBoundingClientRect().top);
const bmPage = async (p: Page, seed?: string) => { await p.goto('/more/bookmarks'); await shown(p, '[data-testid=bm-page]').waitFor({ timeout: 30_000 }); if (seed) await seedBookmarks(p, seed); };

for (const l of LOOKS) test.describe(`T1 A-270 (4)(5) «Мої закладки», ${l.name}`, () => {
  test.use(use(l));
  test('one order with 0 and with 3; the dots at the right end, the day under the name; the one form', async ({ page }) => {
    await bigText(page, l.font);
    await bmPage(page);
    const ORDER = ['.bm-note', '[data-testid=bm-page-add]', '[data-testid=bm-optina]', '[data-testid=bm-about]'];
    const order = async () => { const t: number[] = []; for (const c of ORDER) t.push(await top(page, c)); return t.every((x, i) => !i || x > t[i - 1]); };
    expect(await order(), 'empty').toBe(true);
    await expect(shown(page, '.bm-note')).toHaveText(T['bookmarks.none_yet']);
    await axeRest(page, '[data-testid=bm-page]');
    await shot(page, 'bookmarks-empty', l);
    await seedBookmarks(page, 'uk');
    await expect(cards(page)).toHaveCount(3);
    expect(await order(), 'three').toBe(true);
    const g = await page.evaluate((s) => [...document.querySelectorAll(`${s} [data-testid=bm-card]`)].map((c) => { const r = c.getBoundingClientRect(), d = c.querySelector('.bm-dots')!.getBoundingClientRect(), n = c.querySelector('.bm-card__t')!.getBoundingClientRect(), y = c.querySelector('.bm-day')!.getBoundingClientRect();
      return { right: Math.round(r.right - d.right), under: y.top >= n.bottom - 1, size: Math.min(d.width, d.height) }; }), PAGE);
    for (const x of g) { expect(x.right).toBeLessThanOrEqual(14); expect(x.under, 'the day under the name').toBe(true); expect(x.size).toBeGreaterThanOrEqual(44); }
    expect(await cutIn(page, `${PAGE} .bm-card`)).toEqual([]);
    expect(await brokenWords(page, '.bm-page b, .bm-page h2, .bm-page p, .bm-page .bm-day')).toEqual([]);
    await shot(page, 'bookmarks', l);
    // the settings of a card
    await cards(page).nth(1).locator('[data-testid=bm-dots]').click();
    const edit = page.locator('[data-testid=bm-edit]');
    await expect(edit).toContainText(T['bookmarks.edit']);
    await expect(edit.getByTestId('bm-edit-back'), 'no arrow here: there is no list behind it').toHaveCount(0);
    await axeRest(page, '[data-testid=bm-edit]');
    await shot(page, 'bookmark-edit', l);
    expect(await openCount(page)).toBe(1);
    await edit.getByTestId('bm-col-4').click(); await edit.getByTestId('bm-por-3').click();
    await edit.getByTestId('bm-edit-top-done').click();
    await expect.poll(() => openCount(page)).toBe(0);
    await expect(cards(page).nth(1)).toContainText('на день: 3 глави');
    await expect(cards(page).nth(1).locator('.bm-tone--4').first()).toBeVisible();
    // the scrim / Back leave without saving
    await cards(page).nth(1).locator('[data-testid=bm-dots]').click();
    await edit.getByTestId('bm-por-1').click();
    await androidBack(page);
    await expect.poll(() => openCount(page)).toBe(0);
    await expect(cards(page).nth(1)).toContainText('на день: 3 глави');
    // a new one from this page
    await shown(page, '[data-testid=bm-page-add]').click();
    const nw = page.locator('[data-testid=bm-new]');
    await expect(nw.getByTestId('bm-name-acts')).toHaveAttribute('aria-checked', 'true');
    await expect(nw.getByTestId('bm-name-gospel'), 'taken').toHaveCount(0);
    await expect(nw.getByTestId('bm-start-at')).toContainText('Почнеться з Діян.\u00a01.');
    await axeRest(page, '[data-testid=bm-new]');
    await shot(page, 'bookmark-new-page', l);
    await nw.getByTestId('bm-new-top-done').click();
    await expect(cards(page)).toHaveCount(4);
    await expect(cards(page).first()).toContainText('Діяння');
  });
});

test.describe('T1 A-270 (5) the way to another place; a refused write', () => {
  test.use(use(LOOKS[0]));
  test('«Вибрати інше місце ›» -> the sheet goes, then Scripture\'s start page with the hint', async ({ page }) => {
    await bmPage(page);
    await shown(page, '[data-testid=bm-page-add]').click();
    await page.getByTestId('bm-other-place').click();
    await expect(page).toHaveURL(/\/bible$/);
    await expect(page.getByTestId('bm-hint')).toBeVisible();
    expect(await openCount(page)).toBe(0);
  });
  test('an empty own name saves nothing and keeps the form', async ({ page }) => {
    await bmPage(page);
    await shown(page, '[data-testid=bm-page-add]').click();
    await page.getByTestId('bm-name-own').click();
    await page.getByTestId('bm-new-top-done').click();
    await page.waitForTimeout(600);
    expect(await openCount(page)).toBe(1);
    await page.locator('[data-testid=bm-own] input').fill('Моя');
    await page.getByTestId('bm-new-top-done').click();
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText('далі Мф.\u00a01');
  });
});

for (const l of LOOKS) test.describe(`T1 A-270 (6)(7) the Optina rule, ${l.name}`, () => {
  test.use(use(l));
  test('choose an own bookmark + a new one -> on; the portion is the rule\'s; off: cancel / keep / undo / delete / undo; one deleted = no half', async ({ page }) => {
    await bigText(page, l.font);
    await bmPage(page, 'uk');
    const opt = shown(page, '[data-testid=bm-optina]');
    await shown(page, '[data-testid=bm-optina-pick]').click();
    const sheet = page.locator('[data-testid=bm-opt]');
    const g = sheet.getByRole('radiogroup', { name: T['bookmarks.optina_g'] }), a = sheet.getByRole('radiogroup', { name: T['bookmarks.optina_a'] });
    await expect(g.getByRole('radio')).toHaveCount(3); // «Євангеліє», «З дітьми» (own name, Luke), a new one
    await expect(a.getByRole('radio')).toHaveCount(2);
    await expect(g.getByRole('radio').first()).toHaveAttribute('aria-checked', 'true');
    await axeRest(page, '[data-testid=bm-opt]');
    expect(await cutIn(page, '[data-testid=bm-opt] .bm-pickrow')).toEqual([]);
    await shot(page, 'optina-pick', l);
    await sheet.getByTestId('bm-opt-gospel-1').click();
    await sheet.getByTestId('bm-opt-apostol-new').click();
    await sheet.getByTestId('bm-opt-top-done').click();
    await expect(opt).toContainText(T['bookmarks.optina_on']);
    await expect(opt).toContainText('Щодня «З дітьми»: 1 глава, «Апостол · Оптина»: 2 глави.');
    await expect(cards(page)).toHaveCount(4);
    await opt.scrollIntoViewIfNeeded();
    await axeRest(page, '[data-testid=bm-page]');
    await shot(page, 'optina-on', l);
    const kids = cards(page).filter({ hasText: 'З дітьми' });
    await kids.locator('[data-testid=bm-dots]').click();
    await expect(page.getByTestId('bm-rule-sets')).toHaveText(T['bookmarks.rule_sets']);
    await expect(page.getByTestId('bm-por-1')).toHaveCount(0);
    await page.waitForTimeout(450); // the sheet is up (Ionic counts an overlay from its didPresent)
    await androidBack(page);
    await expect.poll(() => openCount(page)).toBe(0);
    const off = () => shown(page, '[data-testid=bm-optina-off]').click();
    const ask = page.getByTestId('bm-off');
    await off(); await expect(ask).toContainText('Що зробити із закладками «З дітьми», «Апостол · Оптина»?');
    await expect(ask.getByRole('button')).toHaveCount(3);
    await shot(page, 'optina-off', l);
    await page.getByTestId('bm-off-cancel').click();
    await expect(ask).toHaveCount(0); await expect(opt).toContainText(T['bookmarks.optina_on']);
    await off(); await page.getByTestId('bm-off-keep').click();
    await expect(opt).toContainText(T['bookmarks.optina_h']); await expect(cards(page)).toHaveCount(4);
    await expect(kids).not.toContainText('на день');
    await page.getByTestId('bm-toast-retry').click();
    await expect(opt).toContainText(T['bookmarks.optina_on']);
    await expect(page.getByTestId('bm-toast')).toHaveCount(0);
    await off(); await page.getByTestId('bm-off-drop').click();
    await expect(cards(page)).toHaveCount(2);
    await page.getByTestId('bm-toast-retry').click();
    await expect(cards(page)).toHaveCount(4); await expect(opt).toContainText(T['bookmarks.optina_on']);
    await expect(page.getByTestId('bm-toast')).toHaveCount(0);
    await kids.locator('[data-testid=bm-dots]').click(); await page.getByTestId('bm-delete').click();
    await expect(opt).toContainText(T['bookmarks.optina_h']);
    await expect(cards(page).filter({ hasText: 'Оптина' })).toContainText('на день: 2 глави');
    await page.getByTestId('bm-toast-retry').click();
    await expect(opt).toContainText(T['bookmarks.optina_on']);
  });
});

// ---- T2 (A-271): the reader's sheet. RED on v1.0.24: no dots in it.
for (const l of LOOKS) test.describe(`T2 A-271 the reader\'s bookmark sheet, ${l.name}`, () => {
  test.use(use(l));
  test('dots -> the settings in the SAME sheet; arrow, Back, «Готово», delete, undo; never two modals', async ({ page }) => {
    await bigText(page, l.font);
    await page.goto('/bible/mt/11');
    await shown(page, '[data-testid=bible-chapter] [data-v="5"]').waitFor({ timeout: 30_000 });
    await seedBookmarks(page, 'uk');
    await expect(shown(page, '[data-testid=bm-mark-1]')).toHaveCount(1);
    await tapWords(page, 1);
    await page.locator('[data-testid=qpick-mark]').click();
    const sheet = page.locator('[data-testid=bm-sheet]'), edit = page.locator('[data-testid=bm-edit]');
    await expect(sheet.getByTestId('bm-row')).toHaveCount(3);
    const dots = sheet.getByTestId('bm-dots');
    await expect(dots.first()).toHaveAccessibleName('Євангеліє: змінити');
    const ends = await sheet.getByTestId('bm-row').evaluateAll((rs) => rs.map((r) => { const d = r.querySelector('.bm-dots')!.getBoundingClientRect(); const n = r.querySelector('b')!.getBoundingClientRect(); return [Math.abs(r.getBoundingClientRect().right - d.right) <= 1, d.top <= n.top + 4, Math.min(d.width, d.height) >= 44]; }));
    expect(ends).toEqual([[true, true, true], [true, true, true], [true, true, true]]);
    expect(await cutIn(page, '[data-testid=bm-sheet] .bm-row')).toEqual([]);
    const broken = await page.evaluate(() => [...document.querySelectorAll('[data-testid=bm-sheet] b, [data-testid=bm-sheet] button')].flatMap((e) => { const out: string[] = []; const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) for (const m of (n.textContent ?? '').matchAll(/\S+/g)) { const r = document.createRange(); r.setStart(n, m.index!); r.setEnd(n, m.index! + m[0].length); if (new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1) out.push(m[0]); } return out; }));
    expect(broken, 'no word broken by letters').toEqual([]);
    await axeRest(page, '[data-testid=bm-sheet]');
    await shot(page, 'reader-bookmarks', l);
    // the settings, the arrow = the list without saving
    await dots.first().click();
    await expect(edit).toBeVisible(); expect(await openCount(page)).toBe(1);
    await expect.poll(() => page.evaluate(() => document.activeElement?.textContent)).toBe(T['bookmarks.edit']);
    await expect(edit.getByTestId('bm-edit-back')).toHaveAccessibleName(T['bookmarks.back_a11y']);
    await axeRest(page, '[data-testid=bm-edit]');
    await shot(page, 'reader-bookmark-edit', l);
    await edit.getByTestId('bm-col-5').click();
    await edit.getByTestId('bm-edit-back').click();
    await expect(sheet.getByTestId('bm-row')).toHaveCount(3);
    await expect(sheet.locator('.bm-rib--5')).toHaveCount(0);
    // Back: the list first, then closed
    await dots.first().click(); await expect(edit).toBeVisible();
    await androidBack(page); await expect(sheet).toBeVisible(); expect(await openCount(page)).toBe(1);
    // «Готово» = saved, then the list
    await dots.first().click(); await edit.getByTestId('bm-col-5').click(); await edit.getByTestId('bm-edit-top-done').click();
    await expect(sheet.locator('.bm-rib--5')).toHaveCount(1); expect(await openCount(page)).toBe(1);
    await androidBack(page); await expect.poll(() => openCount(page)).toBe(0);
    await expect(shown(page, '[data-testid=bm-mark-1]')).toHaveClass(/bm-tone--5/);
    // delete: the sheet closes, the ribbon and the icon follow, undo gives it back
    await shown(page, '[data-testid=bm-mark-1]').click();
    await dots.first().click(); await edit.getByTestId('bm-delete').click();
    await expect.poll(() => openCount(page)).toBe(0);
    await expect(page.locator(`${PAGE} [data-testid=bm-mark-1]`)).toHaveCount(0);
    await expect(shown(page, '[data-testid=bm-icon] button')).toHaveAccessibleName(T['bookmarks.icon_a11y']);
    await page.getByTestId('bm-toast-retry').click();
    await expect(shown(page, '[data-testid=bm-mark-1]')).toHaveCount(1);
  });
});
test.describe('T2 A-271 the last bookmark', () => {
  test.use(use(LOOKS[0]));
  test('deleted from the reader\'s sheet: the sheet closes, never an empty «new bookmark» form', async ({ page }) => {
    await page.goto('/bible/mt/11');
    await shown(page, '[data-testid=bible-chapter] [data-v="5"]').waitFor({ timeout: 30_000 });
    await shown(page, '[data-testid=bm-icon]').click();
    await page.getByTestId('bm-new-top-done').click();
    await expect.poll(() => openCount(page)).toBe(0);
    await page.evaluate(() => { (window as { __new?: number }).__new = 0; new MutationObserver(() => { if (document.querySelector('ion-modal[data-testid=bm-new] .form-sheet__body')) (window as { __new?: number }).__new!++; }).observe(document.body, { childList: true, subtree: true, attributes: true }); });
    await shown(page, '[data-testid=bm-icon]').click();
    await page.getByTestId('bm-dots').click(); await page.getByTestId('bm-delete').click();
    await expect.poll(() => openCount(page)).toBe(0);
    expect(await page.evaluate(() => (window as { __new?: number }).__new)).toBe(0);
  });
});

// ---- T3 (A-272). RED on v1.0.24: the place is written over by verse 1 on the way out; the pages in the stack never hear of a new place.
test.describe('T3 A-272 the place read, kept right', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  const own = (p: Page) => shown(p, '[data-testid=bible-continue-open]');
  const at = async (p: Page, ref: RegExp) => { await expect(own(p)).toContainText(ref, { timeout: 8000 }); };
  const top = (p: Page) => p.evaluate(() => { // the verse at the reading line, by the page's own measure
    const pg = [...document.querySelectorAll('.ion-page:not(.ion-page-hidden)')].filter((x) => x.querySelector('[data-testid=bible-chapter]')).pop()!;
    const y = pg.querySelector('ion-content')!.getBoundingClientRect().top + 72;
    return Number([...pg.querySelectorAll<HTMLElement>('[data-testid=bible-chapter] [data-v]')].find((e) => e.getBoundingClientRect().bottom > y)?.dataset.v ?? 0);
  });
  const readTo = async (p: Page, v: number) => {
    await shown(p, `[data-testid=bible-chapter] [data-v="${v}"]`).waitFor({ timeout: 30_000 }); await p.waitForTimeout(900);
    await p.mouse.move(200, 500);
    for (let i = 0; i < 40 && await top(p) < v; i++) { await p.mouse.wheel(0, 70); await p.waitForTimeout(60); }
    await p.waitForTimeout(150);
    return top(p);
  };
  const rx = (v: number, ch = 10) => new RegExp(`Мф\\.\\s?${ch}:${v}(?!\\d)`);
  const toChapter = async (p: Page) => { // by the person's own way: the start page and the book's page stay in the stack
    await p.goto('/bible'); await shown(p, '[data-testid=bible-book-mt]').click();
    await shown(p, '[data-testid=bible-ch-10]').click();
  };

  test('start page -> book -> chapter to verse 14 -> Back -> Back: the same verse on both pages; its tap opens there', async ({ page }) => {
    await toChapter(page); const v = await readTo(page, 14); expect(v).toBeGreaterThanOrEqual(14);
    await page.waitForTimeout(1200);
    await page.goBack(); await at(page, rx(v));
    await page.goBack(); await expect(shown(page, '[data-testid=bible-book-mt]')).toBeVisible(); await at(page, rx(v));
    await own(page).click(); await expect.poll(() => top(page), { timeout: 8000 }).toBe(v);
  });
  test('Back at once (under 0.7 s): the true verse, not the one before', async ({ page }) => {
    await toChapter(page); await readTo(page, 9); await page.waitForTimeout(1000);
    await page.mouse.wheel(0, 500); await page.waitForTimeout(250); const v = await top(page); expect(v).toBeGreaterThan(9);
    await page.goBack(); await at(page, rx(v));
  });
  test('by a tab and back: the chapter stands where it was, the place too', async ({ page }) => {
    await toChapter(page); const v = await readTo(page, 14); await page.waitForTimeout(900);
    await page.locator('ion-tab-button[tab=articles]').click(); await page.waitForTimeout(1200);
    await page.goBack(); await expect.poll(() => top(page), { timeout: 8000 }).toBe(v);
    await page.goBack(); await at(page, rx(v));
  });
  test('the next chapter by the arrow, Back to the first: the place follows the chapter in front', async ({ page }) => {
    await toChapter(page); const v = await readTo(page, 14); await page.waitForTimeout(900);
    await shown(page, '[data-testid=rd-next]').click(); await expect(page).toHaveURL(/mt\/11/); await page.waitForTimeout(1200);
    await page.goBack(); await expect(page).toHaveURL(/mt\/10/); await page.waitForTimeout(900);
    expect(await top(page)).toBe(v);
    await page.goBack(); await at(page, rx(v));
  });
  test('a publication read, left for another page and by Back: its place holds (the same illness looked for, A-272 (5))', async ({ page }) => {
    await page.goto('/articles'); await shown(page, '[data-testid^=arow-]').first().click();
    const pos = () => page.evaluate(() => { const c = [...document.querySelectorAll('.ion-page:not(.ion-page-hidden) article')].filter((e) => e.getClientRects().length).pop(); return c ? Math.round(c.getBoundingClientRect().top) : null; });
    await expect.poll(pos, { timeout: 30_000 }).not.toBeNull(); await page.waitForTimeout(1500);
    await page.mouse.move(200, 500); for (let i = 0; i < 20; i++) { await onShown(page, 'home-map').waitFor(); await page.mouse.wheel(0, 100); await page.waitForTimeout(1050); } // 20 s and past the first screen = «started»
    const was = await pos();
    await page.locator('ion-tab-button[tab=more]').click(); await page.waitForTimeout(1500);
    await page.goBack(); await page.waitForTimeout(1500);
    expect(Math.abs((await pos() ?? 9e9) - (was ?? 0))).toBeLessThan(60);
  });
});
for (const l of LOOKS) test.describe(`T3 A-272 the one block, ${l.name}`, () => {
  test.use(use(l));
  test('nothing = no block; the place alone; with bookmarks; the same place is not said twice; a book shows its own', async ({ page }) => {
    await bigText(page, l.font);
    await page.goto('/bible'); await expect(shown(page, '[data-testid=bible-book-mt]')).toBeVisible({ timeout: 30_000 });
    const block = shown(page, '[data-testid=bm-start]'); const rows = page.locator(`${PAGE} [data-testid=bm-srow]`); const own = shown(page, '[data-testid=bible-continue-open]');
    await expect(block).toHaveCount(0);
    await shown(page, '[data-testid=bible-book-mt]').click(); await shown(page, '[data-testid=bible-ch-10]').click();
    await shown(page, '[data-testid=bible-chapter] [data-v="6"]').waitFor({ timeout: 30_000 }); await page.waitForTimeout(900);
    await page.goBack(); await expect(own).toContainText(T['reading.stopped']); await shot(page, 'bible-book-continue', l); await axeRest(page, '[data-testid=bm-start]');
    await page.goBack(); await expect(block).toContainText(T['reading.continue']); await expect(own).toBeVisible();
    await expect(shown(page, '[data-testid=bm-start-all]')).toHaveCount(0);
    await shot(page, 'bible-continue-place', l);
    await seedBookmarks(page); await expect(rows).toHaveCount(3); await expect(own).toBeVisible();
    await expect(shown(page, '[data-testid=bm-start-all]')).toHaveText(T['bookmarks.link']);
    expect(await brokenWords(page, '[data-testid=bm-start]')).toEqual([]);
    await shot(page, 'bible-continue', l); await axeRest(page, '[data-testid=bm-start]');
    await inApp(page, '/bible/mk'); await expect(page.locator('[data-book=Mk] [data-testid=bible-ch-16]')).toBeVisible(); await expect(page.locator('[data-book=Mk] [data-testid=bm-start]')).toHaveCount(0);
    await inApp(page, '/bible/mt/11'); await shown(page, '[data-testid=bible-chapter] [data-v="6"]').waitFor({ timeout: 30_000 }); await page.waitForTimeout(900);
    await inApp(page, '/bible'); await expect(page.locator('[data-testid=bible-books] [data-testid=bm-srow]')).toHaveCount(3); await expect(page.locator('[data-testid=bible-books] [data-testid=bible-continue-open]')).toHaveCount(0); // «Євангеліє» stands at Мф. 11
  });
});

// ---- T4 (A-275, A-277). RED on v1.0.24: `r=37-22:8` = no block, no mark, verse 1; no button at a reading's end.
const LK = '/bible/lk/21?r=37-22:8';
const verseTexts = (p: Page, book = 'Lk', ch = 21) => p.evaluate((css) => [...document.querySelectorAll<HTMLElement>(`${css} [data-v]`)].map((e) => `${e.dataset.ch}:${e.dataset.v}`), chapterOf(book, ch));
const chapterOf = (book: string, ch: number) => `[data-testid=bible-chapter][data-book=${book}][data-ch="${ch}"]`; // a synthetic address leaves the page before unhidden
const reader = (p: Page, v: unknown) => p.addInitScript((x) => localStorage.setItem('CapacitorStorage.reader.v1', JSON.stringify(x)), v);
for (const l of LOOKS) test.describe(`T4 A-275 A-277 a reading over two chapters, ${l.name}`, () => {
  test.use(use(l));
  test('only: 21:37 - 22:8 under «Глава 22»; the whole: both chapters, the reading marked; the button at the end opens the rest and nothing jumps', async ({ page }) => {
    await bigText(page, l.font);
    await page.goto(LK); await shown(page, '[data-testid="rv-22:8"]').waitFor({ timeout: 30_000 });
    await expect(shown(page, '[data-testid=rd-reading]')).toContainText('Лк. 21:37-22:8');
    expect(await verseTexts(page)).toEqual(['21:37', '21:38', ...Array.from({ length: 8 }, (_, i) => `22:${i + 1}`)]);
    await expect(page.locator(PAGE).getByRole('heading', { level: 2, name: 'Глава 22' })).toBeVisible();
    await shot(page, 'reading-two-chapters', l); await axeRest(page, '[data-testid=bible-chapter]');
    expect(await brokenWords(page, '.rd-ch')).toEqual([]);
    const more = shown(page, '[data-testid=rd-more]');
    await expect(more).toContainText(T['reading.continue']); await expect(more).toContainText('Лк. 22:9-71');
    await expect(shown(page, '[data-testid=bm-end]')).toHaveCount(0);
    await more.scrollIntoViewIfNeeded(); await page.waitForTimeout(800); await shot(page, 'reading-end', l); await axeRest(page, '[data-testid=rd-more]');
    const y = () => shown(page, '[data-testid="rv-22:8"]').evaluate((e) => e.getBoundingClientRect().top);
    const was = await y(); await more.click();
    await shown(page, '[data-testid="rv-22:9"]').waitFor(); expect(Math.abs(await y() - was), 'the last verse stays').toBeLessThanOrEqual(1.5);
    await page.waitForTimeout(700); expect(Math.abs(await y() - was), 'and later too').toBeLessThanOrEqual(1.5);
    expect((await verseTexts(page)).length).toBe(38 + 71);
    await expect(shown(page, '[data-testid=rd-reading-whole]')).toHaveAttribute('aria-checked', 'true');
    expect(await page.locator(`${PAGE} .rv--hl`).evaluateAll((es) => es.map((e) => `${(e as HTMLElement).dataset.ch}:${(e as HTMLElement).dataset.v}`))).toEqual(['21:37', '21:38', ...Array.from({ length: 8 }, (_, i) => `22:${i + 1}`)]);
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).closest('[data-v]')?.getAttribute('data-v'))).toBe('9');
    await shot(page, 'reading-more-open', l);
    // the kept setting is still «only»: the next reading opens so
    await inApp(page, '/bible/mt/5?r=42-48'); const mt = page.locator(chapterOf('Mt', 5)); await mt.locator('[data-testid=rv-48]').waitFor(); expect(await verseTexts(page, 'Mt', 5)).toHaveLength(7);
    await expect(mt.locator('[data-testid=rd-more]')).toContainText('Мф. 6'); await mt.locator('[data-testid=rd-more]').click(); await expect(page).toHaveURL(/\/bible\/mt\/6$/);
  });
});
test.describe('T4 A-275 the second chapter keeps its address', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  test('several parts and chapters far apart; the arrows from the first back, from the last on; a bad reference = the plain chapter', async ({ page }) => {
    await page.goto('/bible/mt/10?r=32-33,37-38,19:27-30'); await shown(page, '[data-testid="rv-19:30"]').waitFor({ timeout: 30_000 });
    expect(await verseTexts(page, 'Mt', 10)).toEqual(['10:32', '10:33', '10:37', '10:38', '19:27', '19:28', '19:29', '19:30']);
    await expect(shown(page, '[data-testid=rd-prev2]')).toContainText('Мф. 9'); await expect(shown(page, '[data-testid=rd-next2]')).toContainText('Мф. 20');
    await shown(page, '[data-testid=rd-reading-whole]').click(); await expect.poll(async () => new Set((await verseTexts(page, 'Mt', 10)).map((x) => x.split(':')[0]))).toEqual(new Set(['10', '19']));
    await inApp(page, '/bible/lk/10?r=38-42,11:27-28'); await shown(page, '[data-testid="rv-11:28"]').waitFor(); await expect(page.locator(chapterOf('Lk', 10)).getByTestId('rd-reading')).toContainText('Лк. 10:38-42,11:27-28');
    await inApp(page, '/bible/mt/6?r=9-3'); await page.locator(`${chapterOf('Mt', 6)} [data-testid=rv-1]`).waitFor(); await expect(page.locator(chapterOf('Mt', 6)).getByTestId('rd-reading')).toHaveCount(0);
  });
  test('a ribbon, a quote, a picked verse and the place in the SECOND chapter: Лк. 22', async ({ page }) => {
    await page.goto(LK); await shown(page, '[data-testid="rv-22:3"]').waitFor({ timeout: 30_000 });
    await shown(page, '[data-testid="rd-n-22:3"]').click(); await expect(page.getByTestId('qpick-head')).toContainText('Лк. 22:3');
    await shown(page, '[data-testid="rd-n-21:38"], [data-testid="rd-n-38"]').click(); await expect(page.getByTestId('qpick-head')).toContainText('Лк. 21:38'); // another chapter = anew
    await shown(page, '[data-testid="rd-n-22:3"]').click(); await page.getByTestId('qpick-mark').click();
    const sheet = page.locator('ion-modal').filter({ hasText: 'Лк. 22:3' }); await expect(sheet).toBeVisible(); await androidBack(page); await expect(sheet).toHaveCount(0);
    await shown(page, '[data-testid="rd-n-22:5"]').click(); await page.getByTestId('qpick-add').click();
    await expect(shown(page, '[data-testid="q-mark-22:5"]')).toBeVisible({ timeout: 8000 });
    await expect(shown(page, '[data-testid="q-mark-5"]')).toHaveCount(0);
  });
  test('two texts, by verse and run on: whole on both sides', async ({ page }) => {
    await reader(page, { text: 'uk', second: 'ru' }); await page.goto(LK); await shown(page, '[data-testid="rv2-22:8"]').waitFor({ timeout: 30_000 });
    await expect(shown(page, '[data-testid="rv2-22:1"]')).toContainText('праздник опресноков'); await expect(shown(page, '[data-testid="rv-22:1"]')).toContainText(/опрісноків/i);
    await expect(shown(page, '[data-testid=rd-more]')).toBeVisible();
  });
});

// ---- T5 (A-276, A-284). RED on v1.0.24: the ✕ outside the field's box, two closing buttons in three sheets.
const box = async (p: Page, sel: string) => (await shown(p, sel).boundingBox())!;
const inside = (a: { x: number; y: number; width: number; height: number }, b: typeof a) => a.x >= b.x - 1 && a.y >= b.y - 3 && a.x + a.width <= b.x + b.width + 1 && a.y + a.height <= b.y + b.height + 3;
for (const l of LOOKS) test.describe(`T5 A-276 A-284, ${l.name}`, () => {
  test.use(use(l));
  test('the ✕ stands inside the field: publications and the find in a chapter; the words never under it', async ({ page }) => {
    await bigText(page, l.font);
    await page.goto('/articles'); await shown(page, '[data-testid=search-open]').click();
    const X = '[data-testid=search-close]', F = '[data-testid=articles-search] .searchbar-input-container', I = '[data-testid=articles-search] input';
    await expect(shown(page, X)).toBeVisible(); await page.waitForTimeout(400);
    let x = await box(page, X); expect(inside(x, await box(page, F)), 'inside').toBe(true); expect(Math.min(x.width, x.height)).toBeGreaterThanOrEqual(44);
    expect((await box(page, '[data-testid=sort-open]')).x, 'the sort after it').toBeGreaterThanOrEqual(x.x + x.width - 1);
    await shown(page, I).fill('послушание монаха и довге слово ще довше'); await page.waitForTimeout(300);
    const wordsEnd = await shown(page, I).evaluate((e) => e.getBoundingClientRect().right - parseFloat(getComputedStyle(e).paddingRight));
    expect(wordsEnd, 'words end before the cross').toBeLessThanOrEqual(x.x + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await shot(page, 'search-cross-articles', l); await axeRest(page, 'ion-header');
    await shown(page, X).click(); await expect(shown(page, '[data-testid=search-open]')).toBeVisible(); // one tap clears and folds
    await page.goto('/bible/lk/20'); await shown(page, '[data-testid=rv-9]').waitFor(); await shown(page, '[data-testid=rd-find-open]').click();
    await shown(page, '[data-testid=find-field]').fill('виноград'); await expect(shown(page, '[data-testid=find-count]')).not.toHaveText('', { timeout: 10_000 });
    x = await box(page, '[data-testid=find-close]'); expect(inside(x, await box(page, '.rd-find__box')), 'inside').toBe(true); expect(Math.min(x.width, x.height)).toBeGreaterThanOrEqual(44);
    expect((await box(page, '[data-testid=find-count]')).x).toBeLessThan(x.x); expect((await box(page, '[data-testid=find-prev]')).x).toBeGreaterThanOrEqual(x.x + x.width - 1);
    expect((await box(page, '[data-testid=find-field]')).width, 'room for the words').toBeGreaterThan(40);
    await shot(page, 'search-cross-chapter', l); await axeRest(page, '[data-testid=rd-find]');
    await shown(page, '[data-testid=find-close]').click(); await expect(shown(page, '[data-testid=rd-line]')).toBeVisible();
  });
  test('one closing word: the panel, a place, the help of quotes; the last row clears the edge', async ({ page }) => {
    await bigText(page, l.font);
    const one = async (id: string, word: string) => {
      const s = page.locator(`ion-modal[data-testid="${id}"]`); await expect(s).toBeVisible(); await page.waitForTimeout(500);
      await expect(s.getByRole('button', { name: word, exact: true })).toHaveCount(1);
      await s.locator('.form-sheet__scroll').evaluate((e) => { e.scrollTop = e.scrollHeight; }); await page.waitForTimeout(200);
      const gap = await s.locator('.form-sheet__scroll').evaluate((e) => { const k = [...e.children].at(-1)!; return e.getBoundingClientRect().bottom - k.getBoundingClientRect().bottom; });
      expect(gap, 'the end keeps its 16 px').toBeGreaterThanOrEqual(15);
      await shot(page, `one-done-${id}`, l); await axeRest(page, `[data-testid="${id}"]`);
      await s.getByRole('button', { name: word, exact: true }).click(); await expect(s).toBeHidden();
    };
    await page.goto('/bible/lk/20'); await shown(page, '[data-testid=rv-9]').waitFor(); await shown(page, '[data-testid=rd-settings]').click(); await one('reader-panel', T['chron.done']);
    await page.goto('/more/quotes'); await shown(page, '[data-testid=quotes-menu]').click(); await page.getByRole('button', { name: T['quotes.m_help'] }).click(); await one('quotes-help', T['common.close']);
    await page.goto('/articles'); await shown(page, '[data-testid=kind-tab-news]').click(); await shown(page, '[data-testid=news-chip-eparchy]').click(); await one('news-eparchy', T['common.close']);
  });
});

// ---- T6 (A-278). RED on v1.0.24: the icon = the system picker, «Весь календар» and the card = «День», the bracket at the week, Back leaves the calendar.
const NOV2 = new Date('2026-11-02T07:00:00Z'), DEC13 = new Date('2026-12-13T07:00:00Z');
const V = (p: Page, view: 'day' | 'month' | 'year') => shown(p, `[data-testid=cal-${view}-view]`);
for (const l of LOOKS) test.describe(`T6 A-278 the calendar, ${l.name}`, () => {
  test.use(use(l));
  test('the block: the icon beside the date line, nothing overlaps; the way back; the icon and «Весь календар» = the month with the shown day filled', async ({ page }) => {
    await page.clock.setFixedTime(NOV2); await bigText(page, l.font); await page.goto('/home');
    const cal = shown(page, '[data-testid=calendar]'); await expect(cal.getByTestId('cal-heading')).toBeVisible({ timeout: 30_000 });
    await cal.getByTestId('cal-day-prev').click(); await expect(cal).toHaveAttribute('data-date', '2026-11-01');
    const back = cal.getByTestId('cal-day-today'); await expect(back).toHaveText(T['calendar.to_day']);
    const f = await cal.evaluate((c) => { const r = (s: string) => c.querySelector(s)!.getBoundingClientRect(); const mid = (b: DOMRect) => b.top + b.height / 2;
      const [open, line, prev, next, bk, wk, hd] = ['[data-testid=cal-open]', '.cal-hd__date > span', '.cal-hd__prev', '.cal-hd__next', '.cal-back', '.cal-hd__week', '.cal-hd'].map(r);
      const lh = parseFloat(getComputedStyle(c.querySelector('.cal-hd__date')!).lineHeight);
      return { mid: Math.abs(mid(open) - line.top - lh / 2), /* its first line: at 320 px, 200 % the date itself takes two */ gap: next.top - open.bottom, size: [open.width, open.height, bk.height], order: prev.bottom <= bk.top + 1 && bk.bottom <= wk.top + 1, full: Math.round(hd.width - wk.width), wide: document.documentElement.scrollWidth - innerWidth }; });
    expect(f.mid, 'the icon level with the date line').toBeLessThanOrEqual(1.5); expect(f.gap, 'the icon and the arrow').toBeGreaterThanOrEqual(0);
    expect(Math.min(...f.size)).toBeGreaterThanOrEqual(44); expect([f.order, f.full, f.wide]).toEqual([true, 0, 0]);
    await cal.evaluate((e) => e.scrollIntoView()); await shot(page, 'cal-block-away', l); await axeRest(page, '[data-testid=calendar]');
    await cal.getByTestId('cal-open').click();
    await expect(V(page, 'month')).toHaveAttribute('data-ym', '2026-11'); await expect(V(page, 'month').locator('.cal-grid__day--chosen')).toHaveAttribute('data-testid', 'cal-cell-2026-11-01');
    await expect(V(page, 'month').locator('.cal-grid__day--today')).toHaveAttribute('data-testid', 'cal-cell-2026-11-02');
    const g = await V(page, 'month').evaluate((e) => { const b = [...e.querySelectorAll('.cal-grid__day')].map((x) => x.getBoundingClientRect()); return { out: b.filter((x) => x.right > innerWidth).length, cols: new Set(b.map((x) => Math.round(x.left))).size, h: Math.round(Math.min(...b.map((x) => x.height))) }; });
    expect([g.out, g.cols], 'seven straight columns inside the screen').toEqual([0, 7]); expect(g.h).toBeGreaterThanOrEqual(44);
    await page.waitForTimeout(500); await shot(page, 'cal-month', l); await axeRest(page, '[data-testid=cal-month-view]');
    await V(page, 'month').getByTestId('cal-page-month-prev').click(); await expect(V(page, 'month').getByTestId('cal-page-month-today')).toHaveText(T['calendar.to_month']);
    await page.goBack(); await expect(page).toHaveURL(/\/home$/);
    await back.click(); await expect(cal).toHaveAttribute('data-date', '2026-11-02'); await expect(back).toHaveCount(0);
    await cal.getByTestId('calendar-full').click(); await expect(V(page, 'month').locator('.cal-grid__day--chosen')).toHaveAttribute('data-testid', 'cal-cell-2026-11-02');
  });
});
test.describe('T6 A-278 the page', () => {
  test.use({ viewport: { width: 360, height: 740 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  test('month -> a day -> three days on -> Back = the month at its place -> Back = out; the same day from its own month', async ({ page }) => {
    await page.clock.setFixedTime(DEC13); await page.goto('/home'); await shown(page, '[data-testid=calendar-full]').click();
    await shown(page, '[data-testid=cal-row-2026-12-14]').waitFor(); await shown(page, '[data-testid=cal-row-2026-12-28]').scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    const top = () => page.evaluate(async () => (await (document.querySelector('.ion-page:not(.ion-page-hidden) ion-content.calpage') as HTMLIonContentElement).getScrollElement()).scrollTop);
    const was = await top(); expect(was).toBeGreaterThan(300);
    await shown(page, '[data-testid=cal-row-2026-12-28]').click(); await expect(V(page, 'day')).toBeVisible();
    for (let i = 0; i < 3; i++) await V(page, 'day').getByTestId('cal-page-day-next').click();
    await page.waitForTimeout(500); await page.goBack(); await expect(V(page, 'month')).toHaveAttribute('data-ym', '2026-12'); await page.waitForTimeout(400); expect(Math.abs(await top() - was)).toBeLessThanOrEqual(2);
    await page.goBack(); await expect(page).toHaveURL(/\/home$/);
    await page.goto('/calendar/2026-12-14'); await V(page, 'day').getByTestId('cal-open').click(); await shown(page, '[data-testid=cal-cell-2026-12-14]').click();
    await expect(V(page, 'day')).toHaveAttribute('data-date', '2026-12-14'); await page.goBack(); await expect(V(page, 'month')).toHaveAttribute('data-ym', '2026-12');
  });
  test('the bracket of the readings above them, not at the week; the year -> a month -> Back; «Інші розділи» = the month; no block on «Трансляції»', async ({ page }) => {
    await page.clock.setFixedTime(DEC13); await page.goto('/calendar/2026-12-14');
    const d = V(page, 'day'); await expect(d.getByTestId('cal-heading')).toHaveText('Седмиця 29-та після П’ятидесятниці', { timeout: 30_000 });
    await expect(d.getByTestId('cal-week-note')).toHaveText('Рядові Євангельські читання 28-ї седмиці');
    expect(await d.evaluate((e) => { const n = e.querySelector('[data-testid=cal-week-note]')!.getBoundingClientRect(), r = e.querySelector('.cal-rw__row')!.getBoundingClientRect(); return n.bottom <= r.top + 1 && r.top - n.bottom < 12; })).toBe(true);
    await page.screenshot({ path: `${OUT}cal-day-note__phone.png` }); await axeRest(page, '[data-testid=cal-day-view]');
    await page.goto('/calendar/2026'); await shown(page, '[data-testid=cal-tile-2026-11]').click(); await expect(V(page, 'month')).toHaveAttribute('data-ym', '2026-11'); await page.goBack(); await expect(V(page, 'year')).toBeVisible();
    await page.goto('/home'); await shown(page, '[data-testid=home-sections]').click(); await page.getByTestId('section-calendar').click(); await expect(V(page, 'month')).toHaveAttribute('data-ym', '2026-12');
    await page.goto('/streams'); await shown(page, 'ion-list').first().waitFor(); await page.waitForTimeout(800); await expect(page.locator(PAGE).getByTestId('calendar')).toHaveCount(0);
  });
  for (const [w, lang] of [[320, 'uk'], [360, 'ru'], [390, 'en']] as const) test(`22.12.2026: the week in one line, ${w} px, ${lang}`, async ({ page }) => {
    // the day's own answer is not in the fixtures: the line is the site's (weeks 2025-2027), the rest of the day = 14.12
    const html = { uk: 'Седмиця 30-та після П’ятидесятниці.', ru: 'Седмица 30-я по Пятидесятнице.', en: 'Week 30 after Pentecost.' }[lang];
    await page.route(/fixtures\/calendar\.json/, async (r) => { const j = await (await r.fetch()).json(); const d = j['day|2026-12-14|uk']; j[`day|2026-12-22|${lang}`] = { ...d, date: '2026-12-22', lang, week: { html, lang } }; await r.fulfill({ json: j }); });
    await page.setViewportSize({ width: w, height: 740 }); await page.clock.setFixedTime(DEC13); await page.addInitScript((x) => localStorage.setItem('CapacitorStorage.settings', JSON.stringify({ lang: x })), lang);
    await page.goto('/calendar/2026-12-22'); const h = V(page, 'day').getByTestId('cal-heading'); await expect(h).toHaveText(html.slice(0, -1), { timeout: 30_000 });
    expect(await h.evaluate((e) => e.getBoundingClientRect().height)).toBeLessThan(30);
  });
});

// ---- T7 (A-282, A-288). RED on v1.0.24: the bar with the map, no section marked, the Scripture plate, the count of visited, «Моє».
const marked = (p: Page) => p.evaluate(() => [...document.querySelectorAll('ion-tab-button')].filter((b) => b.classList.contains('tab-selected')).map((b) => b.getAttribute('tab')).join());
for (const l of LOOKS) test.describe(`T7 A-282 the bar, the tiles, the map, ${l.name}`, () => {
  test.use(use(l));
  test('Home: the four in the bar\'s order, the map after the calendar, no Scripture plate; the strip; «Інші розділи»; «Особисте»', async ({ page }) => {
    await page.clock.setFixedTime(NOV2); await bigText(page, l.font); await page.goto('/home');
    await onShown(page, 'home-map').waitFor({ timeout: 30_000 }); await expect(onShown(page, 'cal-heading')).toBeVisible({ timeout: 30_000 });
    const h = await page.evaluate(() => { const pg = document.querySelector('.ion-page:not(.ion-page-hidden) .home') ?? document; const box = (s: string) => pg.querySelector(s)!.getBoundingClientRect();
      const labels = [...document.querySelectorAll('ion-tab-button ion-label')] as HTMLElement[];
      return { tiles: [...pg.querySelectorAll('[data-testid=tiles] .tile')].map((x) => x.textContent!.trim()), bar: labels.map((x) => x.textContent!.trim()), whole: labels.every((x) => x.scrollWidth <= x.clientWidth + 1),
        gap: Math.round(box('[data-testid=home-map]').top - box('[data-testid=calendar]').bottom), plate: pg.querySelectorAll('[data-testid^="home-scr"]').length, wide: document.documentElement.scrollWidth - innerWidth }; });
    expect(h.bar).toEqual([T['tabs.articles'], T['tabs.monasteries'], T['tabs.streams'], T['tabs.scripture'], T['tabs.more']]); expect(h.tiles).toEqual(h.bar.slice(0, 4));
    expect([h.whole, h.plate, h.wide]).toEqual([true, 0, 0]); expect(h.gap).toBeGreaterThanOrEqual(0); expect(h.gap).toBeLessThanOrEqual(24);
    expect(await marked(page)).toBe(''); await page.waitForTimeout(500); await shot(page, 'home-1025', l); await axeRest(page, '[data-testid=home-map]'); await axe0(page, 'ion-tab-bar');
    const lab = () => page.evaluate(() => [...document.querySelectorAll('ion-tab-button ion-label')].map((x) => Math.round(x.getBoundingClientRect().top)).join());
    const before = await lab(); await page.locator('ion-tab-button[tab=monasteries]').click(); await onShown(page, 'map-open').waitFor();
    await expect.poll(() => marked(page)).toBe('monasteries'); expect(await lab(), 'no label jumps').toBe(before);
    const s = await page.evaluate(() => { const r = [...document.querySelectorAll('[data-testid=filters-row]')].find((e) => e.getClientRects().length)!; const b = [...r.querySelectorAll('ion-button')].map((x) => x.getBoundingClientRect());
      const st = getComputedStyle(r.querySelector('.btn-map')!), n = r.querySelector('[data-testid=count]')!.getBoundingClientRect(); return { n: r.querySelector('[data-testid=count]')!.textContent, gap: b[1].left - b[0].right, one: Math.abs(b[0].top - b[1].top), right: innerWidth - b[1].right, line: b[0].top < n.bottom, bg: st.getPropertyValue('--background').trim(), h: Math.round(r.getBoundingClientRect().height) }; });
    expect(s.n).toMatch(/^\d+ обител\S+$/); expect(s.gap).toBeGreaterThanOrEqual(8); expect(s.one).toBeLessThan(1); expect(s.right).toBeGreaterThanOrEqual(8); if (!l.font) expect(s.line, 'one line').toBe(true); expect(s.h).toBeLessThanOrEqual(90);
    await page.waitForTimeout(400); await shot(page, 'monasteries-strip', l); await axeRest(page, '[data-testid=filters-row]');
    await page.locator('ion-tab-button[tab=more]').click(); await expect(onShown(page, 'more-list').getByText('Особисте')).toBeVisible(); await expect(page.locator(PAGE).getByRole('heading', { level: 2, name: 'Особисте' })).toBeVisible();
    await page.waitForTimeout(400); await shot(page, 'more-1025', l);
    await onShown(page, 'more-sections').click(); await expect(page.locator(`${PAGE} .section-card:visible`).first()).toBeVisible();
    expect((await page.locator(`${PAGE} .section-card`).evaluateAll((e) => e.map((x) => x.getAttribute('data-testid')!.slice(8)))).slice(0, 4)).toEqual(['calendar', 'map', 'eparchies', 'chronicle']);
    expect(await marked(page)).toBe('more'); await page.waitForTimeout(400); await shot(page, 'sections-1025', l); await axeRest(page, PAGE);
  });
});
test.describe('T7 A-282 the ways', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  const back = async (p: Page) => { await settled(p); await onShown(p, 'back').click(); };
  test('the map from Home, the strip, «Інші розділи»: Back = there; an eparchy in the filter = its houses; the mark on every section, none on the map', async ({ page }) => {
    await page.goto('/home'); const ready = () => expect(onShown(page, 'map')).toHaveAttribute('data-ready', '1', { timeout: 30_000 });
    await onShown(page, 'home-map').click(); await ready(); await expect(onShown(page, 'page-title')).toHaveText(T['map.full']); expect(await marked(page)).toBe('');
    await page.waitForTimeout(500); await back(page); await expect(page).toHaveURL(/\/home$/); await page.waitForTimeout(500);
    for (const [k, to] of [['articles', '/articles'], ['monasteries', '/monasteries'], ['streams', '/streams'], ['scripture', '/bible'], ['more', '/more']]) {
      await page.locator(`ion-tab-button[tab=${k}]`).click(); await expect(page).toHaveURL(new RegExp(`${to}$`)); await expect.poll(() => marked(page)).toBe(k);
      expect(await page.locator(`ion-tab-button[tab=${k}]`).evaluate((b) => (b.shadowRoot?.querySelector('[aria-selected]') ?? b).getAttribute('aria-selected')), 'said «вибрано»').toBe('true');
    }
    await onShown(page, 'more-sections').click(); await page.getByTestId('section-map').click(); await ready(); await page.waitForTimeout(500); await back(page); await expect(page).toHaveURL(/\/more\/sections$/);
    await page.locator('ion-tab-button[tab=monasteries]').click(); await onShown(page, 'map-open').click(); await ready(); await page.waitForTimeout(500); await back(page); await expect(page).toHaveURL(/\/monasteries$/);
    await onShown(page, 'filters-open').click(); await page.getByTestId('filter-list').locator('ion-select').nth(3).click(); // «Єпархія»
    await page.locator('ion-action-sheet button').filter({ hasText: 'Київська' }).first().click(); await page.getByTestId('filters-apply').click(); await expect(onShown(page, 'chip-eparchy_id')).toBeVisible();
    await onShown(page, 'map-open').click(); await expect(page).toHaveURL(/\/map\?eparchy=\d+$/); await ready();
    await page.goto('/bible/mt/10'); await onShown(page, 'bible-chapter').waitFor({ timeout: 30_000 }); expect(await marked(page), 'a chapter = «Писання»').toBe('scripture');
  });
  test('«Писання» = a tab: Back = «Головна»; «Усі книги ›» from a book: Back = the book', async ({ page }) => {
    await page.goto('/articles'); await page.locator('ion-tab-button[tab=scripture]').click(); await onShown(page, 'bible-books').waitFor(); await page.waitForTimeout(500);
    await back(page); await expect(page).toHaveURL(/\/home$/); await page.waitForTimeout(500);
    await page.locator('ion-tab-button[tab=scripture]').click(); await onShown(page, 'bible-book-mt').click(); await onShown(page, 'all-books').click(); await expect(page).toHaveURL(/\/bible$/); await page.waitForTimeout(500);
    await back(page); await expect(page).toHaveURL(/\/bible\/mt$/);
  });
  test('the map opened and left 20 times (Ionic keeps the page and its canvas): one canvas each time, ready, no page error', async ({ page }) => {
    test.setTimeout(120_000); const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('/home'); const ms: number[] = [];
    for (let i = 0; i < 20; i++) { await onShown(page, 'home-map').waitFor();
      const t0 = Date.now(); await onShown(page, 'home-map').click(); await expect(onShown(page, 'map')).toHaveAttribute('data-ready', '1', { timeout: 30_000 }); ms.push(Date.now() - t0);
      expect(await page.locator('canvas.maplibregl-canvas').count(), `canvases, time ${i + 1}`).toBe(1); await page.waitForTimeout(350); await back(page); await expect(page).toHaveURL(/\/home$/); await page.waitForTimeout(350);
    }
    expect(errors).toEqual([]); console.log('map ready, ms:', ms.join(' '));
  });  // the page of a lazy screen came after the tap on the bar and stayed drawn over that section (1.0.24: the same from the tile «Карта»)
  for (const ms of [0, 60, 120, 200]) test(`the first map, a section tapped ${ms} ms later: that section is on the screen`, async ({ page }) => {
    await page.goto('/home'); await onShown(page, 'home-map').waitFor(); await page.waitForTimeout(1200);
    await onShown(page, 'home-map').click(); await page.waitForTimeout(ms); await page.locator('ion-tab-button[tab=streams]').click(); await page.waitForTimeout(1200);
    expect(await page.evaluate(() => document.elementFromPoint(195, 400)!.closest('.ion-page')!.querySelector('ion-toolbar')!.getAttribute('aria-label'))).toBe(T['streams.title']);
  });
});

// ---- T8 (A-279, A-280). RED on v1.0.24: the frame stood on «но в», «Христос» = 3 places, a phrase stopped at its comma, «Я — монах» never found.
test.describe('T8 the searches', () => {
  const VIEWS = [{ name: 'phone', w: 390, h: 844, font: 100, app: 'light', ground: 'white' }, { name: 'phone-dark', w: 390, h: 844, font: 100, app: 'dark', ground: 'dark' },
    { name: 'phone-sepia', w: 390, h: 844, font: 100, app: 'light', ground: 'sepia' }, { name: '320-font200', w: 320, h: 640, font: 200, app: 'light', ground: 'white' }] as const;
  /** the lit places of the open chapter: their words without marks and signs */
  const litWords = (p: Page) => p.evaluate(() => { const by = new Map<string, string>();
    document.querySelectorAll<HTMLElement>('.ion-page:not(.ion-page-hidden) [data-testid=bible-chapter] mark.f-hit').forEach((e) => by.set(e.dataset.stop!, (by.get(e.dataset.stop!) ?? '') + e.textContent));
    return [...by.values()]; });
  for (const vp of VIEWS) test.describe(vp.name, () => {
    test.use({ viewport: { width: vp.w, height: vp.h }, colorScheme: vp.app, userAgent: ANDROID_UA, locale: 'ru-RU' });
    test('Hebrews 13, Church Slavonic + Russian: «Вам» 7 whole words, «Христос» 6', async ({ page }) => {
      await keep(page, 'reader.v1', { text: 'cs', second: 'ru', ground: vp.ground });
      await page.addInitScript((f) => document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = `html { font-size: ${f}% !important; }`; document.head.append(st); }), vp.font);
      await page.goto('/bible/hebr/13');
      await shown(page, '[data-testid=bible-chapter] [data-v="3"]').waitFor({ timeout: 30_000 });
      await shown(page, '[data-testid=rd-find-open]').click();
      const count = shown(page, '[data-testid=find-count]');
      await shown(page, '[data-testid=find-field]').fill('«Вам»'); await expect(count).toHaveText('1 из 7', { timeout: 15_000 });
      const w = await litWords(page); expect([w.filter((x) => x === 'ва\u0301мъ').length, w.filter((x) => x === 'вам').length, w.length]).toEqual([4, 3, 7]);
      for (let i = 0; i < 2; i++) await shown(page, '[data-testid=find-next]').click();
      await expect(count).toHaveText('3 из 7'); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}find-cs-vam__${vp.name}.png` });
      await shown(page, '[data-testid=find-field]').fill('Христос'); await expect(count).toHaveText('1 из 6', { timeout: 15_000 });
      await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}find-cs-christ__${vp.name}.png` });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      await axe0(page, '[data-testid=bible-chapter]');
      await shown(page, '[data-testid=find-field]').fill('«покорны ибо»'); await expect(count).toHaveText('1 из 1', { timeout: 15_000 });
      expect(await litWords(page)).toEqual(['покорны, ибо']);
    });
  });
  test.describe('uk', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: ANDROID_UA, locale: 'uk-UA' });
  test('publications: words over a sign = one lit place; signs alone = the whole list', async ({ page }) => {
    await page.goto('/articles?kind=all'); await onShown(page, 'kind-tab-all').click(); const list = onShown(page, 'articles');
    const rows = list.locator('[data-testid^="arow-"]'); await expect.poll(() => rows.count()).toBeGreaterThan(4); const all = await rows.count();
    await onShown(page, 'search-open').click(); const box = onShown(page, 'articles-search').locator('input');
    await box.fill('—'); await page.waitForTimeout(900); await expect(rows).toHaveCount(all); await expect(list.locator('mark')).toHaveCount(0);
    await box.fill('єпархії але не забрав'); await expect(list.locator('mark').first()).toHaveText('єпархії, але не забрав', { timeout: 10_000 });
    await expect(list.locator('mark')).toHaveCount(1); await page.screenshot({ path: `${OUT}articles-sign__phone.png` });
    await box.fill('Олексі\u0301я Карпаторуського'); await expect(list.locator('mark').first()).toHaveText('Олексія Карпаторуського', { timeout: 10_000 });
  });
  test('«Мої цитати»: a sign between the words, the stress mark, signs alone', async ({ page }) => {
    await page.goto('/bible/mt/5'); const v = onShown(page, 'bible-chapter'); await v.getByTestId('rd-n-3').click({ timeout: 30_000 }); await page.getByTestId('qpick-add').click();
    await expect(page.getByTestId('qpick')).toHaveCount(0); await inApp(page, '/more/quotes');
    const rows = onShown(page, 'quotes-list').locator('[data-testid^="qrow-"]'); await expect(rows).toHaveCount(1); const box = onShown(page, 'quotes-search').locator('input');
    const words = (await rows.locator('.qrow__text').textContent())!; const m = /([\p{L}\u0301]+)[^\p{L}\u0301]*[,;:—][^\p{L}]*([\p{L}\u0301]+)/u.exec(words)!; expect(m, words).toBeTruthy();
    await box.fill(`${m[1]} ${m[2]}`); await page.waitForTimeout(200); await expect(rows).toHaveCount(1);
    await box.fill('« — »'); await page.waitForTimeout(200); await expect(rows).toHaveCount(1);
    await box.fill('верблюд'); await expect(rows).toHaveCount(0);
  });
  });
});
