// ra_back.js - cloud_52 T11 (A-283) device check with the REAL voice, ONE source for emu_readaloud.sh (Android) and ios_sim_tour.sh a3_cloud49_ra
// (iPhone): the text is being read -> «Ще» -> the player's line is the button -> the text again, the lit paragraph inside the screen, the voice
// playing the whole time and further on. One line: «ok ...» | «FAIL ...».
(async () => {
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const bar = () => document.querySelector('[data-testid=ra-bar]');
  const page = () => Array.from(document.querySelectorAll('ion-tabs ion-router-outlet > .ion-page')).filter((p) => !p.classList.contains('ion-page-hidden')).pop();
  const at = () => (bar() ? `${bar().dataset.state}#${bar().dataset.index}` : 'gone');
  const seen = [at()]; if (!bar() || bar().dataset.state !== 'playing') return `FAIL not playing (${at()})`;
  document.querySelector('ion-tab-button[tab="more"]').click(); await wait(2500); seen.push(at());
  const go = document.querySelector('[data-testid=ra-go]'); if (!go) return `FAIL no way back on «Ще» (${seen.join(' ')})`;
  go.click(); let lit = null;
  for (let i = 0; i < 20 && !lit; i++) { await wait(300); const c = page()?.querySelector('ion-content')?.getBoundingClientRect(); const e = page()?.querySelector('.ra-hl'); const r = e?.getBoundingClientRect();
    if (c && r && r.height > 0 && r.top < c.bottom - 40 && r.bottom > c.top + 20) lit = { at: Math.round(((r.top + r.bottom) / 2 - c.top) / c.height * 100), at_index: at() }; }
  seen.push(at()); await wait(1500); seen.push(at());
  const ok = lit && !document.querySelector('[data-testid=ra-go], [data-testid=ra-back]') && seen.every((s) => s.startsWith('playing#'));
  return `${ok ? 'ok' : 'FAIL'} lit ${lit ? lit.at + ' % of the screen' : 'not in view'}; player ${seen.join(' ')}`;
})()
