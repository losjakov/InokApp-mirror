// S509: the table for the words that CARRY a titlo (U+0483, U+0487, superscript letters) - majority of the aligned civil words; the doubtful ones listed
import { readFileSync, writeFileSync } from 'node:fs';
const C = 'D:/Developer/ClodeDesctopProjects/InokSite/tmp/cd';
let src = readFileSync(C + '/S509_titla.mjs', 'utf8');
src = src.split('let same = 0')[0].replace("const a = S.wordsOf(S.normalize(v.raw, 'cs')).map(pre)", "const m0 = S.normMapOf(v.raw, 'cs'); const raws = [...m0.norm.matchAll(/[\\p{L}\\p{N}]+(?:'[\\p{L}]+)*/gu)].map((m) => v.raw.slice(m0.at[m.index], m0.end[m.index + m[0].length - 1])); const a = S.wordsOf(m0.norm).map(pre).map((w, q) => (/[\\u0483\\u0487\\u2de0-\\u2dff]/.test(raws[q]) ? '~' : '') + w)")
  .replace('const sub = (a, b) => {', "const sub = (a0, b) => { const a = a0.replace(/~/g, '');")
  + `
const T = {}, amb = []; let n = 0, all = 0, lost = 0, plainDiff = 0;
for (const [x, ys] of M) { const l = [...ys].sort((p, q) => q[1] - p[1]); const tot = l.reduce((s, y) => s + y[1], 0); if (x[0] !== '~') { if (l[0][0] !== x) plainDiff++; continue; } n++; all += tot; lost += tot - l[0][1]; T[x.slice(1)] = l[0][0]; if (l.length > 1) amb.push([x.slice(1), l]); }
say('слов с титлом разных', n, 'употреблений', all, 'не в большинстве', lost, 'двойных', amb.length, amb.sort((a, b) => b[1][1][1] - a[1][1][1]).slice(0, 25)); say('без титла, но пишутся иначе', plainDiff);
const strange = Object.entries(T).filter(([a, b]) => { let i = 0; for (const c of b) if (c === a[i]) i++; return i < a.length; }); say('буквы титла не укладываются в слово', strange.length, strange.map((x) => x.join('=')).join(' ')); say('повторы', Object.entries(T).filter(([, b]) => /(.{3,})\\1/.test(b)).map((x) => x.join('=')).join(' '));
writeFileSync(C + '/S509_titla.json', JSON.stringify(T)); writeFileSync(C + '/S509_titla2.txt', out.join('\\n')); process.exit(0);`;
writeFileSync(C + '/S509_titla_run.mjs', src); await import('file:///' + C + '/S509_titla_run.mjs');
