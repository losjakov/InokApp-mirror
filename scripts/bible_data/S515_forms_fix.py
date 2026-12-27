# S515 A-286, 27.12: corrections laid over the ready families: the reading of window s695 (wrong_families.md) decided by S516, and CD S515's own reading of the helpers
# a family = [words of the text], [helpers: forms people type, absent from the text]. Every rule must find its family: a rule that finds nothing stops the maker
import re
def T(s): return [x.strip() for x in s.replace('\n', ' ').split(';') if x.strip()]
OUT = dict(  # «word word @ mark» = these words leave the family that holds the mark
 ru=T('кос @ косу; жало жала @ жнешь; сажен @ садили; велико @ больше'),
 uk=T('спадуть спаде спадеш @ спасла; жало жала @ жнеш; ставши @ ставить; ради @ раду; путі @ пута; сходах @ сходу; варто @ вартою; та @ тому'),
 en=T('wasted arts @ was; hasted hasting @ had; founded @ find; layedst lied lies @ lieth; bounds @ bind; tears @ torn; blessed @ blessed'))
GONE = dict(  # the whole family goes: its words live in another one
 ru=T('лев левой; поле пола'), uk=T('волі вола; морі мор; мить мито миють; пристали пристав пристань'), en=[])
NEW = dict(  # «words | helpers» (a helper that the text has falls out by itself)
 ru=T('кос; косу | коса; жало жала; сажен | сажень саженей; пола | пол'),
 uk=T('спадуть спаде спадеш | спадати; мор; жало жала; мить | миті миттю; мито | мита; миють | мити; ради; сходах | сходи; варто; та'),
 en=T('arts; founded; lie lying lied lies; bounds; tears | tear'))
JOIN = dict(  # the families that hold these words become one; «+ helpers»
 ru=T('соделавшихся соделалась соделались соделалось соделался; золотую золотого; ж же; бы + б; от + ото; под + подо; без + безо; перед + передо'),
 uk=T('любодіяти любодіяли; знають знаючим; павел павла; в у; і й; з із зі + зо; ж же; б би; від + од; над наді; під + піді; о об; пристав пристати + пристанути'),
 en=T('calves calf; selves self; staves staff; egyptians egyptian; manifested manifest; olives olive; sometimes sometime; always alway; a an; waste wasted; haste hasted hasting; bless blessed'))
HELP = dict(  # «word: helpers» = the helpers of the family are these and no others («word:» = none)
 ru=T('аса:; иров:; вон:; мяты: мята; моры: мор; кос:; чину: чин; инде:; агав:; антипа:; архелай:; асия:; иона:; кварт:; кане: кана; колоссах: колоссы; корей:; лин:; луций:; мелит:; наин:; салима: салим; рахиль:; секунд:; садок:; феофил:; филимону: филимон; артему: артема; суете: суета суеты суету; делись: делиться'),
 uk=T('арам:; ані:; досі:; коли:; шию: шия шиї; ананія:; агав:; антипа:; архипові: архип; аса:; газу: газа; дамар:; кану: кана; карпа: карп карпо; кварт:; корей:; наїн:; осії: осія; рим:; секунд:; тертій:; якового:; торговці: торговець; сіна:; люті: лютий; дяка:; далі:; доки:; жару: жар; ложе:; рік:; хижі: хижий; ношу:; косу: коса кос; тем:; кумі:; олії: олія; ланами: лан; наді:; пристань:'),
 en=[])
# English helpers: made anew, one true dictionary form or none
E_E = set('abased abasing accursed admired advised alienated alleging amazed appeased arrived assembled assembling behoved broided communed confused consecrated coupled craved created danced dancing dedicated defamed derided describeth determined devised discouraged dispersed displeased disposed disputed disputing dissembled dissolved divorced doting dureth embraced embracing enabled endued enticed enticing espoused expired framed gazing hoised illuminated imposed inclosed injured intruding jangling kindled kindleth mingled mused perjured pineth polluted prating rehearsed renounced rescued resolved revived sprinkled sprinkling strangled swaddling swerved tinkling tortured transfigured translated twinkling unclothed changed judged'.split())
E_NONE = set('farthing ashamed almsdeeds altogether hatred hireling everlasting cunning childbearing cockcrowing dayspring feebleminded highminded likeminded selfwilled stiffnecked tenderhearted brokenhearted doubletongued fourfooted twoedged beloved hungred heed jared obed reed longsuffering lowring offscouring surfeiting sweetsmelling unleavened unfeigned unlearned undefiled unspotted unprepared uncondemned unmarried uncircumcised unbelieving wellbeloved wellpleasing wretched crooked fatted soothsaying unawares sporting tiling tackling graveclothes oftentimes ofttimes themselves ourselves yourselves handwriting eldest amos amplias ananias apelles aretas assos athens barachias boanerges chios cleopas cleophas coos crescens diotrephes divers dorcas enos euodias euphrates jambres jannes lysanias lysias matthias mattathias nymphas olympas paphos parmenas patmos pergamos pudens reins rhodes samos shambles stachys theudas tiberias tidings troas urias zelotes zenas æneas victuals zebedee'.split())
E_IS = {'tied': 'tie', 'repliest': 'reply', 'partakest': 'partake', 'foreseeing': 'foresee', 'expelled': 'expel', 'calves': 'calf', 'staves': 'staff', 'selves': 'self', 'partaker': 'partake', 'aloes': 'aloe', 'shoes': 'shoe', 'foes': 'foe'}
ES = set('eyewitnesses torches'.split())
def english(w):
    if w in E_NONE: return None
    if w in E_IS: return E_IS[w]
    if w.endswith("'s"): return w[:-2]
    if w.endswith('er'): return None
    if w.endswith('ies'): return w[:-3] + 'y'
    if w in ES: return w[:-2]
    m = re.match(r'(.+?)(eth|ed|ing)$', w)
    if m:
        s = m[1]
        return s + 'e' if w in E_E else s[:-1] if len(s) > 3 and s[-1] == s[-2] and s[-1] not in 'slfz' else s
    return w[:-1] if w.endswith('s') and not w.endswith('ss') else None
import json, pathlib
REFL_NO = {'ru': {19, 28, 34, 38, 44, 48, 54, 82, 100, 123, 129, 130, 164, 177, 178, 202, 203, 205, 233, 275, 281, 290, 305, 306, 307, 308, 309, 312, 325}, 'uk': {32, 33, 41, 58, 77, 84, 86, 89, 92, 93, 118, 129, 135, 143, 144, 148, 149, 151, 176, 184, 203, 207, 209, 210, 214, 280, 287, 297, 298, 309}}
def fix(k, fams, inv):
    F = [[a.split(), b.split()] for a, b in fams]
    def of(*ws):
        h = [f for f in F if all(w in f[0] for w in ws)]; assert h, (k, 'no family', ws); return h
    if k == 'en':
        for f in F:
            if f[1]: f[1] = sorted({b for b in map(english, f[0]) if b})
    for r in GONE[k]: h = of(*r.split()); assert len(h) == 1, (k, r, h); F.remove(h[0])
    for r in OUT[k]:
        ws, mark = r.split(' @ '); ws = ws.split()
        if ws == [mark]: continue
        for w in ws:
            for f in of(w, mark): f[0].remove(w)
    for r in NEW[k]: a, _, b = r.partition(' | '); F.append([a.split(), b.split()])
    have = {w for f in F for w in f[0]}
    for r in JOIN[k]:
        a, _, b = r.partition(' + '); hit = []
        for w in a.split():
            if w not in have: F.append([[w], []]); have.add(w)
            hit += [f for f in of(w) if f not in hit]
        one = [[], b.split()]
        for f in hit: F.remove(f); one[0] += f[0]; one[1] += f[1]
        F.append(one)
    if k in REFL_NO:   # a reflexive verb stands with its verb, as in cs and in Greek (the passive is a form of the verb); REFL_NO = another word by its meaning
        for n, (a, b) in enumerate(json.loads((pathlib.Path(__file__).parent / 'S515_refl.json').read_text('utf-8'))[k], 1):
            if n in REFL_NO[k]: continue
            x = [f for f in F if a in f[0] and any(not w.endswith(('ся', 'сь')) for w in f[0])]; y = [f for f in F if b in f[0] and all(w.endswith(('ся', 'сь')) for w in f[0])]
            if not x or not y: continue
            x = max(x, key=lambda f: sum(len(inv[w]) for w in f[0]))
            for f in y: x[0] += f[0]; x[1] += f[1]; F.remove(f)
    for r in HELP[k]:
        w, _, b = r.partition(':')
        for f in of(w): f[1] = b.split()
    out = set(); freq = {w: len(v) for w, v in inv.items()}
    for a, b in F:
        a = sorted(set(a), key=lambda x: (-freq[x], x)); b = set(b)
        if k == 'uk': b |= {x.replace('ґ', 'г') for x in b}
        if a: out.add((' '.join(a), ' '.join(sorted(x for x in b if x not in inv))))
    # a one-word family beside a larger one that holds the word and has its helpers says nothing
    out = {(a, b) for a, b in out if ' ' in a or b or not any(a in x.split() and x != a for x, _ in out) or a in {'та', 'ради'}}
    assert set(inv) == {w for a, _ in out for w in a.split()}, (k, set(inv) ^ {w for a, _ in out for w in a.split()})
    return sorted(out)
