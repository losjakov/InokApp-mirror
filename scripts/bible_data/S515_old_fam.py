# S515 A-286 (b): cs families, their measure; the izhitsa
import gzip, random, time; t0 = time.time()
from S515_old_make import *
o = []
# --- izhitsa in the stored text
iz = CT(); ex = DD(CT); B = json.loads(gzip.decompress((C / 'S515_packs/bible_cs.json.gz').read_bytes()))['books']; vs = set()
for b, chs in B.items():
    for c, ch in chs.items():
        for v in ch['verses']:
            for p in v['parts']:
                for m in re.finditer(r'(\S?)([ѵѷѴѶ])([\u0300-\u036f\u0483-\u0487]*)', p.get('text_plain') or p['text']):
                    k = ('ѷ' if m[2] in 'ѷѶ' else 'ѵ') + ''.join(f'+{ord(x):04x}' for x in m[3]); pre = m[1].lower(); iz[k] += 1; w = re.search(r'\S*$', m.string[:m.start(2)])[0] + re.match(r'\S*', m.string[m.start(2):])[0]; ex[k][w] += 1
                    if k == 'ѵ': vs.add((b, c, v['v']))
o.append(f'IZHITSA {dict(iz)}; plain in {len(vs)} verses'); o += [f'  {k}: ' + ' '.join(f'{w}={n}' for w, n in x.most_common(14)) for k, x in ex.items()]
# --- families
fq = FQ['cs']; R = align(lambda w: w); W = sorted(fq, key=lambda w: (-fq[w], w))
def dic(w):
    a = OI.get(tidy(w)); n = sum(a.values()) if a else 0; oc = {l for l, k in a.items() if k >= .25 * n} if a else set(); return oc, {x for x in rus(w)}
DIC = {w: dic(w) for w in W}; BL = DD(set); FAM = []; OFW = {}
NOUN = lambda F: F['pos'].most_common(1)[0][0] in ('NOUN', 'PROPN', 'ADJ', 'ADJF') if F['pos'] else False
REFL = lambda w: len(w) > 5 and w.endswith(('ся', 'теся'))
def try_join(w, F):
    if REFL(w) and NOUN(F): return 0
    oc, ru = DIC[w]; cs = cosine(R[w], F['R']); cp = max(common(w, x) for x in F['m']) if len(F['m']) < 40 else max(common(w, x) for x in list(F['m'])[:40]); same = bool(oc & F['oc']) or bool(ru & F['ru']) and not (oc and F['oc']); clash = bool(oc and F['oc'] and not oc & F['oc']) or bool(not (oc and F['oc']) and ru and F['ru'] and not ru & F['ru'] and not oc & F['oc'])
    near = min(((len(x) - common(w, x)) for x in F['m'] if common(w, x) == cp), default=9); rest = len(w) - cp
    if same and cp >= 2 and (cs >= .12 or fq[w] <= 2 and cp >= 3): return 2 + cs + cp / 20
    if same and oc and cs >= .5 and fq[w] >= 3: return 1.8 + cs
    if clash: return 0 if not (cs >= .8 and cp >= max(4, len(w) - 3) and near <= 3 and not oc) else .9 + cs
    if cp >= max(3, .5 * len(w)) and cs >= .45 and rest <= 7 and near <= 7: return 1 + cs + cp / 20
    if cp >= 5 and rest <= 3 and near <= 3 and cs >= .2: return .8 + cs + cp / 20
    return 0
bk = lambda w: alt(w)[:2]
for w in W:
    cand = set(BL[bk(w)]); oc, _ = DIC[w]
    for l in oc: cand |= BL[l]
    best = max(((try_join(w, FAM[i]), i) for i in cand), default=(0, -1))
    if best[0] <= 0: FAM.append({'m': set(), 'R': CT(), 'oc': set(), 'ru': set(), 'pos': CT()}); best = (1, len(FAM) - 1)
    F = FAM[best[1]]; F['m'].add(w); OFW[w] = best[1]
    for s, x in R[w].items(): F['R'][s] += x
    if fq[w] >= 2 or not F['oc'] | F['ru']: F['oc'] |= oc if not F['oc'] or oc & F['oc'] else set(); F['ru'] |= DIC[w][1] if not F['ru'] or DIC[w][1] & F['ru'] else set()
    F['pos'].update({q: fq[w] for _, q in DIC[w][0] or DIC[w][1]})
    BL[bk(w)].add(best[1])
    for l in oc: BL[l].add(best[1])
# pass 2: whole families, their Greek summed: the same word, the same beginning, no quarrel of the dictionaries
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
o.append(f'cs types {len(W)}, families {len(FAM)}, of one word {sum(len(F["m"]) == 1 for F in FAM)}; {time.time() - t0:.0f} s')
# recall against the treebank: pairs of words of one lemma
lem = DD(list)
for w in W:
    if len(DIC[w][0]) == 1: lem[next(iter(DIC[w][0]))].append(w)
p = q = 0
for l, ws in lem.items():
    for a, b in itertools.combinations(ws[:30], 2): p += 1; q += OFW[a] == OFW[b]
o.append(f'recall against the treebank: {q} of {p} pairs = {q / (p or 1):.3f}')
inv = {s: max(ws, key=lambda w: FQ['grc'][w]) for s, ws in GF.items()}; show = lambda i: f'[{" ".join(inv.get(s, s) for s, _ in FAM[i]["R"].most_common(2))}] ' + ' '.join(sorted(FAM[i]['m'], key=lambda w: -fq[w]))
for w in 'бог божий господь вера любовь человек отец сын дух слово грех царствие небо церковь агнец крест молитва язык раб жена вода свет мир апостол ангел глаголати рече прииде уповати спасти благодать ученик покаяние живот истина врач пастырь хлеб рука око крестити павел савл евангелие креститися крещение чаша блаженни кроткий милость смирение исцелити воскресение'.split():
    o.append(f'«{w}» ' + (show(OFW[w]) if w in OFW else '— absent'))
random.seed(11); o.append('SAMPLE'); o += [show(i) for i in random.sample([i for i in range(len(FAM)) if 2 <= len(FAM[i]['m']) <= 12], 60)]
json.dump([sorted(F['m']) for F in FAM], open(D / 'fam_cs.json', 'w', encoding='utf-8'), ensure_ascii=False)
(C / 'S515_old_fam.txt').write_text('\n'.join(o), 'utf-8'); print(round(time.time() - t0))
