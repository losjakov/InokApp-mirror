# S515 A-286: the READY tables against S513's 31 words + English by hand; every word of the text present; every typed-only form really absent from the text
import collections, json, pathlib, re
C = pathlib.Path(__file__).parent; import os; T = pathlib.Path(os.environ.get('FORMS_OUT') or r'D:\Developer\ClodeDesctopProjects\InokApp\reports\cloud_52\forms'); src = (C / 'S513_a286_forms.mjs').read_text('utf-8'); out = []
EN = {'love': 'love loved lovest loveth lovedst', 'believe': 'believe believed believest believeth believing', 'king': 'king kings', 'father': "father fathers father's", 'light': 'light lights lighted lighteth lighting', 'pray': 'pray prayed prayest prayeth praying', 'speak': 'speak speakest speaketh spake spakest spoken speaking', 'child': "child children child's children's", 'evening': 'evening', 'beast': 'beast beasts', 'priest': "priest priests priest's", 'thing': 'thing things', 'guest': 'guest guests', 'feast': 'feast feasts', 'this': 'this', 'his': 'his', 'prince': 'prince princes', 'mars': 'mars'}
for k in ('ru', 'uk', 'en'):
    inv = json.loads((C / f'S515_vocab/{k}.json').read_text('utf-8')); d = json.loads((T / f'forms_{k}.json').read_text('utf-8')); by = collections.defaultdict(set); fam = []
    for n, l in enumerate(d['families']):
        a, _, b = l.partition('|'); fam.append(a.split())
        for w in a.split() + b.split(): by[w].add(n)
        assert not [w for w in b.split() if w in inv], l
    assert all(w in by for w in inv) and not d['missing']
    if k == 'en': W = [(w, f) for w, f in EN.items()]
    else: W = [(m[0], m[2]) for m in re.findall(r"([\w]+): (['\"])(.*?)\2(?=[,}} ]|$)", re.search(rf"\n  {k}: \{{(.*?)\}}", src, re.S).group(1))]
    tot = [0, 0, 0]
    for w, fs in W:
        need = {i for f in fs.split() for i in inv.get(f, [])}; g = {i for n in by.get(w, ()) for x in fam[n] for i in inv[x]}; tot[0] += len(need); tot[1] += len(need - g); tot[2] += len(g - need)
        if need != g: out.append(f'{k} {w}: missed {len(need - g)}, more {len(g - need)}: {" ".join(sorted({x for n in by[w] for x in fam[n]} - set(fs.split())))}')
    out.append(f'{k}: {len(W)} words, verses needed {tot[0]}, missed {tot[1]}, more {tot[2]}')
for k, w in (('uk', 'ісус'), ('uk', 'ісуса'), ('uk', 'якір'), ('ru', 'якорь'), ('ru', 'церковь'), ('ru', 'брат')):
    d = json.loads((T / f'forms_{k}.json').read_text('utf-8')); out.append(f'{k} «{w}» -> ' + ' / '.join(l for l in d['families'] if w in re.split('[ |]', l)))
(C / 'S515_forms_check.txt').write_text('\n'.join(out), 'utf-8'); print('checked')
