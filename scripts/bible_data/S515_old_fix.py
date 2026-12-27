# S515: (1) izhitsa after а / е = «в» in the engine + the titla keys it moves; (2) family pass 2, better alternations, reflexive verbs never in a noun's family
import json, pathlib, re, subprocess
C = pathlib.Path(__file__).parent; D = C / 'S515_old'
def sub(p, *ps):
    t = p.read_text('utf-8')
    for o, n in ps: assert t.count(o) == 1, (p.name, t.count(o), o[:70]); t = t.replace(o, n)
    p.write_text(t, 'utf-8', newline='\n')
if 'izhitsa' not in (D / 'eng/search.ts').read_text('utf-8'):
    sub(D / 'eng/search.ts', ("    for (const ch of m[0].normalize('NFC')) for (const c of normChar(ch, old))", "    const v = old && /^[ѵѴ]/.test(m[0].normalize('NFC')) && /[ае]$/.test(norm); // izhitsa: «паѵелъ», «є҆ѵⷢ҇лїе» = «в»; «мѡѷсей», «мѵра» = «и»\n    for (const ch of m[0].normalize('NFC')) for (const c of v && /[ѵѴ]/.test(ch) ? ['в'] : normChar(ch, old))"))
    sub(D / 'dump.mjs', ("const S = await import(", "const T0 = JSON.parse(readFileSync(C + '/S515_old/eng/titla.json', 'utf8')); let S = await import("),
        ("for (const k of ['cs', 'csg', 'grc'])", """// the titla table's keys are the bare letters: those that held an izhitsa move with the rule
{ const j = JSON.parse(gunzipSync(readFileSync(`${C}/S515_packs/bible_cs.json.gz`)).toString('utf8')).books; const add = {}; for (const chs of Object.values(j)) for (const ch of Object.values(chs)) for (const v of ch.verses) for (const p of v.parts) for (const w of (p.text_plain ?? p.text).match(/\\S+/g) ?? []) if (/[аеєѧ][\\u0300-\\u036f\\u0483-\\u0487]*ѵ/iu.test(w)) { const n = S.normMapOf(w, 'cs').norm.replace(/[^\\p{L}]/gu, ''); const old = n.replace(/([ае])в/g, '$1и'); if (T0[old] && !T0[n]) add[n] = T0[old].replace(/еиан/g, 'еван').replace(/аи(?=[ел])/g, 'ав'); }
  console.log('titla keys added', JSON.stringify(add)); writeFileSync(C + '/S515_old/titla_add.json', JSON.stringify(add)); if (Object.keys(add).length) { writeFileSync(C + '/S515_old/eng/titla.json', JSON.stringify({ ...T0, ...add })); await es.build({ entryPoints: [C + '/S515_old/eng/search.ts'], bundle: true, format: 'esm', outfile: C + '/S515_old/search2.mjs', logLevel: 'error' }); S = await import('file:///' + C + '/S515_old/search2.mjs'); } }
for (const k of ['cs', 'csg', 'grc'])"""))
r = subprocess.run(['node', str(D / 'dump.mjs')], capture_output=True, text=True, encoding='utf-8'); print(r.stdout, r.stderr[-1200:])
M = C / 'S515_old_make.py'
if 'def alt(' not in M.read_text('utf-8'):
    sub(M, ("def common(a, b):\n    a, b = a.translate(KON), b.translate(KON); n = 0", "import functools\n@functools.lru_cache(None)\ndef alt(w): return w.replace('жд', 'д').replace('ст', 'т').replace('ск', 'т').translate(KON)\ndef common(a, b):\n    a, b = alt(a), alt(b); n = 0"))
F = C / 'S515_old_fam.py'
if 'pass 2' not in F.read_text('utf-8'):
    sub(F, ("bk = lambda w: w.translate(KON)[:2]", "bk = lambda w: alt(w)[:2]"),
     ("def try_join(w, F):\n", "NOUN = lambda F: F['pos'].most_common(1)[0][0] in ('NOUN', 'PROPN', 'ADJ', 'ADJF') if F['pos'] else False\nREFL = lambda w: len(w) > 5 and w.endswith(('ся', 'теся'))\ndef try_join(w, F):\n    if REFL(w) and NOUN(F): return 0\n"),
     ("'oc': set(), 'ru': set()}", "'oc': set(), 'ru': set(), 'pos': CT()}"),
     ("    BL[bk(w)].add(best[1])\n", "    F['pos'].update({q: fq[w] for _, q in DIC[w][0] or DIC[w][1]})\n    BL[bk(w)].add(best[1])\n"),
     ("o.append(f'cs types {len(W)}", '''# pass 2: whole families, their Greek summed: the same word, the same beginning, no quarrel of the dictionaries
par = list(range(len(FAM)))
def root(i):
    while par[i] != i: i = par[i]
    return i
G2 = DD(set)
for i, F in enumerate(FAM):
    for w in F['m']: G2[bk(w)].add(i)
for _ in range(2):
    for i in sorted(range(len(FAM)), key=lambda i: sum(fq[w] for w in FAM[i]['m'])):
        if root(i) != i: continue
        A = FAM[i]; best = (0, -1)
        for j in {root(j) for w in A['m'] for j in G2[bk(w)]} - {i}:
            Z = FAM[j]; cs = cosine(A['R'], Z['R'])
            if cs < .3: continue
            clash = A['oc'] and Z['oc'] and not A['oc'] & Z['oc'] or A['ru'] and Z['ru'] and not A['ru'] & Z['ru'] and not A['oc'] & Z['oc']
            if clash or NOUN(Z) and any(REFL(w) for w in A['m']) or NOUN(A) and any(REFL(w) for w in Z['m']): continue
            a = max(A['m'], key=lambda w: fq[w]); cp = max(common(a, z) for z in Z['m']); lemma = A['oc'] & Z['oc'] or A['ru'] & Z['ru']
            if lemma and cp >= 2 and cs >= .3 or cp >= 4 and cp >= .5 * len(a) and cs >= .5 or cp >= 3 and cp >= len(a) - 3 and cs >= .7: best = max(best, (cs + cp / 20 + bool(lemma), j))
        if best[1] >= 0:
            Z = FAM[best[1]]; par[i] = best[1]; Z['m'] |= A['m']; Z['R'].update(A['R']); Z['oc'] |= A['oc']; Z['ru'] |= A['ru']; Z['pos'].update(A['pos'])
FAM = [F for i, F in enumerate(FAM) if root(i) == i]; OFW = {w: i for i, F in enumerate(FAM) for w in F['m']}
o.append(f'cs types {len(W)}'''),
     ("око крестити'", "око крестити павел савл евангелие креститися крещение чаша блаженни кроткий милость смирение исцелити воскресение'"), ("random.seed(7)", "random.seed(11)"))
print('patched')
