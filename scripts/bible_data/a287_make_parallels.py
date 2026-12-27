# A-287: the table of parallel places: python -X utf8 a287_make_parallels.py <cross_references.txt> <canon_lookup.json> <out.json> <bible_en.json.gz> [exclusions.txt] [prefer.txt]
# cross_references.txt = OpenBible.info (CC BY; the copy measured: scrollmapper/bible_databases, sources/extras, its head says 2024-11-04)
# canon_lookup.json = the canons of Eusebius by modern verses (GZancewicz/hypomnema, texts/reference/eusebian_canons, MIT)
# out: {"<code>.<ch>.<v>": [[the other Gospels], [close in meaning]]}, a place = [code, ch, v, ch2, v2]; codes = the app's manifest
# NUMBERS: OpenBible counts as the KJV, the reader by its canonical v. The English pack keeps the KJV number of every part (parts[].ch / .v): the map is read from it, nothing by hand (CD S515)
# exclusions.txt: one per line «Mt.5.3 Lk.6.20» = this place is not shown at this verse (read by eye); «#» = a comment
import re, json, sys, gzip, hashlib, collections
OB = "Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev".split()
APP = "Mt Mk Lk Jn Act Rom 1Cor 2Cor Gal Eph Phil Col 1Thes 2Thes 1Tim 2Tim Tit Phlm Hebr Jac 1Pet 2Pet 1Jn 2Jn 3Jn Juda Apok".split()
CODE = dict(zip(OB, APP)); MIN_VOTES, MAX = 5, 8; BACK_VOTES, BACK_LONG = 8, 12  # a link read backwards: 8 votes at least, a place of 12 verses at most
def ref(s):
    m = re.match(r'^(\w+)\.(\d+)\.(\d+)$', s.strip()); return (CODE.get(m[1]), int(m[2]), int(m[3])) if m else None
RAW = {i: hashlib.sha256(open(sys.argv[i], 'rb').read()).hexdigest() for i in (1, 2, 4)}
MAP, HAVE = {}, set()
for c, chs in json.loads(gzip.decompress(open(sys.argv[4], 'rb').read()))['books'].items():
    for n, ch in chs.items():
        for v in ch['verses']:
            HAVE.add((c, int(n), v['v']))
            for q in v['parts']: MAP.setdefault((c, q['ch'], q['v']), (c, int(n), v['v']))
NO = set() if len(sys.argv) < 6 else {tuple(l.split('#')[0].split()) for l in open(sys.argv[5], encoding='utf8') if l.split('#')[0].strip()}
PREF = collections.defaultdict(list)  # prefer.txt: «verse place place ...» = these stand first; only links the index itself has, either way
for l in open(sys.argv[6], encoding='utf8') if len(sys.argv) > 6 else []:
    w = l.split('#')[0].split()
    if w: PREF[w[0]] = w[1:]
ob = collections.defaultdict(dict); last = {}
for l in open(sys.argv[1], encoding='utf8'):
    a = l.rstrip('\n').split('\t'); f = ref(a[0]) if a else None
    if not f or not f[0]: continue
    last[f[:2]] = max(last.get(f[:2], 0), f[2]); t = a[1].split('-'); x, y = ref(t[0]), ref(t[-1])
    f, x, y = MAP.get(f), x and MAP.get(x), y and MAP.get(y)
    if f and x and y and x[0] == y[0]: k = (x[0], *x[1:], *y[1:]); ob[f][k] = max(ob[f].get(k, -99), int(a[2]))
def span(s):  # '4 - 1.7B-8', '10 - 3.16B-E', '232 - 23.13 (-14, in note)', '273 - 25.31-26.1', '202 - 19.24C (=19.25 NRSV) -27'
    s = re.sub(r'[A-Za-z\s]', '', re.sub(r'\(.*?\)', '', s.split(' - ', 1)[1])).strip('-'); a = s.split('-'); c, v = map(int, a[0].split('.'))
    e = (c, v) if len(a) == 1 else tuple(map(int, a[1].split('.'))) if '.' in a[1] else (c, int(a[1])); return c, v, *e
G = {'Matthew': 'Mt', 'Mark': 'Mk', 'Luke': 'Lk', 'John': 'Jn'}; eu = collections.defaultdict(list)
# THE LOST ZERO (CD S517, 27.12.2026): the source file writes a single verse that ends in 0 without its zero («102 - 9.5» = Mk 9:50,
# «46 - 6.2» = Lk 6:20, «286 - 26.3» = Mt 26:30). The sections of a Gospel are numbered in the order of its text: a one-digit single verse
# that stands BEFORE THE END of the section numbered before it, while ten times that verse stands after that end and not after the next
# section's start, is read with the zero. Counted: 34 (second pass, 27.12: «9.1» after «9.1-9» = Mk 9:10; also Mk 10:10, Lk 7:10, Lk 19:10).
# The one true break of the order stays: Mt section 26 (5:5) before section 27 (5:4).
CAN = json.load(open(sys.argv[2], encoding='utf8')); SEC = collections.defaultdict(dict)
for d in CAN.values():
    for g, s in d.items(): SEC[g][int(s.split(' - ')[0])] = s.split(' - ', 1)[1]
ZERO = {}
for g, secs in SEC.items():
    ns = sorted(secs); st = {n: span('0 - ' + secs[n]) for n in ns}
    for i, n in enumerate(ns):
        c, v = st[n][:2]; p = st[ns[i - 1]][2:] if i else (0, 0); x = st[ns[i + 1]][:2] if i + 1 < len(ns) else (99, 0)
        if re.fullmatch(r'\d+\.\d', secs[n].strip()) and (c, v) <= p and p < (c, v * 10) <= x: ZERO[(g, n)] = secs[n].strip() + '0'
assert len(ZERO) == 34, sorted(ZERO.items())
def fixed(g, s):
    n = int(s.split(' - ')[0]); return '%d - %s' % (n, ZERO[(g, n)]) if (g, n) in ZERO else s
for g, secs in SEC.items():
    ns = sorted(secs); st = [span(fixed(g, '%d - %s' % (n, secs[n]))) for n in ns]
    bad = [(g, ns[i]) for i in range(1, len(ns)) if st[i][:2] < st[i - 1][:2] or st[i - 1][2:] > st[i][:2] or st[i][2:] < st[i][:2]]; assert bad in ([], [('Matthew', 27)]), bad  # starts in order, no end past the next start, no end before its start
for d in CAN.values():
    R = {G[g]: span(fixed(g, s)) for g, s in d.items()}
    for g, (c, v, c2, v2) in R.items():
        while len(R) > 1 and (c, v) <= (c2, v2):
            for h, w in R.items():
                if h != g and [h, *w] not in eu[(g, c, v)]: eu[(g, c, v)].append([h, *w])
            v += 1
            if v > last[(g, c)]: c, v = c + 1, 1
def over(a, b): return a[0] == b[0] and (a[1], a[2]) <= (b[3], b[4]) and (b[1], b[2]) <= (a[3], a[4])
for v, l in eu.items():  # JOINED: two sections of the canons that share a verse (Mk 14:20-21 and 14:21) = one place
    one = []
    for z in l:
        while (q := next((q for q in one if over(q, z)), None)): one.remove(q); z = [z[0], *min(q[1:3], z[1:3]), *max(q[3:5], z[3:5])]
        one.append(z)
    eu[v] = sorted(one, key=lambda z: (APP.index(z[0]), *z[1:]))
out = {}; used = set(); back = collections.defaultdict(dict)
for f, ks in ob.items():
    for k, n in ks.items():
        if n >= BACK_VOTES and k[1] == k[3] and k[4] - k[2] < BACK_LONG:
            for w in range(k[2], k[4] + 1): back[(k[0], k[1], w)][(*f, *f[1:])] = n
for v in sorted(set(ob) | set(eu), key=lambda z: (APP.index(z[0]), z[1], z[2])):
    near = []; gone = 0
    for w in PREF.get('%s.%d.%d' % v, []):
        c = [(n, k) for d in (ob, back) for k, n in d.get(v, {}).items() if '%s.%d.%d' % tuple(k[:3]) == w]; assert c, ('not a link of the index', v, w)
        if not any(over(max(c)[1], q) for q in eu.get(v, [])): near.append(list(max(c)[1]))
    for k, n in sorted(ob.get(v, {}).items(), key=lambda z: -z[1]):
        k = list(k)
        if n < MIN_VOTES or len(near) + gone == MAX: break
        if ('%s.%d.%d' % v, '%s.%d.%d' % tuple(k[:3])) in NO: gone += 1; used.add(('%s.%d.%d' % v, '%s.%d.%d' % tuple(k[:3]))); continue
        if not over(k, [v[0], v[1], v[2], v[1], v[2]]) and not any(over(k, q) for q in eu.get(v, []) + near): near.append(k)
    for k, n in sorted(back.get(v, {}).items(), key=lambda z: -z[1]):  # only the slots left free
        k = list(k); e = ('%s.%d.%d' % v, '%s.%d.%d' % tuple(k[:3]))
        if len(near) + gone >= MAX: break
        if e in NO: gone += 1; used.add(e); continue
        if not over(k, [v[0], v[1], v[2], v[1], v[2]]) and not any(over(k, q) for q in eu.get(v, []) + near): near.append(k)
    if eu.get(v) or near: out['%s.%d.%d' % v] = [eu.get(v, []), near]
# THE TEST: every verse and both ends of every place stand in the app's text; the moved ones open the right words; every exclusion is used
for a, (e, n) in out.items():
    q = a.rsplit('.', 2); assert (q[0], int(q[1]), int(q[2])) in HAVE, a
    assert not [1 for i, z in enumerate(e + n) for q in (e + n)[:i] if over(z, q)], ('a place repeated', a)
    for z in e + n: assert (z[0], z[1], z[2]) in HAVE and (z[0], z[3], z[4]) in HAVE, (a, z)
assert MAP[('Rom', 16, 25)] == ('Rom', 14, 24) and MAP[('Rom', 16, 27)] == ('Rom', 14, 26) and MAP[('2Cor', 13, 14)] == ('2Cor', 13, 13) and MAP[('Act', 19, 41)] == ('Act', 19, 40)
assert not NO - used, ('an exclusion that excludes nothing', sorted(NO - used))
print('moved numbers:', ' '.join('%s.%d.%d=%d.%d' % (*a, *b[1:]) for a, b in MAP.items() if a != b))
raw = json.dumps({'made_from': {'openbible_cross_references': RAW[1], 'eusebian_canons': RAW[2], 'numbering_pack_en': RAW[4]}, 'source': 'OpenBible.info, CC BY; canons of Eusebius of Caesarea: GZancewicz/hypomnema, MIT', 'places': out}, separators=(',', ':')).encode(); open(sys.argv[3], 'wb').write(raw)
n = [len(a) + len(b) for a, b in out.values()]
print('verses', len(out), 'of them with the other Gospels', sum(1 for a, _ in out.values() if a), 'places', sum(n), 'median', sorted(n)[len(n) // 2], 'bytes', len(raw), 'gz', len(gzip.compress(raw)), 'sha256', hashlib.sha256(raw).hexdigest()[:16])
