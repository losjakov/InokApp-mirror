# S515 A-286: families of word forms for the closed vocabulary of the New Testament (ru, uk) by pymorphy3 - step 1, the raw families and what is doubtful
import io, json, pathlib, re, sys, collections
C = pathlib.Path(__file__).parent; sys.path.insert(0, str(C / 'S513_pylib'))
import pymorphy3
APO = "'"
def norm(w, k):
    w = w.lower().replace('ё', 'е').replace('\u2019', APO).replace('\u02bc', APO)
    return w
CLS = {'NOUN': 'n', 'ADJF': 'a', 'ADJS': 'a', 'COMP': 'a', 'VERB': 'v', 'INFN': 'v', 'PRTF': 'v', 'PRTS': 'v', 'GRND': 'v', 'NUMR': 'm', 'ADVB': 'd', 'NPRO': 'p', 'PRED': 'd', 'PREP': 'x', 'CONJ': 'x', 'PRCL': 'x', 'INTJ': 'x'}
def run(k):
    m = pymorphy3.MorphAnalyzer(lang=k, path=None)
    inv = json.loads((C / f'S515_vocab/{k}.json').read_text('utf-8')); freq = {w: len(l) for w, l in inv.items()}
    fam = collections.defaultdict(set); info = {}; unknown = []; score = {}
    for w in inv:
        if re.fullmatch(r'\d+', w): continue
        known = m.word_is_known(w)
        ps = m.parse(w)
        if not known: ps = ps[:1]; unknown.append(w)
        for p in ps:
            c = CLS.get(str(p.tag.POS), 'o'); key = (norm(p.normal_form, k), c)
            fam[key].add(w); score[(w, key)] = max(score.get((w, key), 0), p.score)
    return m, inv, freq, fam, unknown, score
if __name__ == '__main__':
    for k in ('ru', 'uk'):
        m, inv, freq, fam, unknown, score = run(k); out = []
        of = collections.defaultdict(set)
        for key, ws in fam.items():
            for w in ws: of[w].add(key)
        # lossless prune: a family inside another family of the same words adds nothing
        drop = set()
        for key, ws in fam.items():
            for w in list(ws)[:1]:
                for o in of[w]:
                    if o != key and o not in drop and ws <= fam[o] and (len(ws) < len(fam[o]) or o < key): drop.add(key); break
        live = {a: b for a, b in fam.items() if a not in drop}
        of = collections.defaultdict(set)
        for key, ws in live.items():
            for w in ws: of[w].add(key)
        amb = sorted((w for w in of if len(of[w]) > 1), key=lambda w: -freq[w])
        out.append(f'{k}: words {len(inv)}, families {len(fam)} -> {len(live)}, unknown to the dictionary {len(unknown)}, words of 2+ families {len(amb)}')
        out.append('## UNKNOWN (freq >= 3): ' + ', '.join(f'{w}={freq[w]}' for w in sorted(unknown, key=lambda w: -freq[w]) if freq[w] >= 3))
        out.append('## AMBIGUOUS, the 260 commonest: word freq | family (score) + other words it brings')
        for w in amb[:260]:
            row = []
            for key in sorted(of[w], key=lambda q: -score[(w, q)]):
                oth = sorted((x for x in live[key] if x != w), key=lambda x: -freq[x])[:5]
                row.append(f'{key[0]}.{key[1]} {score[(w, key)]:.2f} [{" ".join(oth)}]')
            out.append(f'{w} {freq[w]} | ' + ' | '.join(row))
        (C / f'S515_forms1_{k}.txt').write_text('\n'.join(out), 'utf-8')
    print('done')
