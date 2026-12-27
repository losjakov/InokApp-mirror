# S515 A-286 (b): the two open sources (his «Да, скачать оба», 27.12 11:0x), pinned commits; then the words of every verse by the app's own engine (new titla table, soft hyphen dropped, csg = the pack of T-1885)
import hashlib, json, pathlib, shutil, sqlite3, subprocess, urllib.request
C = pathlib.Path(__file__).parent; D = C / 'S515_old'; D.mkdir(exist_ok=True); (D / 'byz').mkdir(exist_ok=True); (D / 'ocs').mkdir(exist_ok=True)
BY = 'https://raw.githubusercontent.com/byztxt/byzantine-majority-text/ec71074459e13b7ef9c3831fcc804d5e364f2dfc/editions/rp2018-2023/csv/strongs/with-parsing/'
OC = 'https://raw.githubusercontent.com/UniversalDependencies/UD_Old_Church_Slavonic-PROIEL/33c0e6d1baf6cf29beb8a38e8946ae3d6c08f86b/'
B = 'MAT MAR LUK JOH ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAM 1PE 2PE 1JO 2JO 3JO JUD REV'.split()
def get(u, p):
    if not p.exists(): p.write_bytes(urllib.request.urlopen(u, timeout=60).read())
for b in B: get(BY + b + '.csv', D / 'byz' / (b + '.csv'))
for s in ('train', 'dev', 'test'): get(OC + f'cu_proiel-ud-{s}.conllu', D / 'ocs' / f'{s}.conllu')
print('byz', sum(p.stat().st_size for p in (D / 'byz').iterdir()), 'ocs', sum(p.stat().st_size for p in (D / 'ocs').iterdir()))
A = C / 'S507_app/src/data/bible'; W = D / 'eng'; W.mkdir(exist_ok=True)
t = (A / 'search.ts').read_text('utf-8'); assert t.count('const MARKS = /[') == 1; t = t.replace('const MARKS = /[', 'const MARKS = /[\\u00ad').replace("/['ʼ’`]/", "/['ʼ’`‘]/")
(W / 'search.ts').write_text(t, 'utf-8'); shutil.copy(A / 'types.ts', W); (W / 'forms_trial.json').write_text('{}'); shutil.copy(r'D:\Developer\ClodeDesctopProjects\InokApp\reports\cloud_52\proto\titla.json', W / 'titla.json')
db = sqlite3.connect('file:%s?mode=ro' % (C.parent.parent / 'data/scripture/build/scripture_csg.sqlite'), uri=True)
(D / 'csg_text.json').write_text(json.dumps({f'{b}.{c}.{v}': x for b, c, v, x in db.execute('select book, ch, v, text from verse')}, ensure_ascii=False), 'utf-8')
(D / 'dump.mjs').write_text('''import { createRequire } from 'node:module'; import { readFileSync, writeFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
const C = 'D:/Developer/ClodeDesctopProjects/InokSite/tmp/cd'; const rq = createRequire(C + '/S403_app/'); const es = createRequire(rq.resolve('vite'))('esbuild');
await es.build({ entryPoints: [C + '/S515_old/eng/search.ts'], bundle: true, format: 'esm', outfile: C + '/S515_old/search.mjs', logLevel: 'error' });
const S = await import('file:///' + C + '/S515_old/search.mjs'); const csg = JSON.parse(readFileSync(C + '/S515_old/csg_text.json', 'utf8'));
for (const k of ['cs', 'csg', 'grc']) { const j = JSON.parse(gunzipSync(readFileSync(`${C}/S515_packs/bible_${k}.json.gz`)).toString('utf8')).books; const o = {}; let miss = 0, moved = 0;
  for (const [b, chs] of Object.entries(j)) for (const [c, ch] of Object.entries(chs)) for (const v of ch.verses) { if (v.supplied) { miss++; continue; } let raw = v.parts.map((p) => p.text_plain ?? p.text ?? '').join(' '); const id = `${b}.${c}.${v.v}`;
    if (k === 'csg') { const n = csg[id]; if (n == null) miss++; else { const a = S.wordRow(raw, k).map((x) => x.w).join(' '), z = S.wordRow(n, k).map((x) => x.w).join(' '); if (a !== z) moved++; raw = n; } }
    o[id] = S.wordRow(raw, k).map((x) => x.w); }
  writeFileSync(`${C}/S515_old/words_${k}.json`, JSON.stringify(o)); console.log(k, Object.keys(o).length, 'missing', miss, 'verses with other words than 1.0.24', moved, 'types', new Set(Object.values(o).flat()).size); }
''', 'utf-8')
r = subprocess.run(['node', str(D / 'dump.mjs')], capture_output=True, text=True, encoding='utf-8'); print(r.stdout, r.stderr[-1500:])
