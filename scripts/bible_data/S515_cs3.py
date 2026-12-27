# S515 A-286 pass 3 for cs: the strays of window s695 (stray_cs.txt) read one by one by CD S515 (NO = another word), whole words joined by hand, homonyms in both families
from S515_old_make import *
STRAY = [x.split('  <-  ') for x in (C.parent.parent / 'tasks/evidence-T-1886/stray_cs.txt').read_text('utf-8').splitlines()[1:] if '<-' in x]
STRAY = [(re.sub(r'\(\d+\)', '', a).split(), b.split()) for a, b in STRAY]
NO = {int(x) for x in '1 2 3 8 10 11 14 15 17 18 23 29 33 34 37 43 48 51 52 58 59 64 74 76 78 79 80 81 82 83 84 85 90 97 98 103 109 115 116 120 126 127 130 131 133 138 139 143 148 149 152 187 197 207 210 212 221 225 231 239 251 265 267 291 340 341 368 369 370 371 375 378 380 383 392 395 406 408 424 430 431 435 460 473'.split()}
# hand joins: «a b c» = the families that hold these words are one word
JOIN = [x.split() for x in '''кесарию кесарии;вечеру вечер;множайшии множайше множайшую множайших множайши множайший;тайно тайных;иисусов иисусовых;исцеления исцелений;скверну скверны;оправдан оправдати;
есть бысть бы будет;весь вся;сей сия;мой моя;всяк всякаго;вероваша веруяй;глагола глаголюща глаголющии;приемлет прием;рече речем;наша нашего;ему нему;брата братие;весте ведый;человек человека;имать имущи'''.replace('\n', '').split(';')]
def pass3(fam, log=None):
    F = {i: set(x) for i, x in enumerate(fam)}; of = {w: i for i, x in F.items() for w in x}
    def join(a, b):
        i, j = of[a], of[b]
        if i == j: return
        if len(F[i]) > len(F[j]): i, j = j, i
        F[j] |= F[i]
        for w in F.pop(i): of[w] = j
    for n, (a, b) in enumerate(STRAY, 1):
        if n in NO: continue
        for w in a:
            if w in of and b[0] in of: join(w, b[0])
            elif log is not None: log.append(('ABSENT', n, w, b[0]))
    for ws in JOIN:
        ws = [w for w in ws if w in of or print('absent', w)]
        for w in ws[1:]: join(w, ws[0])
    return [x for x in F.values()]
if __name__ == '__main__':
    fq = FQ['cs']; log = []; L = pass3([l.partition('|')[0].split() for l in json.loads((C / 'S515_forms_new/forms_cs.json').read_text('utf-8'))['families']], log); print(log[:20]); L.sort(key=lambda x: -sum(fq[w] for w in x)); of = {w: i for i, l in enumerate(L) for w in l}
    ST = json.loads((D / 'stems.json').read_text('utf-8'))['cs']; R = align(lambda w: w); FR = [CT() for _ in L]
    for w, i in of.items(): FR[i].update({s: x for s, x in R[w].items()})
    inv = {s: max(ws, key=lambda w: FQ['grc'][w]) for s, ws in GF.items()}; g = lambda i: '/'.join(inv.get(s, s)[:9] for s, _ in FR[i].most_common(2))
    END = sorted('аго яго ому ему ыми ими ых их ым им ой ей ою ею ую юю ая яя ое ее ия ие ыя ий ый ии ию иях иям ию ом ем ам ям ах ях ех ов ев ове еве ови еви а я о е у ю ы и ь ет ит ут ют ат ят ете ите еши иши ем им ати ити ети ти ша ше шася ся аше яше аху яху ах ох ех ав ив ев вше вша вшу вый щи ща ще щу щий щии щих щим щему щаго щая щыя щя щым л ла ли ло н на но ни ны ный ная ное ннии ннаго нному нным нных н'.split(), key=len, reverse=True)
    def stem(w):
        for e in END:
            if w.endswith(e) and len(w) - len(e) >= 3: return alt(w[:-len(e)])
        return alt(w)
    K = DD(set)
    for w, i in of.items(): K['s' + ST[w]].add(i); K['e' + stem(w)].add(i); K['l' + tidy(w)[:5]].add(i) if len(w) >= 7 else 0
    P = {}
    for k, s in K.items():
        s = sorted(s)
        for x in range(len(s)):
            for y in range(x): P.setdefault((s[x], s[y]), set()).add(k[0])
    use = [sum(fq[w] for w in l) for l in L]; top = lambda i, n: ' '.join(sorted(L[i], key=lambda w: -fq[w])[:n]); o = []
    for (i, j), k in P.items():
        cs = cosine(FR[i], FR[j]); cp = max(common(a, b) for a in list(L[i])[:30] for b in list(L[j])[:60])
        if use[i] >= 2 and cs >= .12 and cp >= 2 or cs >= .5 and cp >= 3 or use[i] >= 12 and 'e' in k: o.append((-use[i], f'{use[i]} {top(i, 5)} [{g(i)}] < {top(j, 3)} [{g(j)}] {cs:.1f}'))
    o = [x for _, x in sorted(o)]; print(len(L), 'one-word', sum(len(x) == 1 for x in L), 'uses in them', sum(u for u, x in zip(use, L) if len(x) == 1), 'pairs', len(P), 'to read', len(o)); (C / 'S515_cs3.txt').write_text('\n'.join(f'{n} {x}' for n, x in enumerate(o, 1)), 'utf-8')
