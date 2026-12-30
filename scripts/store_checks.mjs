// store_checks.mjs - THE read-backs of a store frame (A-74 (1): the emulator run and the browser ring make the SAME assertions; A-15 one source).
// Each is a JS expression evaluated in the app's page: by scripts/emu_nav.mjs `check <name>` on the emulator (DevTools socket) and by
// screens/store.spec.ts in the browser ring. Values are plain strings, so a shell compares them.
import { readFileSync } from 'node:fs';

// cloud_50 T9 (A-251): THE quotes of the frames (one file for the browser ring, the emulator and the simulator) - put into `seedQuotes`
// cloud_50 S402 (B, CLOUD_RULES 8b): the location-off words of the three languages - never in a frame (iPhone uk 01 «Місцезнаходження недоступне»)
const NO_LOC = JSON.stringify(['uk', 'ru', 'en'].flatMap((l) => { const d = JSON.parse(readFileSync(new URL(`../src/i18n/${l}.json`, import.meta.url), 'utf8')); return [d['monasteries.no_location'], d['place.not_found'], d['place.finding']]; }));
const QUOTES = JSON.stringify(JSON.parse(readFileSync(new URL('../screens/fixtures/quotes_1024.json', import.meta.url), 'utf8')));
// cloud_51 T12 (A-268, SPEC §3): THE bookmarks of the frames - put into `seedBookmarks` (days relative to the run, the app's own `localDay`)
const BOOKMARKS = JSON.stringify(JSON.parse(readFileSync(new URL('../screens/fixtures/bookmarks_1024.json', import.meta.url), 'utf8')));
const MAP_FULL = JSON.stringify(Object.fromEntries(['uk', 'ru', 'en'].map((l) => [l, JSON.parse(readFileSync(new URL(`../src/i18n/${l}.json`, import.meta.url), 'utf8'))['map.full']])));
/** the three lavras' pins whole and clear of what lies over the map: the read-back `lavras`, and `mapWest`'s own condition */
const LAVRAS = `(() => {
    const m = window.__inokMap; if (!m) return 'none';
    const c = m.getContainer().getBoundingClientRect();
    const over = Array.from(m.getContainer().closest('.map-pane')?.children ?? []).filter((e) => !e.classList.contains('map-canvas') && e.getClientRects().length > 0)
      .concat(Array.from(m.getContainer().querySelectorAll('.maplibregl-ctrl'))).map((e) => e.getBoundingClientRect());
    const pins = (m.getSource('lavras')?.serialize().data?.features ?? []).map((f) => {
      const q = m.project(f.geometry.coordinates); const im = m.getImage(f.properties.icon);
      const w = im.data.width / im.pixelRatio, h = im.data.height / im.pixelRatio;
      return { code: f.properties.code, l: c.left + q.x - w / 2, r: c.left + q.x + w / 2, t: c.top + q.y - h, b: c.top + q.y };
    });
    if (pins.length !== 3) return 'none ' + pins.length;
    const cut = pins.filter((p) => p.l < c.left || p.r > c.right || p.t < c.top || p.b > c.bottom
      || over.some((o) => p.l < o.right && p.r > o.left && p.t < o.bottom && p.b > o.top));
    return cut.length ? 'CUT ' + cut.map((p) => p.code).join(',') : 'ok';
  })()`;
/** cloud_52 T13a (FRAMES §4): THE state of a frame, read before the shot: the button of the bar marked (`` = none) + what the screen must show -
 *  'ok' | 'FAIL <why>; <why>'. The names = the frames' own after the number: `state:<screen>` of CHECKS (scripts/store_lib.sh, the browser ring,
 *  screens/appstore_frames.ts read the same). */
const state = (mark, body = '') => `(async () => {
  const pg = Array.from(document.querySelectorAll('ion-tabs ion-router-outlet > .ion-page')).filter((p) => !p.classList.contains('ion-page-hidden')).pop(); if (!pg) return 'FAIL no page';
  const vis = (e) => !!e && e.getClientRects().length > 0; const all = (css) => Array.from(pg.querySelectorAll(css)).filter(vis); const one = (id) => all('[data-testid="' + id + '"]')[0];
  const box = (e) => e.getBoundingClientRect(); const whole = (e) => vis(e) && box(e).top >= 0 && box(e).bottom <= innerHeight && box(e).left >= 0 && box(e).right <= innerWidth + 1;
  const l = document.documentElement.lang; const bad = [];
  const on = Array.from(document.querySelectorAll('ion-tab-button.tab-selected')).filter(vis).map((b) => b.getAttribute('tab')).join(','); if (on !== '${mark}') bad.push('the bar marks «' + on + '», not «${mark}»');
  ${body}
  return bad.length ? 'FAIL ' + bad.join('; ') : 'ok';
})()`;
/** the calendar's head (FRAMES §4): no date picker anywhere, its icon in the date's line */
const PICKER = `if (document.querySelector('ion-datetime, ion-datetime-button, input[type="date"]')) bad.push('a date picker');`;
const HEAD = `const ico = one('cal-open'), dl = all('.cal-hd__date')[0]; if (!ico || !dl || box(ico).top >= box(dl).bottom || box(ico).bottom <= box(dl).top) bad.push('the icon not in the date line');`;
const STATES = {
  'home-dark': state('', `const bar = Array.from(document.querySelectorAll('ion-tab-button ion-label')).map((e) => e.textContent.trim()).slice(0, 4).join('|');
  const tiles = all('[data-testid="tiles"] .tile').map((e) => e.textContent.trim()).join('|'); if (tiles !== bar) bad.push('tiles ' + tiles + ' / bar ' + bar);
  if (all('[data-testid^="home-scr"]').length) bad.push('a Scripture plate');
  if (!one('calendar')) bad.push('no calendar'); if (all('[data-testid="home-map"]').length) bad.push('a plate of the map (A-295)');
  ${PICKER} ${HEAD}`),
  monasteries: state('monasteries', `let m = null; for (const u of ['/bundled/manifest.json', '/fixtures/manifest.json']) { try { m = m ?? (await (await fetch(u)).json()).counts.monasteries; } catch { /* the next */ } }
  const n = parseInt((one('count')?.textContent ?? '').replace(/\\D/g, ''), 10); if (n !== m) bad.push('count ' + n + ' / export ' + m);
  if (all('[data-testid="visited-count"]').length) bad.push('«відвідано» in the strip'); if (all('[data-testid="filters-count"]').length) bad.push('a filter is on');
  for (const id of ['map-open', 'eparchies-open']) if (!whole(one(id))) bad.push(id + ' not whole in view');`),
  scripture: state('scripture', `const c = new Set(all('.rd-n:not(.rd-n--hid)').map((e) => getComputedStyle(e).color)); if (c.size !== 1) bad.push('verse numbers in ' + c.size + ' colours');`),
  calendar: state('', `${PICKER}
  if (one('cal-day-view')) { ${HEAD} if (!whole(all('.cal-back')[0])) bad.push('no way back to the current day in view'); }
  else { if (one('cal-month-view')?.dataset.ym !== '2027-01') bad.push('another month'); if (!one('cal-cell-2027-01-07')?.classList.contains('cal--red')) bad.push('the 7th not red'); }`),
  bookmarks: state('more', `const kids = Array.from(one('bm-page')?.children ?? []).filter(vis); const kind = (e) => e.dataset.testid === 'bm-card' || e.querySelector('[data-testid="bm-card"]') ? 'card' : e.dataset.testid || e.className;
  const order = kids.map(kind).filter((k, i, a) => k !== a[i - 1]).join(' > '); if (order !== 'bm-note > card > bm-page-add > bm-optina > bm-about') bad.push('order ' + order);
  const cards = all('[data-testid="bm-card"]'); if (cards.length !== 3) bad.push(cards.length + ' cards');
  for (const e of cards) { const d = e.querySelector('[data-testid="bm-dots"]'); if (!vis(d) || box(e).right - box(d).right > 16) bad.push('the dots not at the right end'); }`),
  'bible-bookmarks': state('scripture', `const n = all('.continue').length; if (n !== 1) bad.push(n + ' blocks «Продовжити читання»'); if (!whole(one('bible-continue-open'))) bad.push('no «Де зупинилися»');`),
  streams: state('streams', `if (all('[data-testid="calendar"], .cal').length) bad.push('a calendar block');`),
  map: state('', `const t = one('page-title')?.textContent.trim(); if (t !== ${MAP_FULL}[l]) bad.push('title ' + t); if (!one('back')) bad.push('no arrow');
  const m = window.__inokMap; const ls = ['clusters', 'points', 'lavras'].filter((x) => m?.getLayer(x)); const fs = ls.length ? m.queryRenderedFeatures({ layers: ls }) : []; const n = fs.length;
  const seen = new Map(fs.map((f) => [f.properties.cluster_id ?? 'h' + f.properties.code, f.properties.point_count ?? 1])); const houses = Array.from(seen.values()).reduce((a, b) => a + b, 0);
  const total = (m?.getSource('monasteries')?.serialize?.().data?.features ?? []).length; if (n < (total && total < 100 ? 3 : 10) && houses < 200) bad.push(n + ' marks, ' + houses + ' houses in view of ' + total);`), // the sample export (the browser ring) has 18 houses
  'article-listen': state('articles'), 'publications-article': state('articles'), quotes: state('more'),
  parallels: state('scripture', `const sh = document.querySelector('ion-modal[data-testid="par"]:not(.overlay-hidden)'); const rows = Array.from(sh?.querySelectorAll('.bs__hit') ?? []); const w = rows.map((r) => r.querySelector('.bs__verse'));
  if (rows.length < 6) bad.push(rows.length + ' places'); if (w.some((e) => !e || !e.textContent.trim() || e.textContent.trim() === '…')) bad.push('a place without its words');
  if (w.some((e) => e && !e.lang.startsWith(l))) bad.push('words of another language');
  const n = rows.filter((r) => box(r).top < innerHeight && box(r).bottom <= innerHeight + 1).length; if (n < (innerHeight >= 800 ? 6 : 3)) bad.push(n + ' places in view');`), // the Android phone of the extras is 640 dp high
  search: state('scripture', `if (!all('.bs__hit mark').length) bad.push('no lit result'); if (!/\\d/.test(one('bs-scope-all')?.textContent ?? '')) bad.push('no numbers in «Де»');`),
  visited: state('monasteries', `const n = all('[data-testid="row-visited"]').length; if (n < 3) bad.push(n + ' marks of 3');`),
};
export const CHECKS = {
  ...Object.fromEntries(Object.entries(STATES).map(([k, v]) => [`state:${k}`, v])),
  /** cloud_48 T8 (A-197 (2)): the card's SHOWN cover hashed in the page = the version the export gave it (`cover_large.sha256`, the slot's
   *  `data-version`) - 'match <sha>' | 'MISMATCH shown <sha> export <sha>' | 'none: <why>'. Async: emu_nav awaits it (the device runs only) */
  coverSha: `(async () => {
    const box = Array.from(document.querySelectorAll('[data-testid="card"] .card__cover')).find((e) => e.getClientRects().length > 0);
    if (!box) return 'none: no cover';
    const want = box.dataset.version; const img = box.querySelector('img');
    if (!want) return 'none: no version'; if (!img || !img.src) return 'none: no picture (' + box.dataset.photo + ')';
    try {
      const buf = await (await fetch(img.src)).arrayBuffer();
      const h = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf))).map((b) => b.toString(16).padStart(2, '0')).join('');
      return h === want.toLowerCase() ? 'match ' + h : 'MISMATCH shown ' + h + ' export ' + want;
    } catch (e) { return 'none: ' + String(e).slice(0, 80); }
  })()`,
  /** the app's language = `<html lang>` */
  lang: 'document.documentElement.lang',
  /** the app's theme = Ionic's palette class */
  theme: "document.documentElement.classList.contains('ion-palette-dark') ? 'dark' : 'light'",
  /** A-68: no dialog / sheet SHOWN over the screen; Ionic keeps closed overlays in the DOM with `overlay-hidden` */
  dialog: "Array.from(document.querySelectorAll('ion-alert, ion-modal, ion-action-sheet, ion-popover')).some((e) => !e.classList.contains('overlay-hidden') && e.getClientRects().length > 0) ? 'dialog' : 'clear'",
  /** A-75 (1): the export's unit words on the page on top follow the app's language - uk / ru never «region / diocese / y. b.», en never «єпарх / епарх»:
   *  'ok' | 'none' (nothing to read) | 'WRONG <lang>: <the line>' */
  units: `(() => {
    const l = document.documentElement.lang;
    const shown = Array.from(document.querySelectorAll('.card__sub, [data-testid^="mrow-"], [data-testid="eparchy-title"], [data-testid="channels"]')).filter((e) => {
      const pg = e.closest('.ion-page'); return e.getClientRects().length > 0 && (!pg || !pg.classList.contains('ion-page-hidden')); });
    if (!shown.length) return 'none';
    const bad = l === 'en' ? /єпарх|епарх|област|р\\. н\\.|г\\. р\\./i : /\\b(region|diocese|y\\. b\\.)/i;
    const hit = shown.map((e) => e.innerText.replace(/\\s+/g, ' ')).find((x) => bad.test(x));
    return hit ? 'WRONG ' + l + ': ' + hit.slice(0, 120) : 'ok';
  })()`,
  /** A-78 4: the eye of the card on top in THE token (icon AND number; the store set is light: #8a6a12, dark #c4a24e) - 'ok' | 'none' | 'WRONG …' */
  eye: `(() => {
    const e = Array.from(document.querySelectorAll('[data-testid="views"]')).find((x) => x.getClientRects().length > 0 && !x.closest('.ion-page-hidden'));
    if (!e) return 'none';
    const want = document.documentElement.classList.contains('ion-palette-dark') ? 'rgb(196, 162, 78)' : 'rgb(138, 106, 18)';
    const got = [e.querySelector('span'), e.querySelector('ion-icon')].map((x) => getComputedStyle(x).color);
    return got.every((g) => g === want) ? 'ok' : 'WRONG ' + got.join(' / ');
  })()`,
  /** A-78 4: the rating stars of the article on top in THE token (light #b37d00, dark #f2a900) - 'ok' | 'none' | 'WRONG …' */
  stars: `(() => {
    const es = Array.from(document.querySelectorAll('[data-testid="rating"] [data-testid^="star-"] ion-icon')).filter((x) => x.getClientRects().length > 0 && !x.closest('.ion-page-hidden'));
    if (es.length !== 5) return 'none';
    const want = document.documentElement.classList.contains('ion-palette-dark') ? 'rgb(242, 169, 0)' : 'rgb(179, 125, 0)';
    const got = es.map((x) => getComputedStyle(x).color);
    return got.every((g) => g === want) ? 'ok' : 'WRONG ' + got[0];
  })()`,
  /** A-79 5 (F2): tablet frame 06 - the article beside the list shows its TOP: its title whole, below the toolbar - 'ok' | 'none' | 'CUT …' */
  articleTop: `(() => {
    const pg = Array.from(document.querySelectorAll('ion-tabs ion-router-outlet > .ion-page')).filter((p) => !p.classList.contains('ion-page-hidden')).pop();
    const t = pg?.querySelector('[data-testid="article"] .card__title'); if (!t) return 'none';
    const h = pg.querySelector('ion-header')?.getBoundingClientRect().bottom ?? 0; const r = t.getBoundingClientRect();
    return r.top >= h - 1 && r.bottom <= innerHeight ? 'ok' : 'CUT title ' + Math.round(r.top) + ' / toolbar ' + Math.round(h);
  })()`,
  /** A-78 4: phone frame 03 - each of the three lavra pins drawn WHOLE inside the map and clear of what is drawn over it - 'ok' | 'none' | 'CUT …' */
  lavras: LAVRAS,
  /** A-122 (B3): nothing over the frame - no dialog / sheet, no toast, no update banner, no offline note - 'clear' | the names of what is shown */
  overlays: `(() => {
    const vis = (e) => e.getClientRects().length > 0 && !e.classList.contains('overlay-hidden') && !e.closest('.ion-page-hidden');
    const hit = [];
    if (Array.from(document.querySelectorAll('ion-alert, ion-modal, ion-action-sheet, ion-popover')).some(vis)) hit.push('dialog');
    if (Array.from(document.querySelectorAll('ion-toast')).some(vis)) hit.push('toast');
    for (const id of ['update-offer', 'update-restart', 'map-offline', 'soft-ask']) if (Array.from(document.querySelectorAll('[data-testid="' + id + '"]')).some(vis)) hit.push(id);
    return hit.length ? hit.join(',') : 'clear';
  })()`,
  /** A-122 (B3): every picture slot IN VIEW of the page on top is a loaded picture (or the house's own «no picture» mark) - never «Фото
   *  завантажиться…», never an empty slot still loading - 'ok' | 'WAIT n; EMPTY n; IMG n' */
  photos: `(() => {
    const pg = Array.from(document.querySelectorAll('ion-tabs ion-router-outlet > .ion-page')).filter((p) => !p.classList.contains('ion-page-hidden'));
    // in view = inside its own scrolling content's box (a row under the tab bar or the header is not in the frame)
    const inView = (e) => { const r = e.getBoundingClientRect(); const c = (e.closest('ion-content') || document.documentElement).getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.bottom > Math.max(0, c.top) && r.top < Math.min(innerHeight, c.bottom) && r.right > 0 && r.left < innerWidth; };
    const slots = pg.flatMap((p) => Array.from(p.querySelectorAll('.aview__cover, .card__cover, .chav__img, .eparchy__map, .mrow__cover, .body-pic'))).filter(inView);
    let wait = 0, empty = 0, img = 0; const which = [], facts = [];
    const who = (s) => which.push((s.closest('[data-testid]')?.dataset.testid || s.className).slice(0, 24));
    for (const s of slots) { // CoverImage's own word (data-photo): none = the item has no picture at all (its plain tile) - never a fault
      const st = s.dataset.photo;
      if (st === 'none') continue;
      if (st === 'wait' || s.querySelector('[data-testid="photo-wait"]')) { wait++; who(s); continue; }
      const im = s.querySelector('img');
      // CD S406 (PHOTOS arow-2738): the fault says WHICH - pending (the WebView deferred it) or broken (the file), where from, how much in view
      if (im) { if (!im.complete || !im.naturalWidth) { img++; who(s); const r = s.getBoundingClientRect(), c = (s.closest('ion-content') || document.documentElement).getBoundingClientRect();
        facts.push((im.complete ? 'broken' : 'pending') + ' nw=' + im.naturalWidth + ' src=' + (im.currentSrc || im.src).split('/').slice(0, 3).join('/') + ' inview=' + Math.round(Math.min(r.bottom, c.bottom, innerHeight) - Math.max(r.top, c.top, 0)) + '/' + Math.round(r.height)); } continue; }
      if (st === 'loading' || !s.children.length) { empty++; who(s); }
    }
    return wait + empty + img ? 'WAIT ' + wait + '; EMPTY ' + empty + '; IMG ' + img + ' (' + which.slice(0, 3).join(', ') + ')' + (facts.length ? ' [' + facts.slice(0, 3).join('; ') + ']' : '') : 'ok';
  })()`,
  /** A-122 (B3): card 242's «Фотогалерея» opens the app's own viewer (no «opens outside» sign) - 'in-app' | 'site' | 'none' */
  gallery: `(() => {
    const g = Array.from(document.querySelectorAll('[data-testid="card"] [data-testid="gallery"]')).find((e) => e.getClientRects().length > 0 && !e.closest('.ion-page-hidden'));
    return !g ? 'none' : g.dataset.inApp === '1' && g.querySelectorAll('ion-icon').length === 1 ? 'in-app' : 'site';
  })()`,
  /** A-117 (2) / A-122: the kind tab of «Публікації» that is active on the page on top - 'publication' | 'all' | … | 'none' */
  kind: `(() => {
    const t = Array.from(document.querySelectorAll('[data-testid^="kind-tab-"].segment-button-checked')).find((e) => e.getClientRects().length > 0 && !e.closest('.ion-page-hidden'));
    return t ? t.dataset.testid.slice(9) : 'none';
  })()`,
  /** cloud_38 (E11): the app's crash screen («Щось пішло не так», src/app/crash.tsx) is never a frame - 'none' | 'crash <code>' */
  crash: `(() => { const e = document.querySelector('[data-testid="crash"]'); return e ? 'crash ' + ((e.innerText.match(/[A-Z]-[A-Za-z]+-[0-9a-f]+/) || ['?'])[0]) : 'none'; })()`,
  /** cloud_38 (D16): the map's box in the SCREENSHOT's pixels ("x y w h" = CSS px x devicePixelRatio) - scripts/store_png.py reads it beside the
   *  frame and refuses a canvas painted in part - 'none' when no map */
  mapbox: `(() => { const m = window.__inokMap; if (!m) return 'none'; const r = m.getContainer().getBoundingClientRect(); const k = devicePixelRatio;
    return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * k)).join(' '); })()`,
  /** cloud_38 (D16: «the view not on Ukraine»): the map's view holds Kyiv, its centre inside Ukraine's box, the canvas sized to its box - 'ok' | 'OFF …' */
  mapview: `(() => {
    const m = window.__inokMap; if (!m) return 'none';
    const c = m.getCenter(), b = m.getContainer(), cv = m.getCanvas(), k = devicePixelRatio;
    const inUa = c.lng >= 22 && c.lng <= 40.3 && c.lat >= 44.3 && c.lat <= 52.4;
    const sized = Math.abs(cv.width - b.clientWidth * k) <= 2 && Math.abs(cv.height - b.clientHeight * k) <= 2;
    const kyiv = m.getBounds().contains([30.52, 50.45]);
    return inUa && sized && kyiv ? 'ok' : 'OFF centre ' + c.lng.toFixed(1) + ',' + c.lat.toFixed(1) + (kyiv ? '' : ' no Kyiv') + (sized ? '' : ' canvas ' + cv.width + 'x' + cv.height + ' box ' + b.clientWidth + 'x' + b.clientHeight + '@' + k);
  })()`,
  /** cloud_38 (REVIEW cloud_37 NOTE 7): the list beside an article starts on a WHOLE row (its first row in view is not cut by the tabs) - 'ok' | 'none' | 'CUT …' */
  listTop: `(() => {
    const pg = Array.from(document.querySelectorAll('ion-tabs ion-router-outlet > .ion-page')).filter((p) => !p.classList.contains('ion-page-hidden')).pop();
    const rows = Array.from(pg?.querySelectorAll('[data-testid^="arow-"]') ?? []).filter((r) => r.getClientRects().length > 0); if (!rows.length) return 'none';
    const ct = rows[0].closest('ion-content'); const pin = ct.querySelector('.list-pin'); // the kind tabs / search stay pinned over the list
    const top = Math.max(ct.getBoundingClientRect().top, pin ? pin.getBoundingClientRect().bottom : -1e9);
    const first = rows.find((r) => r.getBoundingClientRect().bottom > top + 1);
    const d = first ? Math.round(first.getBoundingClientRect().top - top) : 0;
    return d >= -1 ? 'ok' : 'CUT the first row ' + -d + ' px under the top';
  })()`,
  /** cloud_38 (REVIEW cloud_37 NOTE 9): the frame ends on a WHOLE row - no row / heading / tile cut by the tab bar or the header - 'ok' | 'none' | 'CUT' */
  rowsWhole: `(() => {
    const pg = Array.from(document.querySelectorAll('ion-tabs ion-router-outlet > .ion-page')).filter((x) => !x.classList.contains('ion-page-hidden')).pop();
    const ct = pg?.querySelector('ion-content'); if (!ct) return 'none';
    const tb = document.querySelector('ion-tab-bar')?.getBoundingClientRect(); const cr = ct.getBoundingClientRect();
    const top = cr.top, bottom = Math.min(cr.bottom, tb && tb.height > 0 ? tb.top : innerHeight);
    // the atoms of a frame: list rows, headings, the calendar, each tile's icon and caption (a tile's own top padding may go under the header)
    const atoms = Array.from(pg.querySelectorAll('ion-item, .home__h, ion-list-header, .cal, .tile > ion-icon, .tile > span:not(.tile__dot)')).filter((e) => e.getClientRects().length > 0)
      .map((e) => { const b = e.getBoundingClientRect(); return [b.top, b.bottom]; });
    const cut = (sc) => atoms.some(([t, b]) => (t - sc < top - 1 && b - sc > top + 1) || (t - sc < bottom - 1 && b - sc > bottom + 1));
    return cut(0) ? 'CUT at ' + Math.round(bottom) : 'ok';
  })()`,
  /** cloud_51 T12 (SPEC §3, article frames): the lead's first paragraph lit, the article's title above it, «↓ До місця читання» NOT in view
   *  (CD's miss in 1.0.23: the pill lay over the words read) and the lit paragraph not cut by the header - 'ok' | 'FAIL <why>' */
  raLeadFrame: `(() => {
    const a = Array.from(document.querySelectorAll('[data-testid="article"]')).filter((e) => e.getClientRects().length > 0 && !e.closest('.ion-page-hidden')).pop();
    if (!a) return 'FAIL no article';
    const back = Array.from(document.querySelectorAll('[data-testid="ra-back"]')).find((e) => e.getClientRects().length > 0);
    if (back && back.getBoundingClientRect().top < innerHeight) return 'FAIL «до місця читання» in view';
    const lit = a.querySelector('.ra-hl'); if (!lit) return 'FAIL nothing lit';
    const title = a.querySelector('.card__title'); const pg = Array.from(document.querySelectorAll('ion-tabs ion-router-outlet > .ion-page')).filter((p) => !p.classList.contains('ion-page-hidden')).pop();
    const l = lit.getBoundingClientRect(); const edge = pg?.querySelector('ion-header')?.getBoundingClientRect().bottom ?? 0; // = articleTop's edge
    if (l.top < edge - 1) return 'FAIL the lit paragraph cut by the header (' + Math.round(l.top) + ' < ' + Math.round(edge) + ')';
    if (title && title.getBoundingClientRect().bottom > l.top + 1) return 'FAIL the lit paragraph not under the title';
    if (title && title.getBoundingClientRect().top < edge - 1) return 'FAIL the title cut by the header';
    return lit.closest('.aview__lead') || !a.querySelector('.aview__lead [data-ra]') ? 'ok' : 'FAIL lit outside the lead';
  })()`,
  /** CD S406 Q1: the «Слухати» frame with the voice GOING (the pause button): raLead left it paused on the lead's first paragraph with the
   *  title in place; this resumes it (no new step = no follow scroll) RIGHT before the shot - 'playing <lit>' | 'FAIL <why>' */
  raPlay: `(async () => {
    const bar = () => document.querySelector('[data-testid="ra-bar"]'); if (!bar()) return 'FAIL no bar';
    if (bar().getAttribute('data-state') !== 'playing') document.querySelector('[data-testid="ra-toggle"]')?.click();
    await new Promise((ok) => setTimeout(ok, 250));
    const lit = Array.from(document.querySelectorAll('.ra-hl')).filter((e) => e.getClientRects().length > 0).map((e) => e.getAttribute('data-ra'));
    return bar()?.getAttribute('data-state') === 'playing' ? 'playing ' + lit.join(',') : 'FAIL state ' + bar()?.getAttribute('data-state');
  })()`,
  /** cloud_51 T12 (SPEC §3, «Трансляції»): the page at its top, >= 1 live channel, no soft question / toast / error in view - 'ok N' | 'FAIL <why>' */
  streamsTop: `(() => {
    const pg = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)')).filter((p) => p.querySelector('[data-testid="channels"]')).pop();
    if (!pg) return 'FAIL no channels';
    const n = pg.querySelectorAll('[data-testid="live-avatar"]').length;
    if (n < 1) return 'FAIL 0 live';
    const vis = (e) => e.getClientRects().length > 0;
    if (Array.from(document.querySelectorAll('ion-alert, ion-toast, [data-testid="crash-screen"], [data-testid="streams-stale"]')).some(vis)) return 'FAIL a question / toast / error in view';
    return 'ok ' + n;
  })()`,
  /** A-122 (B3): «Зараз в ефірі» as it is at the minute of the frame - the number of broadcasts on «Головна» ('0' when none) */
  live: `(() => {
    const h = Array.from(document.querySelectorAll('[data-testid="home-live"]')).find((e) => e.getClientRects().length > 0 && !e.closest('.ion-page-hidden'));
    const m = h && h.textContent.match(/\((\d+)\)/); return h ? (m ? m[1] : '0') : 'none';
  })()`,
  /** CD S402 (emulator 49491576017: «Фото завантажиться через Wi-Fi» on every article frame, the network metered): the photo mode as STORED
   *  (Preferences) and as the APP holds it («Налаштування» open: the select's value) - 'stored <mode> app <mode>'; the shoot needs 'stored any app any' */
  photoMode: `(async () => {
    const P = window.Capacitor?.Plugins?.Preferences;
    const v = P ? (await P.get({ key: 'settings' })).value : localStorage.getItem('CapacitorStorage.settings');
    let stored = 'none'; try { stored = (v && JSON.parse(v).photos) || 'none'; } catch { stored = 'unreadable'; }
    const sel = Array.from(document.querySelectorAll('[data-testid="photos-mode"]')).find((e) => e.getClientRects().length > 0 && !e.closest('.ion-page-hidden'));
    return 'stored ' + stored + ' app ' + (sel ? sel.value : 'none');
  })()`,
  /** cloud_50 S402 (B, CLOUD_RULES 8b): the frame is clean - no «Продовжити читання» card left from a pass before (its title in another
   *  language), «Головна» at its top (the four buttons whole), no location-off words - 'ok' | the faults joined by '; ' */
  cleanTop: `(() => {
    const vis = (e) => e.getClientRects().length > 0 && !e.closest('.ion-page-hidden');
    const bad = [];
    const card = Array.from(document.querySelectorAll('[data-testid="continue"], [data-testid="home-continue"]')).find(vis);
    if (card) bad.push('CONTINUE ' + (card.querySelector('.continue__title')?.textContent || '').trim().slice(0, 60));
    const home = Array.from(document.querySelectorAll('.home__list')).find(vis);
    const sc = home?.closest('ion-content')?.shadowRoot?.querySelector('.inner-scroll');
    if (sc && sc.scrollTop > 1) bad.push('SCROLLED ' + Math.round(sc.scrollTop));
    // CD S402 (emulator 49491576017: 9 «LOCATION OFF» below the fold): only words INSIDE the viewport (and their scroller's box) count
    const words = ${NO_LOC};
    for (const pg of Array.from(document.querySelectorAll('ion-tabs ion-router-outlet > .ion-page:not(.ion-page-hidden)'))) {
      const tw = document.createTreeWalker(pg, NodeFilter.SHOW_TEXT);
      for (let n = tw.nextNode(); n; n = tw.nextNode()) {
        if (!words.some((w) => n.textContent.includes(w))) continue;
        const rg = document.createRange(); rg.selectNodeContents(n); const r = rg.getBoundingClientRect();
        const c = (n.parentElement.closest('ion-content') || document.documentElement).getBoundingClientRect();
        if (r.height > 0 && r.bottom > Math.max(0, c.top) && r.top < Math.min(innerHeight, c.bottom)) { bad.push('LOCATION OFF'); break; }
      }
    }
    return bad.length ? bad.join('; ') : 'ok';
  })()`,
};

/** A-78 4: what a store frame DOES before its shot (scripts/emu_nav.mjs `do <name>`; the browser ring runs the same) - 'ok' | 'none' */
/** the app's own router, as emu_nav `go` moves it (a POP with a fresh key), the place's state kept */
const GO = `const go = (x, st) => { const s = { key: Math.random().toString(36).slice(2, 8), usr: st }; history.pushState(s, '', x); dispatchEvent(new PopStateEvent('popstate', { state: s })); };`;
const MARK = (on) => `const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); const top = (css) => Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden) ' + css)).filter((e) => e.getClientRects().length > 0).pop();
    ${GO}
    for (const c of [242, 111, 98]) { go('/monasteries/' + c); const b = () => (location.pathname.endsWith('/' + c) ? top('[data-testid="visited"]') : null); for (let i = 0; i < 40 && !b(); i++) await wait(250); await wait(700);
      if (!b()) return 'none: no card ' + c; if (b().dataset.on !== '${on}') b().click(); for (let i = 0; i < 20 && b()?.dataset.on !== '${on}'; i++) await wait(250); if (b()?.dataset.on !== '${on}') return 'none: card ' + c + ' not ${on}'; }
    go('/monasteries'); for (let i = 0; i < 40; i++) { if (top('[data-testid^="mrow-"]')) return 'ok'; await wait(250); } return 'none: no list';`;
export const ACTIONS = {
  /** cloud_50 S402 (B, CLOUD_RULES 8b): before every shot - each «Продовжити читання» card on the page on top dismissed (its ✕: the place left
   *  by a frame's reading, its title in the language of the pass before), «Головна» back at its top - 'ok' | 'none: <what stayed>' */
  clearReading: `(async () => {
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const vis = (e) => e.getClientRects().length > 0 && !e.closest('.ion-page-hidden');
    const xs = () => Array.from(document.querySelectorAll('[data-testid="continue-dismiss"], [data-testid="home-continue-dismiss"]')).filter(vis);
    for (let i = 0; i < 10 && xs().length; i++) { xs()[0].click(); await wait(500); }
    for (const h of Array.from(document.querySelectorAll('.home__list')).filter(vis)) await h.closest('ion-content')?.scrollToTop(0);
    await wait(300);
    // cloud_52 (ios 52119929227, iPhone en 01: «Location is unavailable» in view): the simulator had no fix yet when «Головна» asked - its own
    // row «Поруч» is tapped, as a person would, until the place is known (10 s at most; cleanTop judges what stays)
    const near = () => Array.from(document.querySelectorAll('[data-testid="home-locate"]')).find((e) => vis(e) && ${NO_LOC}.some((w) => e.textContent.includes(w)));
    for (let i = 0; i < 5 && near(); i++) { near().click(); await wait(2000); }
    return xs().length ? 'none: ' + xs().length + ' cards stay' : 'ok';
  })()`,
  /** cloud_50 T9: the fixture's quotes of the app's language, the list emptied first (the app's copy-file import, src/state/quotes.tsx) */
  seedQuotes: `(async () => {
    const F = ${QUOTES}; const l = document.documentElement.lang; const file = F[l] || F.uk;
    window.__inokQuotesSeeded = ''; window.dispatchEvent(new CustomEvent('inok-quotes-import', { detail: { file, clear: true } }));
    for (let i = 0; i < 40 && !window.__inokQuotesSeeded; i++) await new Promise((ok) => setTimeout(ok, 150));
    return window.__inokQuotesSeeded === String(file.quotes.length) ? 'ok' : 'none: ' + window.__inokQuotesSeeded;
  })()`,
  /** cloud_51 T12: the fixture's bookmarks of the app's language (the list emptied first; the app's own import seam, src/state/bookmarks.tsx) */
  seedBookmarks: `(async () => {
    const F = ${BOOKMARKS}; const l = document.documentElement.lang; const bookmarks = F[l] || F.uk;
    window.__inokBookmarksSeeded = ''; window.dispatchEvent(new CustomEvent('inok-bookmarks-import', { detail: { bookmarks, clear: true, rel: true } }));
    for (let i = 0; i < 40 && !window.__inokBookmarksSeeded; i++) await new Promise((ok) => setTimeout(ok, 150));
    return window.__inokBookmarksSeeded === String(bookmarks.length) ? 'ok' : 'none: ' + window.__inokBookmarksSeeded;
  })()`,
  /** cloud_51 T12 (SPEC §3, scripture frame): the same bookmarks, the first one at Mt 5:5 - its ribbon in the chapter's frame */
  seedBookmarks55: `(async () => {
    const F = ${BOOKMARKS}; const l = document.documentElement.lang; const bookmarks = (F[l] || F.uk).map((b, i) => (i ? b : { ...b, code: 'Mt', ch: 5, v: 5 }));
    window.__inokBookmarksSeeded = ''; window.dispatchEvent(new CustomEvent('inok-bookmarks-import', { detail: { bookmarks, clear: true, rel: true } }));
    for (let i = 0; i < 40 && !window.__inokBookmarksSeeded; i++) await new Promise((ok) => setTimeout(ok, 150));
    return window.__inokBookmarksSeeded === String(bookmarks.length) ? 'ok' : 'none: ' + window.__inokBookmarksSeeded;
  })()`,
  /** cloud_51 T12 (SPEC §3, article frames; replaces raPara2 - after A-262 paragraph 2 is the subtitle): reading aloud, stepped to the FIRST
   *  paragraph of the lead and paused there, the article's title at the top of the text, the follow NOT stopped (no wheel: «↓ До місця читання»
   *  never shows). Paused: a voice going on moves the lit paragraph and the follow with it (browser ring + QUESTIONS cloud_51) */
  raLead: `(async () => {
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const vis = (e) => e.getClientRects().length > 0 && !e.closest('.ion-page-hidden');
    const a = Array.from(document.querySelectorAll('[data-testid="article"]')).filter(vis).pop(); if (!a) return 'none: no article';
    const first = a.querySelector('.aview__lead [data-ra]') || a.querySelector('.aview__body [data-ra]'); if (!first) return 'none: no lead';
    const want = first.getAttribute('data-ra');
    const top = () => Array.from(document.querySelectorAll('[data-testid="ra-listen"]')).filter(vis).pop();
    if (!document.querySelector('[data-testid="ra-bar"]')) { const b = top(); if (!b) return 'none: no listen'; b.click(); await wait(2500); }
    if (!document.querySelector('[data-testid="ra-bar"]')) return 'none: no bar';
    const lit = () => Array.from(a.querySelectorAll('.ra-hl')).map((e) => e.getAttribute('data-ra'));
    // stepped to it and PAUSED there (the voice would go on to the next paragraph and the follow with it - the title would leave the frame)
    const state = () => document.querySelector('[data-testid="ra-bar"]')?.getAttribute('data-state');
    for (let i = 0; i < 60; i++) {
      if (lit().includes(want)) { if (state() !== 'playing') break; document.querySelector('[data-testid="ra-toggle"]')?.click(); await wait(500); continue; }
      const at = Number(lit()[0] ?? -1); document.querySelector(at > Number(want) ? '[data-testid="ra-prev"]' : '[data-testid="ra-next"]')?.click(); await wait(700); }
    const ok = lit().includes(want) && state() !== 'playing' && !!document.querySelector('[data-testid="ra-voice"]');
    await wait(1500); // the follow's own smooth scroll to the lit paragraph (ReadAloud: centre, once per step) ends first
    // the title at the top of the text: the article's own scroller to the title (a programmatic scroll; the follow stays on)
    const pane = a.closest('.split__pane'); const sc = pane || await a.closest('ion-content')?.getScrollElement();
    const title = a.querySelector('.card__title');
    // the edge = the shown page's header bottom (a content under a translucent header starts at 0); twice - a header that hides on a downward
    // scroll moves the text by its own height (readerFrame RUN 11)
    const edge = () => { const pg = Array.from(document.querySelectorAll('ion-tabs ion-router-outlet > .ion-page')).filter((p) => !p.classList.contains('ion-page-hidden')).pop(); // = articleTop's edge
      return pg?.querySelector('ion-header')?.getBoundingClientRect().bottom ?? 0; };
    for (let k = 0; k < 2 && sc && title; k++) { sc.scrollTop += title.getBoundingClientRect().top - edge() - 8; await wait(600); }
    return ok ? 'ok' : 'none: lit ' + lit().join(',') + ' want ' + want;
  })()`,
  /** cloud_50 T9 (scripture frame): the reader = the app language's text + Church Slavonic «поруч», by verses; ok once the fixture's ❝ marks
   *  and the cs lines are drawn (Mt 5:3) */
  readerFrame: `(async () => {
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const pg = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)')).filter((p) => p.querySelector('[data-testid="bible-chapter"]')).pop();
    if (!pg) return 'none: no chapter';
    const l = document.documentElement.lang;
    const ready = () => pg.querySelector('[data-v="3"] .q-u') && pg.querySelector('[data-v="3"] [lang="cu-Cyrs"]');
    if (!ready()) {
      const b = pg.querySelector('[data-testid="rd-settings"]'); if (!b) return 'none: no settings'; b.click(); await wait(900);
      const panel = document.querySelector('[data-testid="reader-panel"]:not(.overlay-hidden)'); if (!panel) return 'none: no panel';
      const tap = (id) => { const e = panel.querySelector('[data-testid="' + id + '"]'); if (e && e.getAttribute('aria-checked') !== 'true') e.click(); return !!e; };
      tap('rp-text-' + l); await wait(300); tap('rp-second-cs'); await wait(300);
      await panel.dismiss(); await wait(1200);
    }
    // a phone shows verse 1 + its cs over a whole screen: start the frame at verse 3 (the quotes ❝ 5:3 and 5:8 in view; emulator
    // 49280407518 phone frame had 5:3 under the edge); a tablet's two columns start at the top
    const c = pg.querySelector('ion-content'); const v3 = pg.querySelector('[data-v="3"]');
    // RUN 10 (every phone 02: verse 3 and its ❝ under the reader's FIXED line «‹ Мф. 5 › Aa»): the top edge = that line's bottom
    const edge = () => { const l = pg.querySelector('[data-testid="rd-line"]'); return l ? l.getBoundingClientRect().bottom : (c ? c.getBoundingClientRect().top : 0); };
    // cloud_50 R2 (ru phone 02 stood at verse 1 after an ok): the place is set, then checked 600 ms later, up to 3 times
    // RUN 11 (App Store iphone63: «out 62 line 115»): scrolling DOWN hides the header and the content moves up by it (+ the notch), so
    // the place is reached in two DOWNWARD moves - short of it first (the header hides), then the rest with the header already gone; an
    // upward move would bring the header back
    for (let k = 0; k < 3; k++) {
      if (innerWidth < 600 && c && v3) {
        const sc = await c.getScrollElement();
        sc.scrollTop += v3.getBoundingClientRect().top - edge() - 8 - 160; await wait(600);
        sc.scrollTop += v3.getBoundingClientRect().top - edge() - 8;
      } else c?.scrollToTop(0);
      await wait(600);
      if (!(innerWidth < 600 && v3) || Math.abs(v3.getBoundingClientRect().top - edge() - 8) < 40) break;
    }
    return ready() ? 'ok' : 'none: marks ' + !!pg.querySelector('.q-u') + ' cs ' + !!pg.querySelector('[lang="cu-Cyrs"]');
  })()`,
  /** cloud_52 T13a (FRAMES §4): the reader in ONE text, the interface's own (the scripture frame leaves two) */
  readerOne: `(async () => {
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const pg = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)')).filter((p) => p.querySelector('[data-testid="bible-chapter"]')).pop(); if (!pg) return 'none: no chapter';
    const b = pg.querySelector('[data-testid="rd-settings"]'); if (!b) return 'none: no settings'; b.click(); await wait(900);
    const panel = document.querySelector('[data-testid="reader-panel"]:not(.overlay-hidden)'); if (!panel) return 'none: no panel';
    const tap = (id) => { const e = panel.querySelector('[data-testid="' + id + '"]'); if (e && e.getAttribute('aria-checked') !== 'true') e.click(); return !!e; };
    const ok = tap('rp-text-' + document.documentElement.lang); await wait(300); const two = tap('rp-second-none'); await wait(300);
    await panel.dismiss(); await wait(1200);
    return ok && two ? 'ok' : 'none: no choice';
  })()`,
  /** verse 26 tapped, the row «Паралельні місця» of its bar: the sheet open, every place with its words; `closeSheet` after the shot */
  parallels: `(async () => {
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); const open = () => document.querySelector('ion-modal[data-testid="par"]:not(.overlay-hidden)');
    const pg = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)')).filter((p) => p.querySelector('[data-testid="bible-chapter"]')).pop(); const v = pg?.querySelector('[data-testid="rv-26"]'); if (!v) return 'none: no verse';
    if (!open()) {
      v.scrollIntoView({ block: 'center' }); await wait(500);
      const row = () => Array.from(document.querySelectorAll('[data-testid="qpick-par"]')).find((e) => e.getClientRects().length > 0);
      if (!row()) v.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: 1, clientY: 1 }));
      for (let i = 0; i < 20 && !row(); i++) await wait(250);
      if (!row()) return 'none: no row'; row().click(); await wait(1200);
    }
    for (let i = 0; i < 40; i++) { const w = Array.from(open()?.querySelectorAll('.bs__verse') ?? []); if (w.length >= 6 && w.every((e) => e.textContent.trim().length > 3)) return 'ok'; await wait(250); }
    return 'none: no words';
  })()`,
  /** cloud_54 T7 (/app/versions/ 1.0.26): the reader at Mt 5:5, the form «Нова закладка на Мф. 5:5» opened by the verse's own menu, the keyboard down */
  newBookmark55: `(async () => {
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); const form = () => document.querySelector('ion-modal[data-testid="bm-new"]:not(.overlay-hidden)');
    window.dispatchEvent(new CustomEvent('inok-bookmarks-import', { detail: { bookmarks: [], clear: true, rel: true } })); await wait(1200);
    const pg = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)')).filter((p) => p.querySelector('[data-testid="bible-chapter"]')).pop(); const v = pg?.querySelector('[data-testid="rv-5"]'); if (!v) return 'none: no verse';
    const seen = (id) => Array.from(document.querySelectorAll('[data-testid="' + id + '"]')).find((e) => e.getClientRects().length > 0);
    if (!form()) {
      v.scrollIntoView({ block: 'start' }); await wait(500);
      if (!seen('qpick-mark')) v.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: 1, clientY: 1 }));
      for (let i = 0; i < 20 && !seen('qpick-mark'); i++) await wait(250);
      if (!seen('qpick-mark')) return 'none: no «Закладка» in the menu'; seen('qpick-mark').click(); await wait(1200);
      if (!form() && seen('bm-add')) { seen('bm-add').click(); await wait(1200); }
    }
    document.activeElement?.blur?.(); await wait(400); const f = form(); const c = f?.querySelector('[data-testid="bm-new-cancel"]')?.getBoundingClientRect();
    return f && f.textContent.includes('5:5') && c && c.height > 0 && c.bottom <= innerHeight ? 'ok' : 'none: ' + (f ? f.textContent.slice(0, 60) : 'no form');
  })()`,
  /** cloud_54 T7: «Налаштування», the row «Екран не гасне» whole in view, its switch on */
  awakeRow: `(async () => {
    const e = Array.from(document.querySelectorAll('[data-testid="more-awake"]')).find((x) => x.getClientRects().length > 0); if (!e) return 'none: no row';
    e.scrollIntoView({ block: 'center' }); await new Promise((ok) => setTimeout(ok, 600)); const r = e.getBoundingClientRect();
    return r.top > 60 && r.bottom < innerHeight - 60 && e.querySelector('ion-toggle')?.checked ? 'ok' : 'none: ' + Math.round(r.top) + '-' + Math.round(r.bottom);
  })()`,
  closeSheet: `(async () => { for (const m of document.querySelectorAll('ion-modal:not(.overlay-hidden)')) await m.dismiss();
    Array.from(document.querySelectorAll('[data-testid="qpick-close"]')).find((e) => e.getClientRects().length > 0)?.click(); await new Promise((ok) => setTimeout(ok, 600)); return 'ok'; })()`,
  /** the kept place of the frames (Mt 10:14), read as a person reads it: the chapter opened at the verse, then «Писання» again */
  seedPlace: `(async () => {
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); const top = (css) => Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden) ' + css)).filter((e) => e.getClientRects().length > 0).pop();
    ${GO}
    go('/bible/mt/10', { v: 14 }); for (let i = 0; i < 60 && !top('[data-testid="rv-14"]'); i++) await wait(250); if (!top('[data-testid="rv-14"]')) return 'none: no chapter'; await wait(2500);
    go('/bible'); for (let i = 0; i < 40; i++) { const e = top('[data-testid="bible-continue-open"]'); if (e) return /10:1[345]/.test(e.textContent) ? 'ok' : 'none: ' + e.textContent; await wait(250); }
    return 'none: no place';
  })()`,
  /** FRAMES §5 «visited»: the three lavras marked «Я тут був» (cloud_41's frame), the list again; `unvisitLavras` after the shot */
  visitLavras: `(async () => { ${MARK(1)} })()`,
  unvisitLavras: `(async () => { ${MARK(0)} })()`,
  /** cloud_52 (A-285, the «search» frames): the Scripture search for «любов» / «любовь» / «love», its marks and its numbers */
  searchLove: `(async () => {
    const q = { uk: 'любов', ru: 'любовь', en: 'love' }[document.documentElement.lang] || 'любов'; const top = '.ion-page:not(.ion-page-hidden) ';
    const bar = Array.from(document.querySelectorAll(top + '[data-testid="bs-field"]')).pop(); if (!bar) return 'none: no field';
    const input = await bar.getInputElement(); input.value = q; input.dispatchEvent(new Event('input', { bubbles: true }));
    for (let i = 0; i < 40; i++) { await new Promise((ok) => setTimeout(ok, 250));
      if (document.querySelector(top + '.bs__hit mark') && /\\d/.test(document.querySelector(top + '[data-testid="bs-scope-all"]')?.textContent ?? '')) { document.activeElement?.blur?.(); return 'ok'; } }
    return 'none: no hits';
  })()`,
  /** phone frame 03: the map fitted to the three lavras' bounds, the padding = a lavra pin's drawn size + 24 dp air + whatever sits over that edge */
  fitLavras: `(() => {
    const m = window.__inokMap; const fs = m?.getSource('lavras')?.serialize().data?.features ?? [];
    if (fs.length < 2) return 'none';
    const c = m.getContainer().getBoundingClientRect(); const im = m.getImage(fs[0].properties.icon);
    const w = im.data.width / im.pixelRatio, h = im.data.height / im.pixelRatio;
    const pad = { top: h + 24, bottom: 24, left: w / 2 + 24, right: w / 2 + 24 };
    Array.from(m.getContainer().closest('.map-pane')?.children ?? []).filter((e) => !e.classList.contains('map-canvas') && e.getClientRects().length > 0)
      .concat(Array.from(m.getContainer().querySelectorAll('.maplibregl-ctrl'))).forEach((e) => {
        const r = e.getBoundingClientRect();
        if (r.width < c.width * 0.3) { if (r.left + r.width / 2 > c.left + c.width / 2) pad.right = Math.max(pad.right, c.right - r.left + w / 2 + 8); else pad.left = Math.max(pad.left, r.right - c.left + w / 2 + 8); }
        else if (r.top + r.height / 2 < c.top + c.height / 2) pad.top = Math.max(pad.top, r.bottom - c.top + h + 8);
        else pad.bottom = Math.max(pad.bottom, c.bottom - r.top + 8);
      });
    const xs = fs.map((f) => f.geometry.coordinates[0]), ys = fs.map((f) => f.geometry.coordinates[1]);
    m.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: pad, duration: 0 });
    return 'ok';
  })()`,
  /** CD S521 (QUESTIONS 4 of cloud_52), the Play phone alone: ONE drag to the right that brings the circle cut by the left edge whole into view (8 dp of
   *  air), only while every mark in view stays whole and the lavras stay clear of what lies over the map; else the map stays as it was. Always 'ok …' */
  mapWest: `(() => {
    const m = window.__inokMap; if (!m?.getLayer('clusters')) return 'ok'; const w = m.getContainer().getBoundingClientRect().width;
    const step = m.getPaintProperty('clusters', 'circle-radius'); // ['step', count, r0, n1, r1, n2, r2]: THE app's own sizes
    const radius = (n) => { let r = step[2]; for (let i = 3; i < step.length; i += 2) if (n >= step[i]) r = step[i + 1]; return r + (m.getPaintProperty('clusters', 'circle-stroke-width') ?? 0); };
    const marks = () => m.queryRenderedFeatures({ layers: ['clusters', 'points'].filter((x) => m.getLayer(x)) }).map((f) => { const x = m.project(f.geometry.coordinates).x, r = f.properties.point_count ? radius(f.properties.point_count) : 14; return { l: x - r, r: x + r }; });
    const cut = marks().filter((k) => k.l < 0 && k.r > 0); if (!cut.length) return 'ok';
    const dx = Math.ceil(8 - Math.min(...cut.map((k) => k.l)));
    if (marks().some((k) => k.r <= w && k.r + dx > w)) return 'ok';
    m.panBy([-dx, 0], { duration: 0 });
    if (${LAVRAS} !== 'ok') m.panBy([dx, 0], { duration: 0 });
    return 'ok';
  })()`,
  /** cloud_38 NOTE 9: the smallest scroll (cloud_40: within the page's whole room) at which no row, heading or tile of the page is cut by the tab bar or the header */
  wholeRows: `(async () => {
    const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
    // cloud_39: during a page transition TWO pages are shown - wait for one (<= 4 s). cloud_40 (NOTE 3 of REVIEW cloud_39, E14): the Android
    // WebView's tablet home answered 'none' on every frame with no reason - a page that never leaves the «shown» set must not stop the
    // frame: then the page measured is the one the check reads (rowsWhole: the LAST shown), and every 'none' now says WHY
    const shown = () => Array.from(document.querySelectorAll('ion-tabs ion-router-outlet > .ion-page')).filter((x) => !x.classList.contains('ion-page-hidden'));
    for (let i = 0; i < 20 && shown().length > 1; i++) await wait(200);
    const pages = shown().length;
    const pg = shown().pop();
    const ct = pg?.querySelector('ion-content'); if (!ct) return 'none: no page (' + pages + ' shown)';
    // the atoms of a frame: list rows, headings, the calendar, each tile's icon and caption (a tile's own top padding may go under the header)
    const atomsNow = () => Array.from(pg.querySelectorAll('ion-item, .home__h, ion-list-header, .cal, .tile > ion-icon, .tile > span:not(.tile__dot)')).filter((e) => e.getClientRects().length > 0)
      .map((e) => { const b = e.getBoundingClientRect(); return [b.top, b.bottom]; }); // exact: rowsWhole reads the same unrounded boxes
    const key = (a) => JSON.stringify(a.map(([t, b]) => [Math.round(t), Math.round(b)]));
    // cloud_39 (screens run 2): rows that arrive late (the live list, the A-128 blocks) moved the page AFTER the scroll - the layout must stand
    // still for 400 ms first (at most 6 s), and the result is read back after the scroll ('none' = the caller asks again)
    let atoms = atomsNow();
    for (let i = 0; i < 15; i++) { await wait(400); const a = atomsNow(); if (key(a) === key(atoms)) break; atoms = a; }
    const tb = document.querySelector('ion-tab-bar')?.getBoundingClientRect(); const cr = ct.getBoundingClientRect();
    const top = cr.top, bottom = Math.min(cr.bottom, tb && tb.height > 0 ? tb.top : innerHeight);
    const cut = (at, sc) => at.some(([t, b]) => (t - sc < top - 1 && b - sc > top + 1) || (t - sc < bottom - 1 && b - sc > bottom + 1));
    const el = await ct.getScrollElement();
    const room = el.scrollHeight - el.clientHeight - el.scrollTop; // how far the page CAN still scroll down
    // cloud_40 (ios run 1, the iPad App Store home frames: «CUT at 1299» x6): both edges clean at once happens only where a heading's air
    // meets each edge - 0 ... 200 px often holds no such pair (it depends on the live rows); the SMALLEST clean scroll in the page's whole room
    for (let sc = 0; sc <= Math.max(0, room); sc++) if (!cut(atoms, sc)) {
      const from = el.scrollTop;
      if (sc) { await ct.scrollByPoint(0, sc, 0); await wait(300); if (Math.abs(el.scrollTop - from - sc) > 1) el.scrollTop = from + sc; } // cloud_40: a WebView that ignored the call
      await wait(300);
      return cut(atomsNow(), 0) ? 'none: still cut after a scroll of ' + sc + ' (moved ' + Math.round(el.scrollTop - from) + ', ' + pages + ' shown)' : 'ok';
    }
    return 'none: no clean scroll within ' + Math.round(room) + ' px (' + pages + ' shown, ' + atoms.length + ' atoms, edges ' + Math.round(top) + '/' + Math.round(bottom) + ')';
  })()`,
  /** tablet frame 06: the selected article's row of the list in view (its centre), «Показати більше» until it is there (at most 15 pages) */
  showSelected: `(async () => {
    const id = new URLSearchParams(location.search).get('id'); if (!id) return 'none';
    const pages = () => Array.from(document.querySelectorAll('ion-tabs ion-router-outlet > .ion-page')).filter((p) => !p.classList.contains('ion-page-hidden'));
    const inView = (e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; };
    for (let i = 0; i < 40; i++) { // a page transition may still show two pages: every shown copy of the row is scrolled, the answer is read back
      const rows = pages().map((p) => p.querySelector('[data-testid="arow-' + id + '"]')).filter(Boolean);
      rows.forEach((r) => r.scrollIntoView({ block: 'center' }));
      await new Promise((ok) => setTimeout(ok, 600));
      if (rows.length && pages().every((p) => { const r = p.querySelector('[data-testid="arow-' + id + '"]'); return r && inView(r); })) {
        // NOTE 7 (REVIEW cloud_37): the list then starts on a WHOLE row - the row cut by the top edge is scrolled fully into view
        for (const p of pages()) {
          const all = Array.from(p.querySelectorAll('[data-testid^="arow-"]')).filter((r) => r.getClientRects().length > 0); if (!all.length) continue;
          const ct = all[0].closest('ion-content'); const pin = ct.querySelector('.list-pin');
          const top = Math.max(ct.getBoundingClientRect().top, pin ? pin.getBoundingClientRect().bottom : -1e9);
          const first = all.find((r) => r.getBoundingClientRect().bottom > top + 1); const d = first ? first.getBoundingClientRect().top - top : 0;
          // the scroller: a two-pane page's list pane (SplitContent), else the page's own content
          const pane = all[0].closest('.split__pane');
          if (d < -1) { if (pane) pane.scrollTop += d; else await ct.scrollByPoint(0, d, 0); }
        }
        await new Promise((ok) => setTimeout(ok, 400));
        return pages().every((p) => { const r = p.querySelector('[data-testid="arow-' + id + '"]'); return r && inView(r); }) ? 'ok' : 'none';
      }
      const more = pages().pop()?.querySelector('[data-testid="articles-more"]');
      if (!rows.length && more && !more.disabled && i % 3 === 0) { more.scrollIntoView({ block: 'end' }); more.click(); }
      await new Promise((ok) => setTimeout(ok, 400));
    }
    return 'none';
  })()`,
  /** cloud_48 (T11, the iPad's 10-chronicle): the year's FIRST entry open beside the list (`?a=<its id>` = the address its date button
   *  opens), the news' title drawn in the detail pane - no half-empty two-pane frame (as Play's tablet 08-tags with `a=`). The address is
   *  set as `nav go` sets one, never by a tap: after an IN-APP navigation the tools' next pushState + popstate drew nothing (cloud_48 E17) */
  chronOpen: `(async () => {
    const shown = () => Array.from(document.querySelectorAll('ion-tabs ion-router-outlet > .ion-page')).filter((p) => !p.classList.contains('ion-page-hidden')).pop();
    const e = shown()?.querySelector('[data-testid="chronicle"] [data-testid^="chron-entry-"]'); if (!e) return 'none: no entry';
    if (!new URLSearchParams(location.search).get('a')) { const st = { key: Math.random().toString(36).slice(2, 8) };
      history.pushState(st, '', '/articles/chronicle?a=' + e.dataset.testid.slice('chron-entry-'.length)); dispatchEvent(new PopStateEvent('popstate', { state: st })); }
    for (let i = 0; i < 50; i++) {
      const t = shown()?.querySelector('.split__pane [data-testid="article"] .card__title');
      if (t && t.textContent.trim()) return 'ok';
      await new Promise((ok) => setTimeout(ok, 200));
    }
    const det = shown()?.querySelector('.split__detail');
    return 'none: no article beside the list (' + location.pathname + location.search + ' | ' + (det ? det.textContent.trim().slice(0, 80) : 'no detail pane') + ')';
  })()`,
};
