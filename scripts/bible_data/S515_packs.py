# S515 after T-1889: the six packs the site serves now -> S515_packs/ (three requests: cs, uk, csg; ru / en / grc = the app's bundled ones, their sha compared with the site's manifest); the makers turned to them
import gzip, hashlib, json, os, pathlib, shutil, subprocess, sys
C = pathlib.Path(__file__).parent; R = C.parent.parent; P = C / 'S515_packs'; P.mkdir(exist_ok=True)
M = {t['key']: t for t in json.loads((R / 'tasks/evidence-T-1889/manifest_after.json').read_text('utf-8-sig'))['texts']}; sha = lambda b: hashlib.sha256(b).hexdigest()
sys.path.insert(0, str(R / 'scripts')); os.chdir(R)
for k in ('uk', 'ru', 'en', 'cs', 'csg', 'grc'):
    p = P / f'bible_{k}.json.gz'; old = (C / f'S507_app/fixtures/bible_{k}.json.gz').read_bytes(); same = sha(old) == M[k]['version']
    if not p.exists():
        if same: p.write_bytes(old)
        else:
            import app_bible_api_check as ap
            st, gz, _ = ap.api('bible/pack?text=' + k, raw_ok=True); assert st == 200, (k, st); p.write_bytes(gz)
    b = p.read_bytes(); assert sha(b) == M[k]['version'], (k, sha(b)); j = json.loads(gzip.decompress(b))
    print(k, sha(b)[:12], len(b), 'the bundled pack is the site\'s own' if same else 'NEW against 1.0.24', '| verses', sum(len(ch['verses']) for chs in j['books'].values() for ch in chs.values()))
def turn(f, *ps):
    p = C / f; t = p.read_text('utf-8')
    for o, n in ps:
        if n in t and o not in t.replace(n, ''): continue
        assert o in t, (f, o); t = t.replace(o, n)
    p.write_text(t, 'utf-8', newline='\n')
for f in ('S515_forms_make.py', 'S515_old_get.py', 'S515_old_fam.py', 'S515_old_out.py'): turn(f, ('S507_app/fixtures/', 'S515_packs/'))
for f in ('S515_forms1.py', 'S515_forms_check.py', 'S515_forms_en.py'): turn(f, ('S513_vocab/', 'S515_vocab/'))
turn('S515_old_out.py', ("json.loads(json.dumps(hashlib.sha256((C.parent.parent / 'data/scripture/build/scripture_csg.sqlite').read_bytes()).hexdigest())), CSRC + '; made from the site\\'s sqlite of T-1885: version / pack_sha256 = that file, to be replaced by the gz pack\\'s')", "fx('csg'), CSRC)"),
 ("OUT = pathlib.Path(r'D:\\Developer\\ClodeDesctopProjects\\InokApp\\reports\\cloud_52\\forms')", "import os; OUT = pathlib.Path(os.environ.get('FORMS_OUT') or r'D:\\Developer\\ClodeDesctopProjects\\InokApp\\reports\\cloud_52\\forms')"))
t = (C / 'S513_a286_vocab.mjs').read_text('utf-8'); a = t.index('const ask ='); t = t[:a] + 'console.log(out.join("; "));\n'
t = t.replace("`${A}/fixtures/", "`${C}/S515_packs/").replace('S513_vocab', 'S515_vocab').replace('const o = {}; for', 'const o = {}; for'); (C / 'S515_vocab.mjs').write_text(t, 'utf-8', newline='\n')
r = subprocess.run(['node', str(C / 'S515_vocab.mjs')], capture_output=True, text=True, encoding='utf-8'); print(r.stdout, r.stderr[-800:])
for k in ('uk', 'cs', 'csg', 'ru', 'en', 'grc'):
    a, b = (json.loads((C / d / f'{k}.json').read_text('utf-8')) for d in ('S513_vocab', 'S515_vocab')); A, B = set(a), set(b)
    print(k, 'gone', len(A - B), ' '.join(sorted(A - B)[:30]), '| new', len(B - A), ' '.join(sorted(B - A)[:30]), '| other verses', sum(a[w] != b[w] for w in A & B))
