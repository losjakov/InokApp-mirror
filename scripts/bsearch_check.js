// bsearch_check.js - cloud_50 T4 (A-247) device check, ONE source for emu_chapter.sh (Android) and ios_sim_tour.sh a3_cloud50 (iPhone).
// On «Святе Письмо» (/bible): the worst case - 3 words, a text whose index is not built yet (the first search after the start) - then a
// second search; the time from the typed query to the first hit, MINUS the 250 ms typing pause (the search's own time; A-247: first <= 1.5 s,
// next <= 300 ms), and the longest frame while the first search runs (the worker: typing never waits). -> «ok|slow first=.. next=.. jank=.. hits=.. worker=..» (the verdict here: ONE rule for both walks)
(async () => {
  const PAUSE = 250;
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const page = () => Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)')).pop();
  const bar = page() && page().querySelector('[data-testid=bs-field]'); if (!bar) return 'no field';
  const input = await bar.getInputElement();
  let jank = 0, last = performance.now(), on = true;
  const tick = (t) => { jank = Math.max(jank, t - last); last = t; if (on) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const ask = async (q, first) => {
    const pg = page();
    input.value = q; input.dispatchEvent(new Event('input', { bubbles: true }));
    let t0 = performance.now(), pause = PAUSE;
    // the queries are Ukrainian; the text chip follows the app language (the emulator runs in English -> «Nothing found», emulator
    // 49259357167): the chips show with the query - «Українська» pressed, the cold time counted from that press (no typing pause)
    if (first) {
      let uk = null;
      for (let i = 0; i < 100 && !uk; i++) { await wait(10); uk = pg.querySelector('[data-testid=bs-text-uk]'); }
      if (uk && uk.getAttribute('aria-pressed') !== 'true') { uk.click(); t0 = performance.now(); pause = 0; }
    }
    for (let i = 0; i < 400; i++) {
      await wait(10);
      const h = pg.querySelector('[data-testid=bs-results] .bs__hit'); const c = pg.querySelector('[data-testid=bs-count]');
      // 1.0.25: the last rows stay while the next search runs (`aria-busy`), the count is empty meanwhile
      if (h && c && !pg.querySelector('[data-testid=bs-results][aria-busy]') && (first || c.textContent !== ask.prev)) { ask.prev = c.textContent; return { ms: Math.round(performance.now() - t0 - pause), n: pg.querySelectorAll('.bs__hit').length }; }
    }
    return { ms: -1, n: 0 };
  };
  const a = await ask('блаженні вбогі духом', true);
  on = false;
  await wait(400);
  const b = await ask('царство небесне наблизилося', false);
  const w = typeof Worker === 'function' ? 'yes' : 'no';
  const ok = a.ms >= 0 && a.ms <= 1500 && b.ms >= 0 && b.ms <= 300 && a.n > 0 && b.n > 0;
  return (ok ? 'ok' : 'slow') + ' first=' + a.ms + ' next=' + b.ms + ' jank=' + Math.round(jank) + ' hits=' + a.n + '/' + b.n + ' worker=' + w;
})()
