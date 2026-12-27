# S515, the last round before the site's launch (letter of S516, 27.12 11:49): (1) послана, (2) possessives apart from the name, (3) two uk joins, (4) reflexive verbs with their verbs (ru, uk), exceptions by eye; (5) NODICT = cs / csg without the treebank and OpenCorpora
import json, os, pathlib, re, subprocess, sys
C = pathlib.Path(__file__).parent; T = C / 'S515_forms_new'
def sub(f, *ps):
    p = C / f; t = p.read_text('utf-8')
    for o, n in ps:
        if n in t: continue
        assert t.count(o) == 1, (f, t.count(o), o[:70]); t = t.replace(o, n)
    p.write_text(t, 'utf-8', newline='\n')
# (4) the pairs of S515_r1_look.py, numbered there; NO = the reflexive is another word by its meaning (находить / находиться, молить / молиться, оказать / оказаться, uk коли / колись ...)
src = (C / 'S515_r1_look.py').read_text('utf-8')
if 'S515_refl.json' not in src:
    a = "print('no plain verb in the text:', ' '.join(sorted(no)))"; assert src.count(a) == 1
    src = src.replace(a, a + "; REFL[k] = [[x.split(': ')[1].split()[0], x.split(' < ')[1].split()[0]] for x in sorted(o)]").replace("for k in ('ru', 'uk'):\n", "REFL = {}\nfor k in ('ru', 'uk'):\n", 1).replace("for w in 'любодіяти", "(C / 'S515_refl.json').write_text(json.dumps(REFL, ensure_ascii=False), 'utf-8')\nfor w in 'любодіяти", 1); (C / 'S515_r1_look.py').write_text(src, 'utf-8', newline='\n')
if not (C / 'S515_refl.json').exists():
    r = subprocess.run([sys.executable, '-X', 'utf8', str(C / 'S515_r1_look.py')], capture_output=True, text=True, encoding='utf-8'); assert r.returncode == 0, r.stderr[-800:]
R = json.loads((C / 'S515_refl.json').read_text('utf-8')); print({k: len(v) for k, v in R.items()}, R['ru'][99], R['uk'][150], R['ru'][81])
sub('S515_forms_fix.py', ("def fix(k, fams, inv):\n", '''import json, pathlib
REFL_NO = {'ru': {19, 28, 34, 38, 44, 48, 54, 82, 100, 123, 129, 130, 164, 177, 178, 202, 203, 205, 233, 275, 281, 290, 305, 306, 307, 308, 309, 312, 325}, 'uk': {32, 33, 41, 58, 77, 84, 86, 89, 92, 93, 118, 129, 135, 143, 144, 148, 149, 151, 176, 184, 203, 207, 209, 210, 214, 280, 287, 297, 298, 309}}
def fix(k, fams, inv):
'''), ("    for r in HELP[k]:\n", '''    if k in REFL_NO:   # a reflexive verb stands with its verb, as in cs and in Greek (the passive is a form of the verb); REFL_NO = another word by its meaning
        for n, (a, b) in enumerate(json.loads((pathlib.Path(__file__).parent / 'S515_refl.json').read_text('utf-8'))[k], 1):
            if n in REFL_NO[k]: continue
            x = [f for f in F if a in f[0] and any(not w.endswith(('ся', 'сь')) for w in f[0])]; y = [f for f in F if b in f[0] and all(w.endswith(('ся', 'сь')) for w in f[0])]
            if not x or not y: continue
            x = max(x, key=lambda f: sum(len(inv[w]) for w in f[0]))
            for f in y: x[0] += f[0]; x[1] += f[1]; F.remove(f)
    for r in HELP[k]:
'''), ("uk=T('павел павла;", "uk=T('любодіяти любодіяли; знають знаючим; павел павла;"), ("ru=T('золотую золотого;", "ru=T('соделавшихся соделалась соделались соделалось соделался; золотую золотого;"))
# (1), (2) cs / csg
sub('S515_cs5.py', ("    return [x for x in F.values() if x], miss", '''    # possessives stand apart from the name in every case, as «христов» and as in ru; the dative in -ови / -еви stays with the name
    for r in POSS:
        ws, _, m = r.partition(' > '); n = max(F) + 1; F[n] = set()
        for w in ws.split():
            if w in of: F[of[w]].discard(w); F[n].add(w); of[w] = n
            else: miss.append('poss ' + w)
        if m: join(ws.split()[0], m)
    return [x for x in F.values() if x], miss
POSS = [x.strip() for x in \'\'\'послана > посла; исааце > исаак; авелева; авраамовы > авраамле; андреов андреова; антихристов; апостолова; архиереова архиереовых; аминадавов; арамов; воозов; елиакимов; енохов; есромов; ионанов; иорамов; наассонов; овидов; салмонов; фаресов; зоровавелев; салафиилев; иосиев иосиева; матфатов; иассонов; гамалиилову; александрову; игемонове игемоновы;
израилев израилевым израилевых израилева израилевы израилеву израилевыми израилево израилевома израилевыма; иаковль иаковля иаковли иаковлю; иоанновы иоаннова иоаннове иоанновых > иоанново; иродове > иродова; иродиадина; иудова иудов иудове иудову иудовы иудовых иудин иудина; левиин левиина; мариины > мариин; манассиина; мелхиседекову;
моисеова моисеов моисеову моисеово моисеовы моисеовых моисеове; павлов павловы павлово павлову павловыма; пилатовым; сатанин сатанина сатанино сатанину сатанины сатаниных; сионове; сихемова; фараонова фараоновы; кесареве кесарев > кесарева; давидов давидова давидове давидовыми давидову; диаволь; ехиднова; рабынин рабынина; вседержителева; зеведеа зеведеом; руфову; кифин; сарриных\'\'\'.replace('\\n', ' ').split(';')]'''))
# (5)
sub('S515_old_make.py', ("import pymorphy3\nM = ", "import os\nif os.environ.get('NODICT'): OI = DD(CT)\nimport pymorphy3\nM = "), ("def rus(w):\n", "def rus(w):\n    if os.environ.get('NODICT'): return []\n"))
env = {**os.environ, 'PYTHONHASHSEED': '0', 'FORMS_OUT': str(T)}
r = subprocess.run([sys.executable, '-X', 'utf8', str(C / 'S515_all6.py')], capture_output=True, text=True, encoding='utf-8', env=env); print(r.stdout[:3400], r.stderr[-1200:]); assert r.returncode == 0
print((C / 'S515_forms_check.txt').read_text('utf-8'))
L = {k: json.loads((T / f'forms_{k}.json').read_text('utf-8'))['families'] for k in ('ru', 'uk', 'cs', 'csg')}
for k, ws in (('ru', 'спасти молить молиться находить показать родить соделался крестить учить'), ('uk', 'показати молити коли любодіяти знають спасти'), ('cs', 'послана моисей моисеов павел павлов израиль израилев иуда иудов иаков иаковль исааков исаак симон иоаннов иродов иродова давид давидов зеведеа левиин архиерее архиереова кесарев')):
    for w in ws.split(): print(k, w, '::', ' /// '.join(l[:230] for l in L[k] if w in l.split('|')[0].split()))
