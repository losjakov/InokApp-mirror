// sel_facts.js - cloud_50 R1 (CD acceptance of run 7: T3 «no bar» on every iOS walk, the step said only bar / no bar). ONE source for the
// selection step of ios_sim_tour.sh (iPhone + iPad) and the browser test (screens/v1023.spec.ts). the MODE token below is replaced before the eval:
//   plant - a Range planted by script in verse 5 (words 2..28 of its first long text node), then the facts after 1200 ms
//   arm   - the facts counter armed, the current selection cleared; answers «x,y» = the centre of a word of verse 5 in CSS px (the real
//           long press of the walk goes there: idb ui tap --duration)
//   read  - the facts now
// Facts: bar=<buttons of OUR bar> coll=<isCollapsed> len=<selected chars> in=<the selection is inside verse 5> chg=<selectionchange events
// since armed> app=<changes the app handled / its owner()> tnode=<the planted text node still in the page> us=<-webkit-user-select of the
// verse and every ancestor whose value is not auto/inherit, «tag.class:value» joined by >> > menu=<the verse bar / a toast in view>
(async () => {
  const MODE = '__MODE__';
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // the verse ON SCREEN: `.ion-page:not(.ion-page-hidden) X` also matches X inside a HIDDEN inner page (the tabs' own page is not hidden) -
  // ios run 8 (oldest iPad, after the T7 chapter walk): the hidden mt/6 page's verse was taken -> len=0, the press at its empty rect
  const e = Array.from(document.querySelectorAll('[data-testid=bible-chapter] [data-v="5"]')).filter((x) => !x.closest('.ion-page-hidden') && x.getClientRects().length > 0).pop();
  if (!e) return 'no verse';
  const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT, { acceptNode: (t) => (t.textContent.trim().length > 30 ? 1 : 3) });
  const t = w.nextNode(); if (!t) return 'no text';
  if (MODE !== 'read') {
    getSelection().removeAllRanges(); await wait(150);
    window.__selChg = 0; window.__selT = t; window.__inokSel = { n: 0, owner: '-' };
    if (!window.__selOn) { window.__selOn = true; document.addEventListener('selectionchange', () => { window.__selChg = (window.__selChg || 0) + 1; }); }
  }
  if (MODE === 'arm') {
    const r = document.createRange(); const s = t.textContent; const a = s.search(/\S{4,}/); r.setStart(t, a); r.setEnd(t, a + 3);
    e.scrollIntoView({ block: 'center' }); await wait(400);
    const b = r.getBoundingClientRect(); return Math.round(b.left + b.width / 2) + ',' + Math.round(b.top + b.height / 2);
  }
  if (MODE === 'plant') {
    const r = document.createRange(); r.setStart(t, 2); r.setEnd(t, 28); getSelection().addRange(r); await wait(1200);
  }
  const sel = getSelection(); const bar = document.querySelector('[data-testid=selbar]');
  const us = [];
  for (let x = e; x && x !== document.documentElement; x = x.parentElement) {
    const c = getComputedStyle(x); const v = c.webkitUserSelect || c.userSelect;
    if (v && v !== 'auto' && v !== 'inherit') us.push(x.tagName.toLowerCase() + (x.classList[0] ? '.' + x.classList[0] : '') + ':' + v);
  }
  const app = window.__inokSel || { n: 0, owner: '-' };
  const out = {
    bar: bar ? bar.querySelectorAll('button').length : 0, coll: sel.isCollapsed, len: sel.toString().length,
    in: sel.rangeCount > 0 && e.contains(sel.getRangeAt(0).commonAncestorContainer), chg: window.__selChg || 0, app: app.n + '/' + app.owner,
    tnode: window.__selT ? window.__selT.isConnected : '-', us: us.join('>>') || 'none',
    menu: (document.querySelector('[data-testid=qpick-add]') ? 'versebar' : '') + (document.querySelector('ion-toast:not(.overlay-hidden)') ? '+toast' : '') || 'none',
  };
  return Object.entries(out).map(([k, x]) => k + '=' + x).join(' ');
})()
