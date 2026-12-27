# S515 A-286 (b): families of forms for grc (Strong's numbers of the Robinson-Pierpont text, public domain) and cs / csg (OCS treebank + the Russian dictionary + endings, each join proved by the Greek word it stands for)
import collections, csv, itertools, json, math, pathlib, re, sys, unicodedata
C = pathlib.Path(__file__).parent; D = C / 'S515_old'; sys.path.insert(0, str(C / 'S513_pylib')); DD = collections.defaultdict; CT = collections.Counter
V = {k: json.loads((D / f'words_{k}.json').read_text('utf-8')) for k in ('cs', 'csg', 'grc')}
FQ = {k: CT(w for l in v.values() for w in set(l)) for k, v in V.items()}
bare = lambda w: ''.join(c for c in unicodedata.normalize('NFD', w.lower()) if not unicodedata.combining(c)).replace('ς', 'σ')
# ---------- Greek
def greek():
    S = DD(CT)
    for p in (D / 'byz').glob('*.csv'):
        for r in csv.DictReader(open(p, encoding='utf-8')):
            for w, n in re.findall(r'([^\W\d_]+)\s+(\d+)', r['text']): S[bare(w)][n] += 1
    fam = DD(set); lost = []
    for w in FQ['grc']:
        c = S.get(w)
        if not c:
            for x in (w + 'ν', w[:-1] if w[-1:] in 'νσ' else w, w + 'σ', w.replace('γγ', 'νγ'), w.replace('λλ', 'νλ'), w.replace('ρρ', 'ρ'), w + 'α', w + 'ε', w + 'ο', w + 'ι'):
                if x in S: c = S[x]; break
        if not c: lost.append(w); continue
        n = sum(c.values())
        for s, k in c.items():
            if k >= 0.08 * n: fam[s].add(w)
    return S, fam, lost
S, GF, GL = greek(); GOF = {w: s for s in sorted(GF, key=lambda s: len(GF[s])) for w in GF[s]}; top = {w: S[w].most_common(1)[0][0] if w in S else GOF.get(w) for w in FQ['grc']}
GV = {i: [top[w] for w in l if top.get(w)] for i, l in V['grc'].items()}
# ---------- which Greek word a Slavonic one stands for: IBM model 1 with a leaning to the same place of the verse
def align(key):
    P = DD(lambda: 1.0)
    for it in range(6):
        N = DD(float); T = DD(float)
        for i, l in V['cs'].items():
            g = GV.get(i)
            if not g: continue
            m, n = len(l), len(g)
            for a, w in enumerate(l):
                k = key(w); q = [P[(k, s)] * math.exp(-9 * abs((a + .5) / m - (b + .5) / n)) for b, s in enumerate(g)]; z = sum(q) or 1
                for x, s in zip(q, g): N[(k, s)] += x / z
        for (k, s), x in N.items(): T[s] += x
        P = DD(float, {(k, s): x / T[s] for (k, s), x in N.items()})
    R = DD(CT)
    for (k, s), x in N.items():
        if x > .05: R[k][s] += x
    return R
cosine = lambda a, b: sum(a[s] * b[s] for s in a if s in b) / ((math.sqrt(sum(x * x for x in a.values())) * math.sqrt(sum(x * x for x in b.values()))) or 1)
# ---------- dictionaries: OCS treebank, Russian
LET = {'ѣ': 'е', 'ѵ': 'и', 'ѡ': 'о', 'ѿ': 'от', 'ꙋ': 'у', 'ѹ': 'у', 'ѕ': 'з', 'ꙃ': 'з', 'ѯ': 'кс', 'ѱ': 'пс', 'ѳ': 'ф', 'ꙗ': 'я', 'ѧ': 'я', 'ѫ': 'у', 'є': 'е', 'ѻ': 'о', 'і': 'и', 'ї': 'и', 'ꙑ': 'ы', 'ѭ': 'ю', 'ѩ': 'я', 'ѥ': 'е', 'ћ': 'г', 'ј': 'и'}
def tidy(w):
    w = re.sub(r'([жшчщ])я', r'\1а', w); w = re.sub(r'([жшчщц])ю', r'\1у', w); w = re.sub(r'([жшчщцгкх])ы', r'\1и', w); w = w.replace('ьи', 'ии').replace('прии', 'при').replace('аа', 'а').replace('яя', 'я').replace('еа', 'я').replace('яа', 'я').replace('уу', 'у').replace('ии', 'и'); return re.sub('[ъь]$', '', w)
def ocsforms(w):
    w = unicodedata.normalize('NFD', w.lower()); w = ''.join(LET.get(c, c) for c in w if not unicodedata.combining(c)).replace('оу', 'у').replace('ъи', 'ы'); w = re.sub('[ъь]$', '', w); ys = [m.start() for m in re.finditer('[ъь]', w)]
    if len(ys) > 4: return {tidy(re.sub('[ъь]', '', w))}
    r = set()
    for c in itertools.product((0, 1), repeat=len(ys)):
        x = list(w)
        for f, i in zip(c, ys): x[i] = ('о' if w[i] == 'ъ' else 'е') if f else ''
        r.add(tidy(''.join(x)))
    return r
OI = DD(CT)
for s in ('train', 'dev', 'test'):
    for l in open(D / 'ocs' / f'{s}.conllu', encoding='utf-8'):
        a = l.split('\t')
        if len(a) > 5 and a[0].isdigit():
            for x in ocsforms(a[1]): OI[x][(a[2], a[3])] += 1
import os
if os.environ.get('NODICT'): OI = DD(CT)
import pymorphy3
M = pymorphy3.MorphAnalyzer(lang='ru')
def rus(w):
    if os.environ.get('NODICT'): return []
    for a, b in [('$', '')] + [(r'аго$', 'ого'), (r'яго$', 'его'), (r'ыя$', 'ые'), (r'ия$', 'ие'), (r'ию$', 'ью'), (r'ею$', 'ей'), (r'ою$', 'ой'), (r'ый$', 'ой'), (r'ти$', 'ть'), (r'ши$', 'шь'), (r'еши$', 'ешь'), (r'иши$', 'ишь'), (r'цем$', 'цом'), (r'$', 'ь'), (r'ии$', 'ие'), (r'^прии', 'при'), (r'ьми$', 'ами')]:
        x = re.sub(a, b, w)
        if M.word_is_known(x) and (x != w or a == '$'): return [(p.normal_form.replace('ё', 'е'), str(p.tag.POS)) for p in M.parse(x) if p.score > .05]
    return []
KON = str.maketrans({'ц': 'к', 'ч': 'к', 'ж': 'г', 'з': 'г', 'ш': 'х', 'с': 'х', 'щ': 'т', 'ь': None, 'ъ': None})
import functools
@functools.lru_cache(None)
def alt(w): return w.replace('жд', 'д').replace('ст', 'т').replace('ск', 'т').translate(KON)
def common(a, b):
    a, b = alt(a), alt(b); n = 0
    for x, y in zip(a, b):
        if x != y: break
        n += 1
    return n
