# S515, S516's last round: (4) reflexive verbs of ru / uk beside their verbs; (2) possessives inside a name's family in cs / csg; (1), (3) where the named words stand
import collections, json, pathlib, re, sys
C = pathlib.Path(__file__).parent; sys.path.insert(0, str(C / 'S513_pylib')); import pymorphy3
O = pathlib.Path(r'D:\Developer\ClodeDesctopProjects\InokApp\reports\cloud_52\forms'); F = {k: [l.partition('|')[0].split() for l in json.loads((O / f'forms_{k}.json').read_text('utf-8'))['families']] for k in ('ru', 'uk', 'cs', 'csg')}
nz = lambda s: s.replace('ё', 'е').replace('’', "'").replace('ʼ', "'")
REFL = {}
for k in ('ru', 'uk'):
    m = pymorphy3.MorphAnalyzer(lang=k); V = ('VERB', 'INFN', 'PRTF', 'PRTS', 'GRND'); lem = lambda w: collections.Counter({nz(p.normal_form): p.score for p in m.parse(w) if str(p.tag.POS) in V})
    B = collections.defaultdict(collections.Counter); R = []; mixed = []
    for i, l in enumerate(F[k]):
        rf = [w for w in l if w.endswith(('ся', 'сь')) and lem(w)]
        if rf and len(rf) == len(l): R.append((i, sum((lem(w) for w in l), collections.Counter()).most_common(1)[0][0]))
        elif rf: mixed.append(f'{l[0]}: {" ".join(rf[:4])}')
        if not rf or len(rf) < len(l):
            for w in l:
                for x, s in lem(w).items(): B[x][i] += s
    o = []; no = []
    for i, x in R:
        b = re.sub('(ся|сь)$', '', x); h = B.get(b)
        (o if h else no).append(f'{b}: {" ".join(F[k][h.most_common(1)[0][0]][:3])} < {" ".join(F[k][i][:4])}' if h else x)
    print('==', k, 'reflexive families', len(R), 'with a verb beside', len(o), '| mixed already', len(mixed), ':', '; '.join(mixed[:25])); print('; '.join(f'{n} {x}' for n, x in enumerate(sorted(o), 1))); print('no plain verb in the text:', ' '.join(sorted(no))); REFL[k] = [[x.split(': ')[1].split()[0], x.split(' < ')[1].split()[0]] for x in sorted(o)]
(C / 'S515_refl.json').write_text(json.dumps(REFL, ensure_ascii=False), 'utf-8')
for w in 'любодіяти любодіяли знають знаючим знати показати показався'.split(): print('uk', w, '::', ' /// '.join(' '.join(l[:14]) for l in F['uk'] if w in l))
for k in ('cs', 'csg'):
    print(k, 'послана ::', ' /// '.join(' '.join(l[:30]) for l in F[k] if 'послана' in l))
    PS = re.compile(r'(ов|ев|ин|ль)(а|о|у|ы|е|и|ых|ым|ом|ою|ою|ая|ый|ома|ыма|ыми)?$'); o = []
    for l in F[k]:
        ps = [w for w in l if PS.search(w) and len(w) >= 5]
        st = [w for w in l if w not in ps]
        if ps and st and any(re.sub(PS, '', p)[:4] == s[:4] for p in ps for s in st): o.append(l[0] + ' [' + ' '.join(st[:3]) + ']: ' + ' '.join(ps[:12]))
    if k == 'cs': print(len(o), '\n'.join(o)); keep = o
    else: print('only csg:', '\n'.join(x for x in o if x not in keep))
