# S515: cs / csg WITHOUT the Oslo treebank and OpenCorpora (own rules + the public-domain Greek + CD's reading): what falls apart, what strangers come
import collections, json, os, pathlib, shutil, subprocess, sys
C = pathlib.Path(__file__).parent; D = C / 'S515_old'; T = C / 'S515_forms_new'; N = C / 'S515_forms_nodict'; N.mkdir(exist_ok=True)
p = C / 'S515_old_out.py'; t = p.read_text('utf-8')
if '(den or 1)' not in t: assert t.count('{num / den:.3f}') == 1; p.write_text(t.replace('{num / den:.3f}', '{num / (den or 1):.3f}'), 'utf-8', newline='\n')
shutil.copy(D / 'fam_cs.json', D / 'fam_cs_full.json'); shutil.copy(C / 'S515_old_out.txt', C / 'S515_old_out_full.txt')
env = {**os.environ, 'PYTHONHASHSEED': '0', 'FORMS_OUT': str(N), 'NODICT': '1'}
for f in ('S515_old_fam.py', 'S515_old_out.py'):
    r = subprocess.run([sys.executable, '-X', 'utf8', str(C / f)], capture_output=True, text=True, encoding='utf-8', env=env); print(f, r.returncode, r.stdout[-200:], r.stderr[-900:])
    if r.returncode: break
shutil.copy(D / 'fam_cs.json', D / 'fam_cs_nodict.json'); shutil.copy(D / 'fam_cs_full.json', D / 'fam_cs.json'); shutil.copy(C / 'S515_old_out_full.txt', C / 'S515_old_out.txt')
V = json.loads((D / 'words_cs.json').read_text('utf-8')); fq = collections.Counter(w for l in V.values() for w in set(l))
raw = [json.loads((D / f).read_text('utf-8')) for f in ('fam_cs_full.json', 'fam_cs_nodict.json')]; print('before the reading by eye: families', [len(x) for x in raw])
A, B = ([l.partition('|')[0].split() for l in json.loads((d / 'forms_cs.json').read_text('utf-8'))['families']] for d in (T, N)); print('after it: families', len(A), len(B))
def cut(X, Y):
    of = collections.defaultdict(set)
    for i, l in enumerate(Y):
        for w in l: of[w].add(i)
    o = []
    for l in X:
        g = collections.defaultdict(list)
        for w in l: g[min(of[w])].append(w)
        if len(g) > 1:
            q = sorted(g.values(), key=lambda ws: -sum(fq[w] for w in ws))
            for ws in q[1:]: o.append((sum(fq[w] for w in ws), ' '.join(sorted(ws, key=lambda w: -fq[w])[:7]) + ' < ' + ' '.join(sorted(q[0], key=lambda w: -fq[w])[:3]), len(ws)))
    return sorted(o, reverse=True)
a, b = cut(A, B), cut(B, A); tot = sum(fq.values())
print('LOST without them: pieces', len(a), 'words', sum(x[2] for x in a), 'uses', sum(x[0] for x in a), 'of', tot); print('; '.join(f'{n} {x[1]}' for n, x in enumerate(a, 1)))
print('NEW joins without them: pieces', len(b), 'words', sum(x[2] for x in b), 'uses', sum(x[0] for x in b)); print('; '.join(f'{n} {x[1]}' for n, x in enumerate(b, 1)))
print('helpers', sum(len(l.split('|')[1].split()) for l in json.loads((T / 'forms_cs.json').read_text('utf-8'))['families'] if '|' in l), sum(len(l.split('|')[1].split()) for l in json.loads((N / 'forms_cs.json').read_text('utf-8'))['families'] if '|' in l))
