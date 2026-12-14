// quote_check.js - cloud_50 T5 (A-248) device check, ONE source for emu_chapter.sh (Android) and ios_sim_tour.sh a3_cloud50 (iPhone).
// On an open chapter: verse 3 quoted (its number + «В цитати») -> the underline drawn by the device's engine (Android 8 WebView / iOS 15:
// text-decoration-thickness 3px), ❝ before the first word, no ground on the verse; the toast with its button still shown at 5 s; the native
// screen-reader answer (InokQuote.reader). -> «n=.. line=.. thick=.. mark=.. bg=.. toast5s=.. reader=..»
(async () => {
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const pg = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)')).filter((p) => p.querySelector('[data-testid=bible-chapter]')).pop();
  if (!pg) return 'no chapter';
  const n3 = pg.querySelector('[data-testid=rd-n-3]'); if (!n3) return 'no verse 3';
  n3.click(); await wait(400);
  const add = document.querySelector('[data-testid=qpick-add]'); if (!add) return 'no bar';
  // the 5 s are counted from the toast's OWN appearance (a slow device writes the quote later); never / gone@<ms since it showed>
  const up = () => { const t = document.querySelector('ion-toast[data-testid=quote-toast]'); return !!t && !t.classList.contains('overlay-hidden'); };
  const c0 = performance.now(); add.click();
  let t0 = 0; for (let i = 0; i < 80 && !t0; i++) { if (up()) t0 = performance.now(); else await wait(50); }
  await wait(Math.max(0, 800 - (performance.now() - c0)));
  const v = pg.querySelector('[data-v="3"]'); const u = Array.from(v.querySelectorAll('.q-u')); const cs = u[0] ? getComputedStyle(u[0]) : null;
  const mark = v.querySelector('.q-mark');
  const out = { n: u.length, line: cs ? cs.textDecorationLine : '-', thick: cs ? cs.textDecorationThickness : '-',
    mark: !!mark && !!u[0] && (mark.compareDocumentPosition(u[0]) & 4) > 0 ? 'first' : 'no', bg: getComputedStyle(v).backgroundColor.replace(/\s/g, '') };
  if (!t0) out.toast5s = 'never';
  else { let gone = 0; while (!gone && performance.now() - t0 < 5000) { await wait(100); if (!up()) gone = Math.round(performance.now() - t0); } out.toast5s = gone ? 'gone@' + gone : 'shown'; }
  let r = 'none';
  try { const x = await window.Capacitor.Plugins.InokQuote.reader(); r = (x.on ? 'on' : 'off') + '/' + x.ms; } catch (e) { r = 'error ' + e.message; }
  out.reader = r;
  return Object.entries(out).map(([k, x]) => k + '=' + x).join(' ');
})()
