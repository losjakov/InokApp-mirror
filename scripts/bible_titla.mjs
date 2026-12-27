// cloud_52 T8 (A-279): how the list `titla` (R-81 `data`, bundled) was made (CD S509): a Church Slavonic word UNDER A TITLO -> its full word, by the majority of
// the two editions of the same verses (cs / csg) aligned word by word, then CD's own reading of the doubtful words
// («млнец» = «младенец» …; a pack older than the table differs in more: the civil text printed «глаголгол» until 27.12.2026). The committed table is the truth, never edited here; a new Church Slavonic pack = run this, CD reads what differs.
//   node scripts/bible_titla.mjs            -> makes the majority table from fixtures/ and lists where the committed one differs; exit 1 = a word it lacks
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { build } from 'esbuild';

const js = (await build({ entryPoints: ['src/data/bible/search.ts'], bundle: true, format: 'esm', platform: 'node', write: false })).outputFiles[0].text;
const S = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
if (!existsSync('fixtures/bible_cs.json.gz')) throw new Error('no packs in fixtures/');
const verses = (k) => { const r = []; const j = JSON.parse(gunzipSync(readFileSync(`fixtures/bible_${k}.json.gz`)).toString('utf8')).books;
  for (const chs of Object.values(j)) for (const c of Object.values(chs)) for (const v of c.verses) if (!v.supplied) r.push(v.parts.map((p) => p.text).join(' ')); return r; };
const TITLO = /[\u0483\u0487\u2de0-\u2dff]/;
const words = (raw, k) => { const m = S.normMapOf(raw, k);
  return [...m.norm.matchAll(/[\p{L}\p{N}]+(?:'[\p{L}]+)*/gu)].map((x) => ({ w: x[0].replace(/^оу/, 'у'), t: TITLO.test(raw.slice(m.at[x.index], m.end[x.index + x[0].length - 1])) })); };
const cost = (a, b) => { if (a === b) return 0; let i = 0; for (const c of b) if (c === a[i]) i++; if (i === a.length && a[0] === b[0]) return 0.2; return S.dl(a, b, 9) / Math.max(a.length, b.length) + 0.3; };
const align = (a, b) => {
  const n = a.length, m = b.length, D = Array.from({ length: n + 1 }, () => Array(m + 1).fill(1e9)), P = Array.from({ length: n + 1 }, () => Array(m + 1).fill(null)); D[0][0] = 0;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const d = D[i][j]; if (d > 1e8) continue;
    const t = (x, y, c) => { if (i + x <= n && j + y <= m && d + c < D[i + x][j + y]) { D[i + x][j + y] = d + c; P[i + x][j + y] = [x, y]; } };
    if (i < n && j < m) t(1, 1, cost(a[i].w, b[j].w));
    if (i + 1 < n && j < m) t(2, 1, cost(a[i].w + a[i + 1].w, b[j].w) + 0.05);
    if (i < n && j + 1 < m) t(1, 2, cost(a[i].w, b[j].w + b[j + 1].w) + 0.05);
    t(1, 0, 1.2); t(0, 1, 1.2);
  }
  const r = []; let i = n, j = m; while (i || j) { const [x, y] = P[i][j]; if (x === 1 && y === 1) r.push([a[i - 1], b[j - 1].w]); i -= x; j -= y; } return r;
};
const cs = verses('cs'), g = verses('csg'); const M = new Map();
cs.forEach((v, i) => { for (const [x, y] of align(words(v, 'cs'), words(g[i], 'csg'))) if (x.t) { if (!M.has(x.w)) M.set(x.w, new Map()); const h = M.get(x.w); h.set(y, (h.get(y) ?? 0) + 1); } });
const T = Object.fromEntries([...M].map(([x, ys]) => [x, [...ys].sort((p, q) => q[1] - p[1])[0][0]]));
const kept = JSON.parse(gunzipSync(readFileSync('fixtures/bible_titla.json.gz')).toString('utf8'));
const diff = [...new Set([...Object.keys(T), ...Object.keys(kept)])].filter((w) => T[w] !== kept[w]).map((w) => `${w}: made ${T[w] ?? '-'} / kept ${kept[w] ?? '-'}`);
console.log(`titla: made ${Object.keys(T).length}, kept ${Object.keys(kept).length}, different ${diff.length}`); for (const d of diff) console.log('  ' + d);
process.exit(Object.keys(T).some((w) => !(w in kept)) ? 1 : 0);
