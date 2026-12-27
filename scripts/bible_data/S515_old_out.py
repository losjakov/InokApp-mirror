# S515 A-286 (b): the ready tables forms_cs / forms_csg / forms_grc, their measure
import difflib, gzip, hashlib, random
from S515_old_make import *
import os; OUT = pathlib.Path(os.environ.get('FORMS_OUT') or r'D:\Developer\ClodeDesctopProjects\InokApp\reports\cloud_52\forms'); o = []
fam = [set(x) for x in json.loads((D / 'fam_cs.json').read_text('utf-8'))]; of = {w: i for i, x in enumerate(fam) for w in x}; fq = FQ['cs']
# token recall against the treebank: of the occurrences of a lemma's words, how many stand in one family (lemmas with one reading only, 5 words of text and more)
lem = DD(list)
for w in fq:
    a = OI.get(tidy(w))
    if a and a.most_common(1)[0][1] >= .95 * sum(a.values()): lem[a.most_common(1)[0][0]].append(w)
R = align(lambda w: w); FR = [CT() for _ in fam]
for w, i in of.items(): FR[i].update(R[w])
for l, ws in lem.items():  # one lemma of the treebank in several families = joined, when the lemma owns most of each and the Greek agrees
    if l[1] not in ('NOUN', 'VERB', 'ADJ', 'PROPN') or l[0] in ('дроугъ', 'ѩти'): continue
    own = CT()
    for w in ws: own[of[w]] += fq[w]
    hs = [i for i, _ in own.most_common() if own[i] >= .5 * sum(fq[w] for w in fam[i])]
    for i in hs[1:]:
        h = hs[0]; cp = max(common(a, b) for a in fam[h] for b in fam[i])
        if cp >= 4 or cp >= 2 and cosine(FR[h], FR[i]) >= .25:
            for w in fam[i]: of[w] = h
            fam[h] |= fam[i]; FR[h].update(FR[i]); fam[i] = set()
fam = [x for x in fam if x]; of = {w: i for i, x in enumerate(fam) for w in x}
from S515_cs3 import pass3
from S515_cs4 import pass4, homonyms
from S515_cs5 import pass5
fam, miss4 = pass4(pass3(fam), fq); fam, miss5 = pass5(fam); miss4 += ['| pass 5:'] + miss5; of = {w: i for i, x in enumerate(fam) for w in x}; o.append('pass 4, no such word: ' + ' '.join(miss4))
num = den = 0; bad = []
for l, ws in lem.items():
    t = sum(fq[w] for w in ws)
    if l[1] not in ('NOUN', 'VERB', 'ADJ', 'PROPN') or t < 5: continue
    c = CT()
    for w in ws: c[of[w]] += fq[w]
    num += c.most_common(1)[0][1]; den += t
    if c.most_common(1)[0][1] < .75 * t: bad.append((t, l[0], [' '.join(sorted((w for w in ws if of[w] == i), key=lambda w: -fq[w])[:5]) for i, _ in c.most_common(4)]))
o.append(f'cs: occurrences of the treebank\'s lemmas that stand in ONE family: {num} of {den} = {num / (den or 1):.3f}; lemmas broken: {len(bad)}'); o += [f'   {t} {a}: ' + ' / '.join(x) for t, a, x in sorted(bad, reverse=True)[:45]]
WRONG = {tuple(x.split('|')): None for x in 'агав|агава асии|асий асия|асий взыска|взыск дира|дир дуну|дун инде|инд ионы|ион иона|ион кацем|кац копр|копра лин|лина лукий|лукия любо|люб мил|мила нань|наня наста|наст паки|пак причта|причт сежу|сежа садок|садка туне|тун уреза|урез уроде|урод хору|хор чух|чуха скору|скора ссал|ссать плеща|плескать уди|удить болезную|болезный слана|слать сот|сотня туга|тугой туже|тугой верт|верть достоит|достоять архелай|архелая'.split()}
WRONG.update({tuple(x.split('|')[:2]): x.split('|')[2] for x in 'арефы|ареф|арефа кане|кан|кана ладию|ладий|ладия мамоне|мамон|мамона раме|рам|рама стопам|стоп|стопа чары|чар|чара болезную|болезный|болезновать туга|тугой|тужить'.split()})
def typed(ws, inv, F):
    r = typed0(ws, inv, F)
    for w in ws:
        for h in list(r):
            if (w, h) in WRONG:
                r.discard(h); n = WRONG[w, h]
                if n and n not in inv: r.add(n)
    return r
def typed0(ws, inv, F):
    # the dictionary form named by most of the family's occurrences (a second one only when it is nearly as strong); none when the text has it
    c = CT()
    for w in sorted(ws):
        for n in {n for n, p in rus(w) if common(n, w) >= max(3, len(w) - 4) and len(n) <= len(w) + 3}: c[n] += F[w]
    top = sorted(c.items(), key=lambda x: (-x[1], x[0]))[:1]; return {n for n, k in top if n not in inv and k >= .5 * sum(F[w] for w in ws)}
def write(k, fams, sha, src):
    F = FQ[k]; L = sorted(' '.join(sorted(ws, key=lambda x: (-F[x], x))) + ('|' + ' '.join(sorted(e)) if e else '') for ws, e in fams); have = {w for l in L for w in l.split('|')[0].split()}; miss = [w for w in F if w not in have]; two = CT(w for l in L for w in l.split('|')[0].split())
    t = json.dumps({'text': k, 'pack_sha256': sha, 'version': sha[:12], 'words': len(F), 'missing': miss, 'source': src, 'families': L}, ensure_ascii=False, separators=(',', ':')).encode(); (OUT / f'forms_{k}.json').write_bytes(t)
    o.append(f'{k}: words {len(F)}, families {len(L)}, missing {len(miss)}, words in 2+ families {sum(n > 1 for n in two.values())}, gz {len(gzip.compress(t, 9))}, version {sha[:12]}, sha of the table {hashlib.sha256(t).hexdigest()[:16]}')
fx = lambda k: hashlib.sha256((C / f'S515_packs/bible_{k}.json.gz').read_bytes()).hexdigest()
CSRC = 'families: CD S515 (own rules, the Greek verse beside, 4 173 pairs read by eye). Evidence for a part of the joins: the lemmas of the Old Church Slavonic treebank PROIEL / TOROT, UD edition (University of Oslo, CC BY-NC-SA 4.0; the authors\' own edition CC BY-NC-SA 3.0 US) and of OpenCorpora via pymorphy3 (CC BY-SA 3.0); the Greek = Robinson-Pierpont (public domain). The dictionary forms after | come mostly from OpenCorpora'
# csg = the same words in the civil script: the families come over verse by verse
g = DD(CT); VAR = CT()
for i, l in V['csg'].items():
    a = V['cs'][i]
    for tag, a1, a2, b1, b2 in difflib.SequenceMatcher(None, a, l, autojunk=False).get_opcodes():
        if tag == 'equal' or tag == 'replace' and a2 - a1 == b2 - b1:
            for x, y in zip(a[a1:a2], l[b1:b2]):
                if x == y or common(x, y) >= min(len(x), len(y)) - 2 or len(x) > 4 and difflib.SequenceMatcher(None, x, y).ratio() >= .75: g[y][of[x]] += 1; VAR[x, y] += x != y
F2 = DD(set); alone = []
for w in FQ['csg']:
    if g[w]: F2[g[w].most_common(1)[0][0]].add(w)
    elif w in of: F2[of[w]].add(w)
    else: alone.append(w); F2[w].add(w)
o.append(f'csg words with no pair in cs: {len(alone)}: ' + ' '.join(alone[:40])); twin = DD(set)
for (x, y), n in VAR.items():
    if n and x not in FQ['csg']: twin[y].add(x)   # «исцели» typed finds «изцели», «больша» finds «болша»
csgF, mh = homonyms(list(F2.values())); o.append(f'csg homonyms without a family: {mh}')
write('csg', [(ws, typed(ws, FQ['csg'], FQ['csg']) | {x for w in ws for x in twin[w]}) for ws in csgF], fx('csg'), CSRC)
tw = DD(set)
for (x, y), n in VAR.items():
    if n and y not in fq: tw[x].add(y)
fam, mh = homonyms(fam); o.append(f'cs homonyms without a family: {mh}')
write('cs', [(ws, typed(ws, fq, fq) | {y for w in ws for y in tw[w]}) for ws in fam], fx('cs'), CSRC)
# grc
GX = {s: set(ws) for s, ws in GF.items()}; al = 0
for w in GL:
    best = max(((common(w, x), s) for s, ws in GX.items() for x in ws if x[:3] == w[:3]), default=(0, None))
    if best[0] >= max(5, len(w) - 4): GX[best[1]].add(w)
    else: GX['-' + w] = {w}; al += 1
for w in list(FQ['grc']):
    if w not in S: continue
write('grc', [(ws, set()) for ws in GX.values()] + [({'ιδου'}, set())], fx('grc'), 'Strong\'s numbers of the Robinson-Pierpont text (byztxt, public domain)'); o.append(f'grc words left alone {al}')
inv = {k: DD(set) for k in V}
for k in V:
    for i, l in V[k].items():
        for w in l: inv[k][w].add(i)
for k, ws in (('cs', 'бог господь вера любовь отец слово дух павел евангелие чаша руку агнец'), ('csg', 'бог господь вера любовь отец слово дух павел евангелие чаша руку агнец'), ('grc', 'θεοσ κυριοσ πιστισ αγαπη λογοσ πατηρ πνευμα παυλοσ χαρισ χειρ')):
    L = [l.split('|') for l in json.loads((OUT / f'forms_{k}.json').read_text('utf-8'))['families']]
    o.append(k + ': ' + '; '.join(f'{w} {len(inv[k][w])} -> {len({i for l in L if w in (l[0] + " " + (l[1] if len(l) > 1 else "")).split() for x in l[0].split() for i in inv[k][x]})}' for w in ws.split()))
(C / 'S515_old_out.txt').write_text('\n'.join(o), 'utf-8'); print('ok')
