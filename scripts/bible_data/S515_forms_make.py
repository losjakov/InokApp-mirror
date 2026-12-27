# S515 A-286: THE maker of the tables of word forms (ru, uk, en) -> InokApp reports/cloud_52/forms/forms_<text>.json. One line = one family: the words of the text (commonest first) | forms a person may type that the text lacks
import collections, gzip, hashlib, json, pathlib, random, re
import S515_forms2 as F, S515_forms_en as E
from S515_forms_fix import fix
C = pathlib.Path(__file__).parent; import os; OUT = pathlib.Path(os.environ.get('FORMS_OUT') or r'D:\Developer\ClodeDesctopProjects\InokApp\reports\cloud_52\forms'); OUT.mkdir(exist_ok=True)
SRC = {'ru': 'OpenCorpora via pymorphy3-dicts-ru 2.4.417150.4580142, CC BY-SA 3.0; homonyms and old endings by hand', 'uk': 'dict_uk (LanguageTool) via pymorphy3-dicts-uk 2.4.1.1.1663094765, CC BY-NC-SA 4.0 (the authors; the package itself says CC BY-SA 3.0); homonyms by hand', 'en': 'own rules and list, no foreign data'}
def chapters(k):
    j = json.loads(gzip.decompress((C / f'S515_packs/bible_{k}.json.gz').read_bytes())); r = []
    def walk(x):
        if isinstance(x, list): [walk(y) for y in x]
        elif isinstance(x, dict):
            if isinstance(x.get('verses'), list): r.append(sum(not v.get('supplied') for v in x['verses']))
            else: [walk(y) for y in x.values()]
    walk(j); return r
rep = []
for k in ('ru', 'uk', 'en'):
    if k == 'en':
        inv, freq, fam = E.make(); extra = collections.defaultdict(set)
        for q, ws in fam.items():
            if q in E.IRR.split() : continue
            if len(ws) == 1 and next(iter(ws)) in E.NOT: continue
            for w in ws:
                if w == q or w not in E.NOT: extra[q] |= {b for b in E.bases(w) if len(ws) == 1 and not w.endswith(('er', 'ers')) or len(ws) == 1 and b == w[:-1] or b == q or b + 'e' == q}
            extra[q] = {b for b in extra[q] if b not in inv and re.search('[aeiouy]', b)} if q not in inv or len(ws) == 1 else set()
    else: inv, freq, fam, extra = F.make(k)[:4]
    fams = sorted({(' '.join(sorted(ws, key=lambda x: (-freq[x], x))), ' '.join(sorted(extra[q]))) for q, ws in fam.items()}); fams = fix(k, fams, inv); lines = [a + ('|' + b if b else '') for a, b in fams]
    raw = (C / f'S515_packs/bible_{k}.json.gz').read_bytes(); sha = hashlib.sha256(raw).hexdigest(); have = {w for a, _ in fams for w in a.split()}; miss = [w for w in inv if w not in have]
    d = {'text': k, 'pack_sha256': sha, 'version': sha[:12], 'words': len(inv), 'missing': miss, 'source': SRC[k], 'families': lines}
    t = json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode(); (OUT / f'forms_{k}.json').write_bytes(t)
    cnt = collections.Counter(w for a, _ in fams for w in a.split()); two = sorted(w for w in cnt if cnt[w] > 1)
    ch = chapters(k); i = 0; sizes = []; vw = collections.defaultdict(set); idx = collections.defaultdict(set)
    for w, l in inv.items():
        for v in l: vw[v].add(w)
    for n, l in enumerate(lines):
        for w in l.split('|')[0].split(): idx[w].add(n)
    for n in ch:
        fs = {f for v in range(i, i + n) for w in vw[v] for f in idx[w]}; i += n; sizes.append(len(gzip.compress('\n'.join(lines[f] for f in sorted(fs)).encode(), 9)))
    rep.append(f'{k}: words {len(inv)}, families {len(lines)}, words in 2+ families {len(two)}, missing {len(miss)}, file {len(t)} b, gz {len(gzip.compress(t, 9))}; chapters {len(ch)} ({i} verses), a chapter\'s own families gz avg {sum(sizes) // len(sizes)}, max {max(sizes)}; version {sha[:12]}; sha of the table {hashlib.sha256(t).hexdigest()[:16]}')
    rep.append('  two families: ' + ' '.join(two)); random.seed(515 + len(k)); mid = [l for l in lines if 3 <= len(l.split('|')[0].split()) <= 14]
    rep.append('  SAMPLE: ' + ' / '.join(random.sample(mid, 45)))
(C / 'S515_forms_make.txt').write_text('\n'.join(rep), 'utf-8'); print('ok')
