/* eslint-disable @typescript-eslint/no-unused-expressions -- an expression evaluated in the page by emu_nav / the iOS relay */
// swap_walk.js - cloud_50 T7 (A-250) device walk, ONE source for emu_chapter.sh (Android) and ios_sim_tour.sh a3_cloud50 (iPhone).
// An expression: (box, must, next, prev, n, key) -> a promise of «steps=.. stuck=.. frames=.. blank=.. off=.. iso=.. moved=.. maxms=..».
// Steps n times › then n times ‹ (prev = '' -> one system Back, which must return the previous path); a rAF probe counts every frame
// without `must` in the shown box (blank), with an arrow disabled (off), with an ISO date line (iso), with an Ionic page moving (moved).
(async (box, must, next, prev, n, key) => {
  const pick = () => Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)')).map((p) => p.querySelector('[data-testid=' + box + ']')).filter(Boolean).pop();
  const kOf = () => key === 'path' ? location.pathname : ((pick() || {}).dataset || {})[key];
  const r = { steps: 0, stuck: 0, frames: 0, blank: 0, off: 0, iso: 0, moved: 0, maxms: 0 }; let on = true;
  const loop = () => {
    const b = pick(); r.frames++;
    if (!b || !b.querySelector(must)) r.blank++;
    if (b && Array.from(b.querySelectorAll('.cal-step__arrow, [data-testid^=rd-]')).some((x) => x.disabled)) r.off++;
    if (b && Array.from(b.querySelectorAll('.cal-step__line')).some((x) => /^\s*\d{4}-\d{2}-\d{2}\s*$/.test(x.textContent))) r.iso++;
    if (Array.from(document.querySelectorAll('.ion-page')).some((p) => { const t = getComputedStyle(p).transform; return t !== 'none' && t !== 'matrix(1, 0, 0, 1, 0, 0)'; })) r.moved++;
    if (on) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const step = async (id) => {
    const k0 = kOf(), t0 = Date.now(); const b = pick(); const btn = b && b.querySelector('[data-testid=' + id + ']');
    if (!btn) { r.stuck++; return; }
    btn.click();
    while (Date.now() - t0 < 8000) { const bb = pick(); if (kOf() !== k0 && bb && bb.dataset.ready !== '0' && bb.querySelector(must)) break; await wait(16); }
    r.maxms = Math.max(r.maxms, Date.now() - t0); if (kOf() === k0) r.stuck++; else r.steps++; await wait(250);
  };
  const p0 = location.pathname;
  for (let i = 0; i < n; i++) await step(next);
  if (prev) { for (let i = 0; i < n; i++) await step(prev); }
  else { const want = location.pathname; history.back(); await wait(1500); r.back = (location.pathname !== want ? location.pathname : 'stayed') + ' from ' + p0; }
  on = false;
  return Object.entries(r).map(([k, v]) => k + '=' + v).join(' ');
})
