# S515 A-286 step 2: the raw families + CD's decisions + old endings + names unknown to the dictionary -> the table; the measure on S513's 31 words
import collections, gzip, json, pathlib, re, sys
C = pathlib.Path(__file__).parent; sys.path.insert(0, str(C))
from S515_forms1 import run, norm, CLS
from S515_forms_rules import RU, UK
key = lambda s: (s.rsplit('.', 1)[0], s.rsplit('.', 1)[1])
OLD = {'ru': [(r'аго$', 'ого'), (r'яго$', 'его'), (r'ыя$', 'ые'), (r'ию$', 'ью'), (r'цем$', 'цом'), (r'([жшчщ])ем$', r'\1ом'), (r'([жшчщц])ею$', r'\1ей'), (r'([жшчщц])ею$', r'\1ой'), (r'ею$', 'ей'), (r'ою$', 'ой'), (r'ый$', 'ой'), (r'^приид', 'прид'), (r'^приим', 'прим'), (r'^исш', 'изош'), (r'^сш', 'сош'), (r'^восш', 'взош'), (r'^нисш', 'низош')], 'uk': []}
END = {'ru': 'иями иях иям иею ией ами ями ого его ому ему ыми ими ом ем ею ою ой ей ый ий ые ие ых их ым им ую юю ая яя ое ее ию ия ии ам ям ах ях а у е ы и я ю о ь'.split(),
       'uk': 'іями іях іям ією ами ями ого ього ому ьому ими іми еві ові єві ом ем єм ею єю ою ої ій ий ії ія ію их іх им ім ам ям ах ях ів їв а у е є и і ї я ю о ь'.split()}
def stem(w, k):
    for e in sorted(END[k], key=len, reverse=True):
        if w.endswith(e) and len(w) - len(e) >= 3: return w[:-len(e)]
    return w
SPLIT = {'ru': [('галат*', 'галаты'), ('ерм*', 'ерма'), ('перг*', 'пергам')], 'uk': [('руф*', 'руфа'), ('єрм*', 'єрма')]}
def gerunds(m, inv, fam, note):
    # the Ukrainian dictionary keeps «побачивши», «кажучи» apart from their verbs: joined through «побачив», «кажуть»
    lost = []
    for w in list(inv):
        x = w[:-2] if w.endswith('сь') else w; r = 'ся' if w.endswith('сь') else ''
        y = x[:-2] + r if x.endswith('вши') or x.endswith('ши') else x[:-2] + 'ть' + r if x.endswith('чи') else None
        if not y or not any(str(p.tag.POS) == 'GRND' for p in m.parse(w)): continue
        qs = {(norm(p.normal_form, 'uk'), 'v') for p in m.parse(y) if str(p.tag.POS) == 'VERB'} if m.word_is_known(y) else set()
        if not qs: lost.append(w); continue
        for q in list(fam):
            if w in fam[q] and q[0] == w: fam[q].discard(w)
        for q in qs: fam[q].add(w)
    note.append('GERUND LOST: ' + ' '.join(lost))
def near(m, inv, fam, cl, k, note):
    # a cluster of unknown names beside a known family of the same stem: shown, not joined
    st = collections.defaultdict(set)
    for q, ws in fam.items():
        if q[0].endswith('*') or q[1] not in 'na': continue
        for w in ws: st[stem(w, k)].add(q)
    note.append('NEAR: ' + ' | '.join(f"{s}*[{' '.join(sorted(v))}] ~ " + ' '.join(sorted({q[0] for q in st[s]})) for s, v in sorted(cl.items()) if s in st))
def make(k):
    m, inv, freq, fam, unknown, score = run(k); R = RU if k == 'ru' else UK; known = set(inv) - set(unknown); note = []
    # unknown words leave the dictionary's guess: an old ending of a known word, else names clustered by their stem
    for q in list(fam): fam[q] -= set(unknown)
    left = []
    for w in unknown:
        hit = None
        for a, b in OLD[k]:
            x = re.sub(a, b, w)
            if x != w and m.word_is_known(x) and w != 'грядый':
                p = m.parse(x)[0]
                if a == r'ию$' and not p.normal_form.endswith('ь'): continue
                hit = (norm(p.normal_form, k), CLS.get(str(p.tag.POS), 'o')); break
        if hit: fam[hit].add(w); note.append(f'{w}->{hit[0]}')
        else: left.append(w)
    cl = collections.defaultdict(set)
    for w in left: cl[stem(w, k)].add(w)
    for s, ws in cl.items(): fam[(s + '*', 'n')] |= ws
    for a, b in SPLIT[k]: fam[(a, 'n')] -= set(b.split()); fam[(b.split()[0] + '*', 'n')] |= set(b.split())
    if k == 'uk': gerunds(m, inv, fam, note)
    near(m, inv, fam, cl, k, note)
    for f in R['F']: assert fam.pop(key(f), None) is not None, ('F', f)
    for w, fs in R['D'].items():
        for f in fs:
            if key(f) in fam and w in fam[key(f)]: fam[key(f)].discard(w)
            elif f not in R['F']: note.append(f'!D {w} {f}')
    for w, fs in R['ADD'].items():
        for f in fs: fam[key(f)].add(w)
    for g in R['M']:
        a, *bs = [key(x) for x in g.split()]
        for b in bs: fam[a] |= fam.pop(b, set())
    fam = {q: ws for q, ws in fam.items() if ws}
    of = collections.defaultdict(set)
    for q, ws in fam.items():
        for w in ws: of[w].add(q)
    drop = set()
    for q, ws in sorted(fam.items(), key=lambda x: (len(x[1]), sum(score.get((w, x[0]), 0) for w in x[1]))):
        w = next(iter(ws))
        if any(o != q and o not in drop and ws <= fam[o] for o in of[w]): drop.add(q)
    fam = {q: ws for q, ws in fam.items() if q not in drop}
    for w in inv:
        if not any(w in fam.get(q, ()) for q in of[w]): fam[(w, 'self')] = {w}
    # the dictionary form and the cases a person types though the text has none of them
    extra = {}
    for q, ws in fam.items():
        if q[1] == 'self' or q[0].endswith('*'): extra[q] = set(); continue
        xs = set()
        for w in ws:
            for p in m.parse(w):
                if (norm(p.normal_form, k), CLS.get(str(p.tag.POS), 'o')) == q and q[1] in 'nav':
                    xs.add(norm(p.normal_form, k))
                    pass
        extra[q] = {x for x in xs if x not in inv}
    if k == 'uk':
        for q, ws in fam.items():
            if any(w.startswith('іісус') for w in ws): extra[q] |= {w[1:] for w in ws if w.startswith('іісус')}
    return inv, freq, fam, extra, note, unknown, cl
if __name__ == '__main__':
    src = (C / 'S513_a286_forms.mjs').read_text('utf-8'); rep = []
    for k in ('ru', 'uk'):
        inv, freq, fam, extra, note, unknown, cl = make(k); by = collections.defaultdict(set)
        for q, ws in fam.items():
            for w in ws | extra[q]: by[w].add(q)
        got = lambda w: {i for q in by.get(w, ()) for x in fam[q] for i in inv[x]}
        rep.append(f'== {k}: words {len(inv)}, families {len(fam)}, of 2+ words {sum(len(x) > 1 for x in fam.values())}, words in 2+ families {sum(len(by[w]) > 1 for w in inv)}, missing {sum(w not in by for w in inv)}, typed-only forms {len({x for s in extra.values() for x in s})}')
        body = re.search(rf"\n  {k}: \{{(.*?)\}}", src, re.S).group(1); tot = [0, 0, 0]
        for w, _, fs in re.findall(r"([\w]+): (['\"])(.*?)\2(?=[,}} ]|$)", body):
            need = {i for f in fs.split() for i in inv.get(f, [])}; g = got(w); tot[0] += len(need); tot[1] += len(need - g); tot[2] += len(g - need)
            if need != g: rep.append(f'  «{w}» need {len(need)} missed {len(need - g)} extra {len(g - need)}: ' + '; '.join(' '.join(sorted(fam[q] - set(fs.split()))) for q in by.get(w, ())) + ' | lost ' + ' '.join(f for f in fs.split() if f in inv and not any(f in fam[q] for q in by.get(w, ()))))
        rep.append(f'  TOTAL needed {tot[0]}, missed {tot[1]}, extra {tot[2]}')
        rep.append('  notes: ' + ', '.join(note))
        rep.append('  name clusters of 2+: ' + ' | '.join(' '.join(sorted(v)) for s, v in sorted(cl.items()) if len(v) > 1))
        lines = sorted((' '.join(sorted(ws, key=lambda x: -freq[x])) + ('|' + ' '.join(sorted(extra[q])) if extra[q] else '')) for q, ws in fam.items())
        t = '\n'.join(lines).encode(); t0 = '\n'.join(l.split('|')[0] for l in lines).encode(); rep.append(f'  size {len(t)} b, gz {len(gzip.compress(t, 9))}; without typed-only {len(t0)}, gz {len(gzip.compress(t0, 9))}')
        top = sorted(inv, key=lambda w: -freq[w])[:420]; seen = set(); o = []
        for w in top:
            for q in by[w]:
                if q in seen: continue
                seen.add(q); o.append(f'{q[0]}.{q[1]}: ' + ' '.join(sorted(fam[q], key=lambda x: -freq[x])))
        (C / f'S515_top_{k}.txt').write_text('\n'.join(o), 'utf-8')
    (C / 'S515_forms2.txt').write_text('\n'.join(rep), 'utf-8'); print('done')
