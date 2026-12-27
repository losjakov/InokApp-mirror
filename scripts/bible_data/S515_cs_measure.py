# today's stem rule against the new table, 100 most common content words of cs / csg
import subprocess
from S515_old_make import *
import sys, os
T = pathlib.Path(os.environ.get('FORMS_OUT') or C / 'S515_forms_new'); STOP = set('и в же не на от к ко с со из изо во да яко но бо аще ли ни иже еже за о об по до у при пред ради егда тогда паки ныне аминь се тако также убо или без между над под'.split()); rep = []
subprocess.run(['node', str(D / 'stem.mjs')], capture_output=True)
for k in ('cs', 'csg'):
    fq = FQ[k]; ST = json.loads((D / 'stems.json').read_text('utf-8'))[k]; L = [l.partition('|')[0].split() for l in json.loads((T / f'forms_{k}.json').read_text('utf-8'))['families']]; by = DD(set)
    for n, l in enumerate(L):
        for w in l: by[w].add(n)
    inv = DD(set)
    for i, l in V[k].items():
        for w in l: inv[w].add(i)
    words = [w for w in sorted(fq, key=lambda w: (-fq[w], w)) if len(w) >= 4 and w not in STOP]; seen = set(); pick = []
    for w in words:
        if by[w] & seen: continue
        seen |= by[w]; pick.append(w)
        if len(pick) == int(os.environ.get('N') or 100): break
    tot = lost = gain = 0
    for w in pick:
        now = {x for x in fq if x.startswith(ST[w])} | {w}; new = {x for n in by[w] for x in L[n]}; a = {i for x in now for i in inv[x]}; b = {i for x in new for i in inv[x]}; tot += len(a); d = a - b; lost += len(d); gain += len(b - a)
        out = sorted((x for x in now - new if inv[x] - b), key=lambda x: -fq[x])
        if d: rep.append(f'{k} {w}: today {len(a)}, new {len(b)}, not shown {len(d)}: ' + ' '.join(f'{x}{fq[x]}' for x in out[:60]))
    one = [l for l in L if len(l) == 1]; rep.append(f'{k} TOTAL today {tot}, not shown {lost}, new ones {gain}; families {len(L)}, one-word {len(one)}, uses in them {sum(fq[l[0]] for l in one)} of {sum(fq.values())}, in 2+ {sum(len(x) > 1 for x in by.values())}')
(C / 'S515_cs_measure.txt').write_text('\n'.join(rep), 'utf-8'); print('\n'.join(rep))
