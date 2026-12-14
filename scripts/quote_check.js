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
  add.click(); await wait(800);
  const v = pg.querySelector('[data-v="3"]'); const u = Array.from(v.querySelectorAll('.q-u')); const cs = u[0] ? getComputedStyle(u[0]) : null;
  const mark = v.querySelector('.q-mark');
  const out = { n: u.length, line: cs ? cs.textDecorationLine : '-', thick: cs ? cs.textDecorationThickness : '-',
    mark: !!mark && !!u[0] && (mark.compareDocumentPosition(u[0]) & 4) > 0 ? 'first' : 'no', bg: getComputedStyle(v).backgroundColor.replace(/\s/g, '') };
  await wait(4200);
  const t = document.querySelector('ion-toast[data-testid=quote-toast]');
  out.toast5s = t && !t.classList.contains('overlay-hidden') ? 'shown' : 'gone';
  let r = 'none';
  try { const x = await window.Capacitor.Plugins.InokQuote.reader(); r = (x.on ? 'on' : 'off') + '/' + x.ms; } catch (e) { r = 'error ' + e.message; }
  out.reader = r;
  return Object.entries(out).map(([k, x]) => k + '=' + x).join(' ');
})()
