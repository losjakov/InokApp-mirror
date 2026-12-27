# all six tables on the site's present packs -> the trial folder; what moved against the ready ones
import hashlib, json, os, pathlib, subprocess, sys
C = pathlib.Path(__file__).parent; T = C / 'S515_forms_new'; O = pathlib.Path(r'D:\Developer\ClodeDesctopProjects\InokApp\reports\cloud_52\forms'); env = {**os.environ, 'FORMS_OUT': str(T), 'PYTHONHASHSEED': '0'}
for f in sys.argv[1:] or ('S515_forms_make.py', 'S515_forms_check.py', 'S515_old_get.py', 'S515_old_fix.py', 'S515_old_fam.py', 'S515_old_out.py'):
    r = subprocess.run([sys.executable, '-X', 'utf8', str(C / f)], capture_output=True, text=True, encoding='utf-8', env=env); print(f, r.returncode, r.stdout[-500:].strip(), r.stderr[-1500:]); assert r.returncode == 0, f
for l in (C / 'S515_old_out.txt').read_text('utf-8').splitlines():
    if not l.startswith('   '): print(l[:420])
for k in ('ru', 'uk', 'en', 'cs', 'csg', 'grc'):
    raw = (T / f'forms_{k}.json').read_bytes(); a, b = json.loads((O / f'forms_{k}.json').read_text('utf-8')), json.loads(raw); A, B = set(a['families']), set(b['families'])
    print(k, hashlib.sha256(raw).hexdigest()[:16], b['version'], 'missing', len(b['missing']), 'families', len(b['families']), 'changed rows', len(A ^ B))
    if k in ('cs', 'csg', 'grc'): print('   gone:', '; '.join(sorted(A - B)[:25]), '\n   new:', '; '.join(sorted(B - A)[:25]))
