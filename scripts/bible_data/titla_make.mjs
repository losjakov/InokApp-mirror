// S509: the titla table - cs word (normalised) -> its civil word, from the two editions of the same verses, aligned word by word (DP, 1-2 / 2-1 joins)
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
const C = 'D:/Developer/ClodeDesctopProjects/InokSite/tmp/cd'; const A = C + '/S507_app';
const S = await import('file:///' + C + '/S509_search_new.mjs'); const out = []; const say = (...a) => out.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
const verses = (k) => { const j = JSON.parse(gunzipSync(readFileSync(`${A}/fixtures/bible_${k}.json.gz`)).toString('utf8')).books; const r = []; for (const [code, chs] of Object.entries(j)) for (const [ch, c] of Object.entries(chs)) for (const v of c.verses) if (!v.supplied) r.push({ code, ch: +ch, v: v.v, raw: v.parts.map((p) => p.text).join(' ') }); return r; };
const cs = verses('cs'), g = verses('csg'); const pre = (w) => w.replace(/ᲂу/g, 'у').replace(/ᲂ/g, 'о');
const sub = (a, b) => { if (a === b) return 0; let i = 0; for (const c of b) if (c === a[i]) i++; if (i === a.length && a[0] === b[0]) return 0.2; return S.dl(a, b, 9) / Math.max(a.length, b.length) + 0.3; };
const align = (a, b) => { const n = a.length, m = b.length, D = Array.from({ length: n + 1 }, () => Array(m + 1).fill(1e9)), P = Array.from({ length: n + 1 }, () => Array(m + 1).fill(null)); D[0][0] = 0;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const d = D[i][j]; if (d > 1e8) continue; const t = (x, y, c) => { if (i + x <= n && j + y <= m && d + c < D[i + x][j + y]) { D[i + x][j + y] = d + c; P[i + x][j + y] = [x, y]; } };
    if (i < n && j < m) t(1, 1, sub(a[i], b[j])); if (i + 1 < n && j < m) t(2, 1, sub(a[i] + a[i + 1], b[j]) + 0.05); if (i < n && j + 1 < m) t(1, 2, sub(a[i], b[j] + b[j + 1]) + 0.05); t(1, 0, 1.2); t(0, 1, 1.2); }
  const r = []; let i = n, j = m; while (i || j) { const [x, y] = P[i][j]; r.push([a.slice(i - x, i).join(' '), b.slice(j - y, j).join(' ')]); i -= x; j -= y; } return r.reverse(); };
const M = new Map(); let gaps = 0, joins = 0, words = 0; const odd = [];
cs.forEach((v, i) => { const a = S.wordsOf(S.normalize(v.raw, 'cs')).map(pre), b = S.wordsOf(S.normalize(g[i].raw, 'csg')); for (const [x, y] of align(a, b)) { words++; if (!x || !y) { gaps++; if (odd.length < 12) odd.push(`${v.code} ${v.ch}:${v.v} [${x}|${y}]`); continue; } if (x.includes(' ') || y.includes(' ')) { joins++; if (odd.length < 30) odd.push(`${v.code} ${v.ch}:${v.v} [${x}|${y}]`); continue; } if (!M.has(x)) M.set(x, new Map()); M.get(x).set(y, (M.get(x).get(y) ?? 0) + 1); } });
say('слов', words, 'без пары', gaps, 'склейки', joins, odd);
let same = 0, one = 0, amb = 0, ambN = 0, lost = 0; const T = {}, A2 = [];
for (const [x, ys] of M) { const l = [...ys].sort((p, q) => q[1] - p[1]); const tot = l.reduce((s, y) => s + y[1], 0); if (l.length === 1 && l[0][0] === x) { same++; continue; } if (l.length > 1) { amb++; ambN += tot; lost += tot - l[0][1]; A2.push([x, l.slice(0, 4), tot - l[0][1]]); } else one++; if (l[0][0] !== x) T[x] = l[0][0]; }
A2.sort((p, q) => q[2] - p[2]); say('слов cs', M.size, 'то же слово', same, 'однозначная замена', one, 'неоднозначных', amb, 'их употреблений', ambN, 'попали бы не туда', lost); for (const x of A2.slice(0, 45)) say('  ', x);
say('таблица', Object.keys(T).length, 'записей', JSON.stringify(T).length, 'знаков', Object.entries(T).slice(0, 60).map((x) => x.join('=')).join(' '));
writeFileSync(C + '/S509_titla.json', JSON.stringify(T)); writeFileSync(C + '/S509_titla.txt', out.join('\n')); process.exit(0);
