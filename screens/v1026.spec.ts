import { test, expect, type Locator, type Page } from '@playwright/test';
import { onShown } from './settle';
import { fakeSpeech, KYIV } from './shared';
import { androidBack, axeRest, bigText, commentsOn, cutIn, cutWords, I18N, keep, LOOKS, openCount, PAGE, seedBookmarks, shot, shown, use } from './help';

/**
 * cloud_54 - the 1.0.26 screens (A-306 ... A-316): what the browser can prove; the native halves are the device walks (emu_1026.sh, emu_place.sh,
 * ios_sim_tour.sh). One file for the version, each block names its item; each was RED on v1.0.25 first (JOURNAL).
 */
const T = I18N.uk;
const cards = (p: Page) => p.locator(`${PAGE} [data-testid=bm-card]`);
/** a finger on a sheet's head (its title - never a button) pulled `dy` px down in `ms`, then let go */
const pull = async (p: Page, from: Locator, dy: number, ms: number) => {
  await p.waitForTimeout(350); // a sheet still on its way back is not measured
  const b = (await from.boundingBox())!; const x = b.x + Math.min(30, b.width / 2), y = b.y + b.height / 2, n = ms < 100 ? 3 : 12;
  await p.evaluate(() => getSelection()?.removeAllRanges()); // the mouse's own habit (a selection is dragged as a thing), a finger has none
  await p.mouse.move(x, y); await p.mouse.down();
  for (let i = 1; i <= n; i++) { await p.mouse.move(x, y + (dy * i) / n); await p.waitForTimeout(ms / n); }
  await p.mouse.up();
};
const inView = async (p: Page, e: Locator) => { const b = (await e.boundingBox())!, v = p.viewportSize()!; return b.y >= 0 && b.y + b.height <= v.height && b.x >= 0 && b.x + b.width <= v.width; };
const gone = (p: Page) => expect.poll(() => openCount(p)).toBe(0);

// ---- T1 (A-313): «Скасувати» at the foot of the sheets whose head word saves. RED on v1.0.25: no such button.
const openBm = async (p: Page) => { await p.goto('/more/bookmarks'); await shown(p, '[data-testid=bm-page]').waitFor({ timeout: 30_000 }); await seedBookmarks(p, 'uk'); await expect(cards(p)).toHaveCount(3); };
for (const l of LOOKS) test.describe(`T1 A-313 the foot, ${l.name}`, () => {
  test.use(use(l));
  test('new, settings, the Optina rule: «Скасувати» whole and in view, nothing is saved', async ({ page }) => {
    await bigText(page, l.font);
    await openBm(page);
    for (const [name, open, id] of [['new', '[data-testid=bm-page-add]', 'bm-new'], ['edit', '[data-testid=bm-dots]', 'bm-edit'], ['optina', '[data-testid=bm-optina-pick]', 'bm-opt']] as const) {
      await shown(page, open).click();
      const sheet = page.locator(`ion-modal[data-testid=${id}]`), no = sheet.getByTestId(`${id}-cancel`);
      await expect(no).toHaveText(T['common.cancel']);
      await axeRest(page, `ion-modal[data-testid=${id}]`);
      expect(await inView(page, no), `${name}: in view`).toBe(true);
      const b = (await no.boundingBox())!; expect(b.height).toBeGreaterThanOrEqual(48);
      const body = (await sheet.locator('.form-sheet__body').boundingBox())!; expect(b.width, 'the full width').toBeGreaterThan(body.width - 44);
      expect(await cutIn(page, `[data-testid=${id}] .form-sheet__body`)).toEqual([]);
      expect(await cutWords(page, `[data-testid=${id}] .form-sheet__foot`)).toEqual([]);
      await shot(page, `cancel-${name}`, l);
      if (id === 'bm-edit') await sheet.getByTestId('bm-por-3').click();
      await no.click(); await gone(page);
    }
    await expect(cards(page), 'nothing added').toHaveCount(3);
    await expect(shown(page, '[data-testid=bm-page]'), 'the changed portion is not saved').not.toContainText('на день: 3 глави');
  });
});

test.describe('T1 A-313 in the reader; the drag; the question', () => {
  test.use(use(LOOKS[0]));
  test('the first bookmark: «Скасувати» closes; a new one from the list turns back to the list; the settings as the arrow', async ({ page }) => {
    await page.goto('/bible/mt/5');
    await onShown(page, 'rv-5').waitFor({ timeout: 30_000 });
    await onShown(page, 'bm-icon').click();
    await page.getByTestId('bm-new-cancel').click(); await gone(page);
    await seedBookmarks(page, 'uk');
    await onShown(page, 'bm-icon').click();
    await page.getByTestId('bm-add').click();
    await page.getByTestId('bm-new-cancel').click();
    await expect(page.getByTestId('bm-row')).toHaveCount(3);
    await page.getByTestId('bm-dots').locator('visible=true').first().click();
    await page.getByTestId('bm-edit-cancel').click();
    await expect(page.getByTestId('bm-row')).toHaveCount(3);
    expect(await openCount(page)).toBe(1);
  });
  test('the drag by the head: 40 px slowly = back, far or quick = closed; never from a button; the body only scrolls', async ({ page }) => {
    await openBm(page);
    const sheet = page.locator('ion-modal[data-testid=bm-new]'), title = sheet.locator('.form-sheet__title'), body = sheet.locator('.form-sheet__body');
    const open = async () => { await shown(page, '[data-testid=bm-page-add]').click(); await page.waitForTimeout(500); };
    await open();
    const y0 = (await body.boundingBox())!.y;
    await pull(page, title, 40, 600); await page.waitForTimeout(350);
    expect(Math.round((await body.boundingBox())!.y), 'back in its place').toBe(Math.round(y0));
    await pull(page, title, -60, 200); await page.waitForTimeout(350);
    expect(Math.round((await body.boundingBox())!.y), 'never up').toBe(Math.round(y0));
    await pull(page, sheet.getByTestId('bm-new-top-done'), 260, 900); await page.waitForTimeout(400);
    expect(await openCount(page), 'a press on «Готово» drags nothing').toBe(1);
    await expect(cards(page)).toHaveCount(3);
    await pull(page, sheet.locator('.form-sheet__scroll p, .form-sheet__scroll span').first(), 260, 500); await page.waitForTimeout(400);
    expect(await openCount(page), 'the body drags nothing').toBe(1);
    await pull(page, title, 300, 700); await gone(page);
    await open(); await pull(page, title, 110, 30); await gone(page); // quick
    await expect(cards(page), 'nothing saved').toHaveCount(3);
  });
  test('typed words: the drag, a tap outside and Back ask; the button and an empty form do not; «Продовжити» keeps them', async ({ page }) => {
    await page.goto('/articles?id=2868');
    const stars = onShown(page, 'rating'), sheet = page.locator('ion-modal[data-testid="why-sheet"]'), text = sheet.getByTestId('why-text'), ask = page.locator('ion-alert [data-testid=form-leave]');
    await expect(stars.getByTestId('star-2')).toBeEnabled({ timeout: 15_000 });
    const open = async () => { await stars.getByTestId('star-2').click(); await expect(sheet).toBeVisible(); await page.waitForTimeout(500); };
    const ways: [string, () => Promise<unknown>][] = [['drag', () => pull(page, sheet.locator('.form-sheet__title'), 300, 700)], ['outside', () => page.mouse.click(190, 30)], ['Back', () => androidBack(page)]];
    for (const [name, leave] of ways) {
      await open(); await leave(); await gone(page); // nothing typed: at once
      await open(); await text.fill('  '); await leave(); await gone(page);
      await open(); await text.fill('Дата'); await leave();
      await expect(ask, name).toBeVisible(); await expect(ask).toContainText(T['form.leave_q']); await expect(ask).toContainText(T['form.leave_text']);
      if (name === 'drag') { await page.waitForTimeout(400); expect(await inView(page, sheet.getByTestId('why-no')), 'the sheet in its place under the question').toBe(true); await shot(page, 'form-leave', LOOKS[0]); await axeRest(page, 'ion-alert [data-testid=form-leave]'); }
      await page.getByTestId('form-leave-stay').click(); await expect(ask).toHaveCount(0);
      await expect(text, 'kept').toHaveValue('Дата');
      await leave(); await expect(ask).toBeVisible(); await androidBack(page); await expect(ask, 'Back on the question = stay').toHaveCount(0);
      await expect(text).toHaveValue('Дата');
      await leave(); await page.getByTestId('form-leave-yes').click(); await gone(page);
    }
    await open(); await text.fill('Дата'); await sheet.getByTestId('why-no').click(); await gone(page);
    await expect(ask).toHaveCount(0);
  });
  test('the comment: the prefilled name is nothing to lose, the text is; a sent one closes without a question', async ({ page }) => {
    await commentsOn(page);
    await page.goto('/articles?id=2869');
    await expect(onShown(page, 'comment-109')).toBeVisible({ timeout: 15_000 });
    const sheet = page.locator('ion-modal[data-testid="comment-sheet"]'), ask = page.locator('ion-alert [data-testid=form-leave]');
    await expect(sheet).toBeAttached({ timeout: 15_000 });
    const open = async () => { await onShown(page, 'comment-add').scrollIntoViewIfNeeded(); await onShown(page, 'comment-add').click(); await expect(sheet).toBeVisible(); await page.waitForTimeout(500); };
    await open(); await sheet.getByTestId('comment-name').fill('Олександр'); await androidBack(page); await gone(page);
    await open(); await sheet.getByTestId('comment-name').fill('Олександр'); await sheet.getByTestId('comment-text').fill('Дякую за цю статтю, дуже цікаво.');
    await androidBack(page); await expect(ask).toBeVisible(); await page.getByTestId('form-leave-stay').click(); await expect(ask).toHaveCount(0);
    await sheet.getByTestId('comment-rules-ok').click(); await sheet.getByTestId('comment-send').click(); await gone(page);
  });
});

for (const lang of ['ru', 'en'] as const) test.describe(`T1 A-313 the words, ${lang}`, () => {
  test.use(use({ ...LOOKS[3] }, lang === 'ru' ? 'ru-RU' : 'en-GB'));
  test('«Отменить» whole at 320 px / 200 % in the form and in a filter\'s select', async ({ page }) => {
    await bigText(page, 200);
    await openBm(page);
    await shown(page, '[data-testid=bm-page-add]').click();
    await expect(page.getByTestId('bm-new-cancel')).toHaveText(I18N[lang]['common.cancel']);
    expect(await cutWords(page, '[data-testid=bm-new] .form-sheet__foot')).toEqual([]);
    await page.getByTestId('bm-new-cancel').click(); await gone(page);
    await page.goto('/monasteries'); await onShown(page, 'filters-open').click();
    await page.getByTestId('filter-list').locator('ion-select').nth(3).click();
    const no = page.locator('ion-action-sheet .action-sheet-cancel'); await expect(no).toHaveText(I18N[lang]['common.cancel']);
    expect(await cutWords(page, 'ion-action-sheet .action-sheet-cancel')).toEqual([]);
  });
});

// ---- T1 (A-314): the filter = a user of the common sheet. RED on v1.0.25: at 320 x 568 «Показати» 22 px below the screen, no «Закрити».
for (const l of [...LOOKS, { name: '320x568', w: 320, h: 568, app: 'light', font: 100 } as const]) test.describe(`T1 A-314 the filter, ${l.name}`, () => {
  test.use(use(l as (typeof LOOKS)[number]));
  test('the foot in view, about 30 / 70; opens with its rows and does not grow; «Закрити» = the list as it was; none = a way out', async ({ page }) => {
    await bigText(page, l.font);
    await page.goto('/monasteries'); await expect(onShown(page, 'list')).toBeVisible({ timeout: 30_000 });
    const count = (await onShown(page, 'count').textContent())!;
    await page.evaluate(() => { const H: number[] = []; (window as { __h?: number[] }).__h = H; const f = () => { const e = document.querySelector<HTMLElement>('[data-testid=filter-sheet] .form-sheet__body'); if (e) H.push(e.offsetHeight); requestAnimationFrame(f); }; f(); });
    await onShown(page, 'filters-open').click();
    const sheet = page.locator('ion-modal[data-testid=filter-sheet]'), show = page.getByTestId('filters-apply'), no = page.getByTestId('filters-close');
    await expect(sheet).toBeVisible(); await page.waitForTimeout(1000);
    expect(await page.evaluate(() => [...new Set((window as { __h?: number[] }).__h!.filter((x) => x > 0))].length), 'one height from the first frame').toBe(1);
    expect(await inView(page, show), '«Показати» in view').toBe(true); expect(await inView(page, no)).toBe(true);
    const a = (await no.boundingBox())!, b = (await show.boundingBox())!;
    if (Math.abs(a.y - b.y) < 2) expect(a.width / (a.width + b.width)).toBeLessThan(0.42); else expect(b.y, 'one under the other: the main one first').toBeLessThan(a.y);
    expect((await sheet.locator('.form-sheet__body').boundingBox())!.height).toBeLessThanOrEqual(l.h * 0.85 + 1);
    await axeRest(page, 'ion-modal[data-testid=filter-sheet]');
    expect(await cutWords(page, '[data-testid=filter-sheet] .form-sheet__foot, [data-testid=filter-sheet] .form-sheet__top')).toEqual([]);
    await shot(page, 'filter', l as (typeof LOOKS)[number]);
    await page.getByTestId('filter-list').locator('ion-toggle').first().click();
    await expect(show).not.toContainText(count.replace(/\D/g, ''));
    await no.click(); await gone(page);
    await expect(onShown(page, 'count')).toHaveText(count);
    await onShown(page, 'filters-open').click(); await page.waitForTimeout(400);
    await expect(show, 'the draft is forgotten').toContainText(count.replace(/\D/g, ''));
  });
});
test.describe('T1 A-314 the filter under the finger', () => {
  test.use(use(LOOKS[0]));
  test('25 popover selects one after another: no error (D33); the range drags without the sheet; «Скинути» keeps it open', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/monasteries'); await expect(onShown(page, 'list')).toBeVisible({ timeout: 30_000 });
    await onShown(page, 'filters-open').click();
    const list = page.getByTestId('filter-list'); await expect(list).toBeVisible();
    for (let i = 0; i < 25; i++) {
      await list.locator('ion-select').nth(i % 2 ? 0 : 1).click();
      const o = page.locator('ion-popover:not(.overlay-hidden) ion-radio'); await o.nth(i % 3 ? 1 : 0).click();
      await expect(page.locator('ion-popover:not(.overlay-hidden)')).toHaveCount(0);
    }
    expect(errors).toEqual([]);
    await page.getByTestId('filters-reset').click();
    await expect(page.locator('[data-testid^=clear-]').locator('visible=true')).toHaveCount(0);
    await list.locator('ion-toggle').nth(1).click();
    const r = list.locator('ion-range'); await r.scrollIntoViewIfNeeded(); const b = (await r.boundingBox())!;
    await page.mouse.move(b.x + b.width * 0.7, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.9, b.y + b.height / 2 + 150, { steps: 8 }); await page.mouse.up();
    expect(await openCount(page)).toBe(1);
    await pull(page, page.locator('[data-testid=filter-sheet] .form-sheet__title'), 420, 900); await gone(page);
  });
});

// ---- T2 (A-309): «Екран не гасне» in «Налаштування» and in the reader's panel = ONE value. RED on v1.0.25: no such row.
for (const l of LOOKS) test.describe(`T2 A-309 the row, ${l.name}`, () => {
  test.use(use(l));
  test('whole, readable, after the theme; the panel shows the same value, both ways', async ({ page }) => {
    await bigText(page, l.font);
    await page.goto('/more/settings');
    const row = shown(page, '[data-testid=more-awake]'), sw = row.getByTestId('awake-toggle');
    await row.waitFor({ timeout: 30_000 });
    await expect(row).toContainText(T['scripture.awake']); await expect(row).toContainText(T['settings.awake_hint']);
    await expect(sw).toHaveAttribute('data-on', '1');
    expect(await cutWords(page, `${PAGE} [data-testid=more-awake]`)).toEqual([]);
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    await row.scrollIntoViewIfNeeded(); await shot(page, 'settings-awake', l);
    await axeRest(page, `${PAGE} [data-testid=more-awake]`);
    await sw.click(); await expect(sw).toHaveAttribute('data-on', '0');
    await page.goto('/bible/mt/5'); await onShown(page, 'rv-5').waitFor({ timeout: 30_000 });
    await onShown(page, 'rd-settings').click();
    const inPanel = page.getByTestId('rp-awake').locator('visible=true').first();
    const isOn = () => inPanel.evaluate((e) => (e as HTMLIonToggleElement).checked);
    await expect.poll(isOn, 'off in the panel too').toBe(false);
    await inPanel.click(); await expect.poll(isOn).toBe(true);
    await page.goto('/more/settings'); await expect(shown(page, '[data-testid=awake-toggle]')).toHaveAttribute('data-on', '1', { timeout: 30_000 });
  });
});
for (const lang of ['ru', 'en'] as const) test.describe(`T2 A-309 the row, ${lang}`, () => {
  test.use(use(LOOKS[3], lang === 'ru' ? 'ru-RU' : 'en-GB'));
  test('its words whole at 320 px / 200 %', async ({ page }) => {
    await bigText(page, 200); await page.goto('/more/settings');
    const row = shown(page, '[data-testid=more-awake]'); await row.waitFor({ timeout: 30_000 });
    await expect(row).toContainText(I18N[lang]['settings.awake_hint']); expect(await cutWords(page, `${PAGE} [data-testid=more-awake]`)).toEqual([]);
  });
});

// ---- T3 (A-315): the Slavonic and Greek letters as tall as the others. RED on v1.0.25: 0.466 / 0.469 of the size, the system face 0.53.
const ink = (p: Page, sel: string, ch: string) => p.evaluate(async ([sel, ch]) => {
  await document.fonts.ready;
  const cs = getComputedStyle([...document.querySelectorAll(sel)].find((e) => e.getClientRects().length)!);
  const c = document.createElement('canvas').getContext('2d')!; c.font = `400 200px ${cs.fontFamily}`;
  return { h: c.measureText(ch).actualBoundingBoxAscent / 200, size: parseFloat(cs.fontSize), step: parseFloat(cs.lineHeight) };
}, [sel, ch] as const);
for (const [k, ch] of [['cs', 'н'], ['grc', 'ν']] as const) for (const l of LOOKS) test.describe(`T3 A-315 ${k} beside Russian, ${l.name}`, () => {
  test.use(use(l));
  test('the letter\'s height, the line and the verse number as they were; no mark over the line above; nothing wider', async ({ page }) => {
    await bigText(page, l.font);
    for (const [size, spacing] of l.font === 200 ? [[6, 'normal']] as const : [[2, 'normal'], [2, 'more']] as const) {
      await keep(page, 'reader.v1', { text: k, second: 'ru', size, spacing });
      await page.goto('/bible/hebr/13'); await onShown(page, 'rv-8').waitFor({ timeout: 30_000 });
      const a = await ink(page, `${PAGE} [data-testid=rv-8] .rv__a`, ch), b = await ink(page, `${PAGE} [data-testid=rv-8] .rv__b`, 'н');
      expect(a.h, `${k}: ${a.h}, the face beside it ${b.h}`).toBeGreaterThan(0.52); expect(a.h).toBeLessThan(0.54);
      expect([a.size, a.step], 'one size, one step').toEqual([b.size, b.step]);
      const n = await page.evaluate((s) => { const e = document.querySelector<HTMLElement>(s)!, c = getComputedStyle(e); return { fam: c.fontFamily, r: parseFloat(c.fontSize) / parseFloat(getComputedStyle(e.closest('[lang]')!).fontSize) }; }, `${PAGE} [data-testid=rd-n-8]`);
      expect(n.fam, 'the number is the system face, not the enlarged one').not.toMatch(/Inok/); expect(n.r).toBeCloseTo(0.62, 2);
      // the tallest marked words of the chapter's text against the step: accent of a line over the foot of the one above
      const reach = await page.evaluate((s) => { const e = [...document.querySelectorAll<HTMLElement>(s)].find((x) => x.getClientRects().length)!, c = getComputedStyle(e), g = document.createElement('canvas').getContext('2d')!; const px = parseFloat(c.fontSize); g.font = `400 ${px}px ${c.fontFamily}`;
        const words = [...new Set(e.closest('[data-testid=rd-text]')!.textContent!.split(/\s+/))]; const m = words.map((w) => g.measureText(w)); return (Math.max(...m.map((x) => x.actualBoundingBoxAscent)) + Math.max(...m.map((x) => x.actualBoundingBoxDescent))) / parseFloat(c.lineHeight); }, `${PAGE} [data-testid=rv-8] .rv__a`);
      expect(reach, `the highest mark + the lowest foot, in line steps (${spacing})`).toBeLessThanOrEqual(1);
      // 62 px letters on 320 px: a long word goes to the next line inside itself, in Russian too - never past the edge (the two lines under this one)
      if (size !== 6) expect(await cutWords(page, `${PAGE} .rv__a`)).toEqual([]);
      expect(await page.evaluate(() => { const e = document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=rd-text]')!; return e.scrollWidth <= e.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth; })).toBe(true);
      if (spacing === 'normal') await shot(page, `letters-${k}`, l);
    }
    await onShown(page, 'rd-settings').click();
    const pill = page.locator(`.rpanel__pill[lang="${k === 'cs' ? 'cu-Cyrs' : 'grc'}"]`).locator('visible=true').first(), other = page.locator('.rpanel__pill[lang=ru]').locator('visible=true').first();
    const px = (e: Locator) => e.evaluate((x) => parseFloat(getComputedStyle(x).fontSize));
    expect(await px(other) / await px(pill), 'the name in the panel stays as large as it was').toBeCloseTo(1.13, 2);
  });
});

// SPEC §3.3 (c): the rows outside the reader draw the same larger faces - nothing runs past the edge there
for (const l of [LOOKS[0], LOOKS[3]]) test.describe(`T3 A-315 the rows outside the reader, ${l.name}`, () => {
  test.use(use(l));
  test('«Мої цитати», the search, «Паралельні місця» in Slavonic and Greek: nothing past the edge', async ({ page }) => {
    await bigText(page, l.font);
    const inside = async (css: string) => expect(await page.evaluate((c) => [...document.querySelectorAll<HTMLElement>(c)].filter((e) => e.getClientRects().length && (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 1)).map((e) => e.textContent!.slice(0, 40)), css), css).toEqual([]);
    const row = (text: string, created: number, words: string) => ({ kind: 'scripture', created, anchor: { kind: 'scripture', text, book: 'Mt', slug: 'mt', ch: 5, v1: 9, v2: 9 }, text: words, title: text, lang: 'uk', textKey: text, removed: false, place: 'Мф. 5:9', url: 'https://inok.info/bible/mt/5/?r=9-9', sort: '00005009', comments: [] });
    await keep(page, 'reader.v1', { text: 'cs' });
    await page.goto('/more/quotes'); await page.locator('ion-tabs').waitFor({ state: 'attached', timeout: 30_000 });
    await page.evaluate((file) => { window.dispatchEvent(new CustomEvent('inok-quotes-import', { detail: { file, clear: true } })); }, { format: 'inok-quotes', version: 1, exported_at: '2026-12-14T08:00:00.000Z', app_version: '1.0.25',
      quotes: [row('cs', 1796547600000, 'Бл҃же́ни миротво́рцы: ꙗ҆́кѡ ті́и сн҃ове бж҃їи нарекꙋ́тсѧ.'), row('grc', 1796547600001, 'μακάριοι οἱ εἰρηνοποιοί, ὅτι αὐτοὶ υἱοὶ Θεοῦ κληθήσονται.')] });
    await expect(page.locator(`${PAGE} [data-testid^=qrow-]`)).toHaveCount(2, { timeout: 15_000 }); await inside(`${PAGE} [data-testid^=qrow-] *`); await shot(page, 'letters-quotes', l);
    await page.goto('/bible'); const f = shown(page, '[data-testid=bs-field] input'); await f.waitFor({ timeout: 30_000 }); await f.fill('блажени');
    await expect(page.locator(`${PAGE} [data-testid^=bs-hit-]`).first()).toBeVisible({ timeout: 15_000 }); await inside(`${PAGE} [data-testid^=bs-hit-], ${PAGE} [data-testid^=bs-hit-] *`); await shot(page, 'letters-search', l);
    await page.goto('/bible/lk/22'); await onShown(page, 'rd-n-19').scrollIntoViewIfNeeded(); await onShown(page, 'rd-n-19').click(); await page.getByTestId('qpick-par').click();
    await expect(page.locator('ion-modal[data-testid=par] .bs__hit').first()).toBeVisible({ timeout: 15_000 }); await inside('ion-modal[data-testid=par] .bs__hit, ion-modal[data-testid=par] .bs__hit *'); await shot(page, 'letters-parallels', l);
  });
});

// ---- T4 (A-316 (3)): no «¶» anywhere, the paragraph stays. RED on v1.0.25.
test.describe('T4 A-316 the paragraph sign', () => {
  test.use(use(LOOKS[0], 'en-GB'));
  const SALT = 'Ye are the salt of the earth: but if the salt have lost his savour, wherewith shall it be salted? it is thenceforth good for nothing, but to be cast out, and to be trodden under foot of men.';
  const OLD = { format: 'inok-quotes', version: 1, exported_at: '2026-12-14T08:00:00.000Z', app_version: '1.0.25', quotes: [{ kind: 'scripture', created: 1796547600000, anchor: { kind: 'scripture', text: 'en', book: 'Mt', slug: 'mt', ch: 5, v1: 13, v2: 13 },
    text: `¶ ${SALT}`, title: 'King James Version', lang: 'en', textKey: 'en', removed: false, place: 'Mt. 5:13', url: 'https://inok.info/bible/mt/5/?r=13-13', sort: '00005013', comments: [] }] };
  test('the chapter, the run-on paragraph, the search, the parallels, the voice', async ({ page }) => {
    await fakeSpeech(page, true);
    await keep(page, 'reader.v1', { text: 'en', byVerse: false });
    await page.goto('/bible/mt/5'); await onShown(page, 'rv-13').waitFor({ timeout: 30_000 });
    const text = onShown(page, 'rd-text');
    await expect(onShown(page, 'rv-13')).toContainText('Ye are the salt'); await expect(text).not.toContainText('¶');
    expect(await onShown(page, 'rv-13').evaluate((e) => e.parentElement!.firstElementChild === e), 'verse 13 still opens its paragraph').toBe(true);
    await onShown(page, 'rv-13').scrollIntoViewIfNeeded(); await shot(page, 'pilcrow', LOOKS[0]);
    await onShown(page, 'ra-listen').click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __said: string[] }).__said.length), { timeout: 10_000 }).toBeGreaterThan(14);
    expect(await page.evaluate(() => (window as unknown as { __said: string[] }).__said.join('|'))).not.toContain('¶');
    await page.goto('/bible'); const f = shown(page, '[data-testid=bs-field] input'); await f.waitFor({ timeout: 30_000 }); await f.fill('salt');
    await expect(page.locator(`${PAGE} [data-testid^=bs-hit-]`).first()).toBeVisible({ timeout: 15_000 });
    const found = shown(page, '[data-testid=bs-results]'); await expect(found).toContainText('Ye are the salt'); await expect(found).not.toContainText('¶');
    await page.goto('/bible/lk/22'); await onShown(page, 'rd-n-19').scrollIntoViewIfNeeded(); await onShown(page, 'rd-n-19').click();
    await page.getByTestId('qpick-par').click();
    await expect(page.locator('ion-modal[data-testid=par] .bs__hit').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('ion-modal[data-testid=par]')).not.toContainText('¶');
  });
  test('a quote saved with the sign: shown without it, its underline and its place in the text', async ({ page }) => {
    await page.goto('/more/quotes'); await page.locator('ion-tabs').waitFor({ state: 'attached', timeout: 30_000 });
    await page.evaluate((file) => { window.dispatchEvent(new CustomEvent('inok-quotes-import', { detail: { file, clear: true } })); }, OLD);
    const q = page.locator(`${PAGE} [data-testid^=qrow-]`); await expect(q).toHaveCount(1, { timeout: 15_000 });
    await expect(q).toContainText('Ye are the salt'); await expect(q).not.toContainText('¶');
    await q.click(); await onShown(page, 'quote-goto').click();
    await expect(page).toHaveURL(/\/bible\/mt\/5/);
    const v = onShown(page, 'rv-13'); await expect(v).toBeInViewport({ timeout: 15_000 });
    await expect(v.locator('.q-mark').first()).toBeVisible();
  });
});

// ---- T6 (A-316 (2)): an approximate place. The browser plays it by the accuracy (iPhone's own rule; Android is always so: tests/unit/place1026.test.ts).
for (const l of LOOKS) test.describe(`T6 A-316 the approximate place, ${l.name}`, () => {
  test.use({ ...use(l), geolocation: { ...KYIV, accuracy: 1500 }, permissions: ['geolocation'] });
  test('«Головна», the list by distance, the map: whole kilometres, a circle and no dot', async ({ page }) => {
    await bigText(page, l.font);
    const words = async (css: string) => (await page.locator(`${PAGE} ${css}`).allInnerTexts()).map((x) => x.trim());
    const whole = (xs: string[]) => { expect(xs.length).toBeGreaterThan(0); for (const x of xs) expect(x).toMatch(/^(до 2 км від вас|близько \d+ км від вас)$/); };
    await page.goto('/'); await page.locator(`${PAGE} .mrow__dist`).first().waitFor({ timeout: 30_000 });
    whole(await words('.mrow__dist')); await page.locator(`${PAGE} .mrow__dist`).first().scrollIntoViewIfNeeded(); await shot(page, 'place-home', l);
    expect(await cutWords(page, `${PAGE} .mrow__dist`)).toEqual([]);
    await page.goto('/map?near=1'); await expect(onShown(page, 'near-list')).toBeVisible({ timeout: 30_000 }); await expect(onShown(page, 'map')).toHaveAttribute('data-ready', '1', { timeout: 30_000 }); // the list comes first; while the network's style replaces the local one the map has no sources of ours
    whole(await words('.mrow__dist'));
    const drawn = () => page.evaluate(() => { const m = (window as unknown as { __inokMap: { getSource(n: string): { serialize(): { data: { features: { geometry: { coordinates: number[][][] } }[] } } } } }).__inokMap;
      if (!m.getSource('about')) return null; const f = (n: string) => m.getSource(n).serialize().data.features; const r = f('about')[0]?.geometry.coordinates[0].map((c) => c[1]); return { dot: f('me').length, km: r ? Math.round((Math.max(...r) - Math.min(...r)) * 111.32 / 2 * 10) / 10 : 0 }; });
    await expect.poll(drawn).toEqual({ dot: 0, km: 2 });
    await page.waitForTimeout(900); await shot(page, 'place-map', l);
    await page.locator(`${PAGE} [data-testid=near-list] [data-testid=mrow-242]`).click();
    await expect(onShown(page, 'map-card-place')).toContainText(/до 2 км від вас|близько \d+ км від вас/);
    expect(await cutWords(page, `${PAGE} [data-testid=map-card-place]`)).toEqual([]);
    await axeRest(page, `${PAGE} [data-testid=near-list]`);
  });
});
test.describe('T6 A-316 an exact place (iPhone)', () => {
  test.use({ ...use(LOOKS[0]), geolocation: { ...KYIV, accuracy: 20 }, permissions: ['geolocation'] });
  test('as before: one decimal, the dot, no circle', async ({ page }) => {
    await page.goto('/map?near=1'); await expect(onShown(page, 'near-list')).toBeVisible({ timeout: 30_000 }); await expect(onShown(page, 'map')).toHaveAttribute('data-ready', '1', { timeout: 30_000 }); // the list comes before the map's own sources
    await expect(page.locator(`${PAGE} .mrow__dist`).first()).toHaveText(/^\d+(\.\d)? км від вас$/);
    await expect.poll(() => page.evaluate(() => { const m = (window as unknown as { __inokMap: { getSource(n: string): { serialize(): { data: { features: unknown[] } } } } }).__inokMap; return ['me', 'about'].map((n) => (m.getSource(n) as { serialize(): { data: { features: unknown[] } } } | undefined)?.serialize().data.features.length); })).toEqual([1, 0]);
  });
});
