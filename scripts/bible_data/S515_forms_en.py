# S515 A-286: English (KJV) families by rule + the irregular words by hand; no foreign dictionary. A base is taken when the text holds it, or when two of its forms do
import collections, json, pathlib, re
C = pathlib.Path(__file__).parent
IRR = '''be am art is are was wast wert were been being beest;have hast hath had hadst having;do doest doeth dost doth did didst done doing;go goest goeth went wentest gone going;come comest cometh came camest coming;say sayest saith said saidst saying sayings;see seest seeth saw sawest seen seeing;
know knowest knoweth knew knewest known knowing;give givest giveth gave gavest given giving;take takest taketh took tookest taken taking;make makest maketh made madest making;speak speakest speaketh spake spakest spoken speaking;tell telleth told telling;bring bringest bringeth brought bringing;send sendeth sent sentest sending;
hear hearest heareth heard hearing;find findeth found finding;eat eatest eateth ate eaten eating;drink drinketh drank drunk drinking;sit sittest sitteth sat sitting;stand standest standeth stood standing;rise riseth rose risen rising;arise ariseth arose arisen arising;fall falleth fell fallen falling;keep keepest keepeth kept keeping;
leave leaveth left leaving;teach teachest teacheth taught teaching;think thinkest thinketh thought thinking;seek seekest seeketh sought seeking;buy buyeth bought;sell selleth sold selling;write writest writeth wrote written writing;bear bearest beareth bare born borne bearing;begin beginneth began begun beginning;bind bindeth bound binding;
break breakest breaketh brake broken breaking;build buildest buildeth built building;cast castest casteth casting;choose chose chosen choosing;die diest dieth died dying;draw draweth drew drawn drawing;feed feedest feedeth fed feeding;fight fighteth fought fighting;flee fleeth fled;forget forgetteth forgat forgotten forgetting;
forgive forgiveth forgave forgavest forgiven forgiving;forsake forsaketh forsook forsaken forsaking;hide hideth hid hidden;hold holdest holdeth held holding;lead leadeth led leading;lie liest lieth lay lien lying;lay layest layeth laid laying;lose loseth lost;meet meeteth met meeting;pay payeth paid;read readest readeth reading;run runneth ran running;
sleep sleepest sleepeth slept sleeping;smite smitest smiteth smote smitten;sow sowest soweth sowed sown;strive striveth strove striving;swear sweareth sware sworn;weep weepest weepeth wept weeping;win won;man men;woman women;child children;brother brethren;foot feet;tooth teeth;wife wives;life lives;loaf loaves;thief thieves;wolf wolves;sheep;ox oxen;
i me;he him;she her;they them;we us;who whom;thou thee;good better best;bad worse worst;grow groweth grew grown;fly flying;catch catcheth caught;spend spendest spent;put putteth putting;set setteth setting;shut shutteth;cut cutting;let letteth;cry crieth cried crying criest;try trieth tried trying;deny denieth denied denying deniest;slay slew slain;
bid biddeth bade bidden;abide abideth abode abiding;become becometh became;beget begat begotten;behold beholdest beheld beholding;blow bloweth blew blowing;burn burneth burned burning;can could canst couldest;will wilt would wouldest;shall shalt should shouldest;may mayest might mightest;dream dreams;dwell dwellest dwelleth dwelt dwelling;
feel felt;gird girded girt;hang hangeth hanged hanging;kneel kneeled kneeling;lend;loose loosed loosing;mean meaneth meant;ride;ring;rend rent;shake shaken shaking;shine shineth shined shining shone;shew shewest sheweth shewed shewing;sing singing sung;sink;spit spitted;steal stole;stick stuck;strike struck;tear teareth torn;throw thrown threw;
tread treadeth trodden;understand understandest understandeth understood understanding;wear wearing;weave woven;lade laded lading laden;strip stripped;mar marred;withstand withstood;overcome overcometh overcame;overtake overtaken;partake partaker partakers;receive receivest receiveth received receiving;believe believest believeth believed believing;work worketh worked working wrought works'''
NOT = set('''this his thus jesus moses james us as is was yes has gas pilates judas thomas barnabas silas always alas perhaps besides towards unless less doubtless bless cross pass glass press grass brass mass dress peradventure
thing nothing anything something king morning evening during wing ring string spring according notwithstanding offspring
need indeed seed speed bed red hundred naked wicked sacred kindred blood abed embed creed deed shed fled bled agreed
priest west rest east lest best nest test guest harvest forest tempest beast breast feast least request manifest honest modest protest arrest jest earnest highest midst amethyst conquest behest digest
teeth seth beth nazareth elisabeth japheth japhet hoseth bethseth sabbath death goeth
species fared whited mars ravening stripes fastest series news riches means alms bowels odds ashes sometimes lycaonias greece princess sardis artemas aeneas elias esaias zacharias jeremias caiaphas annas andreas demas lucas marcus titus festus felix cyprus ephesus damascus tarsus colosse nicolas joses jesses herodias messias olives barabbas barsabas bartimaeus lazarus zacchaeus lebbaeus alphaeus thaddaeus nicodemus cyrenius tiberius augustus claudius publius crispus justus rufus linus onesimus archippus epaphras epaphroditus tychicus trophimus aristarchus stephanas apollos cephas phares esaias ozias achaz ezekias manasses josias jechonias phanuel egyptians
does perish wages species his hers ours yours theirs its whereas areopagus dionysius sergius paulus elymas eutychus sosthenes hermes hermas patrobas nereus philologus narcissus erastus quartus tertius lucius fortunatus achaicus phygellus hermogenes onesiphorus philetus eubulus demetrius antipas balaam ares
being having'''.split())
def bases(w):
    out = []
    for suf in ("'s", 'eth', 'edst', 'est', 'ed', 'ing', 'es', 's', 'er', 'ers'):
        if not w.endswith(suf) or w.endswith('ss') or (suf == 's' and w.endswith(('us', 'is'))): continue
        s = w[:-len(suf)]
        if len(s) < 2 or not re.search('[aeiouy]', s): continue
        if s.endswith('i') and suf in ('eth', 'edst', 'est', 'ed', 'es', 'er', 'ers'): out.append(s[:-1] + 'y')
        out.append(s)
        if suf not in ("'s", 's'): out.append(s + 'e')
        if len(s) > 3 and s[-1] == s[-2] and s[-1] not in 'sl' or len(s) > 3 and s[-2:] == 'll': out.append(s[:-1])
    return [b for b in dict.fromkeys(out) if len(b) >= 3]
def make():
    inv = json.loads((C / 'S515_vocab/en.json').read_text('utf-8')); freq = {w: len(l) for w, l in inv.items()}; fam = collections.defaultdict(set); done = {}
    for g in IRR.replace('\n', '').split(';'):
        ws = g.split()
        for w in ws: fam[ws[0]].add(w); done.setdefault(w, set()).add(ws[0])
    sup = collections.Counter(b for w in inv if w not in NOT and w not in done for b in bases(w))
    for w in inv:
        if w in done: continue
        if w in NOT: c = []
        elif w.endswith('ers'): c = [w[:-1]] if w[:-1] in inv else []
        elif w.endswith('er'): c = []
        elif w.endswith('est'): c = [b for b in bases(w) if b in inv or sup[b] > 1]
        else: c = bases(w)
        hit = next((b for b in c if b in inv and (b not in NOT or w in (b + 's', b + 'es', b + "'s")) or b in fam), None) or next(iter(sorted((b for b in c if sup[b] > 1), key=lambda b: (-sup[b], not b.endswith('e')))), None)
        for q in (done[hit] if hit in done else [hit or w]): fam[q].add(w)
    for b in list(fam):   # a base that is itself a form of an irregular word
        if b in inv and b not in fam[b]: fam[b].add(b)
    return inv, freq, {b: {w for w in ws if w in inv} for b, ws in fam.items() if any(w in inv for w in ws)}
if __name__ == '__main__':
    inv, freq, fam = make(); of = collections.Counter(w for ws in fam.values() for w in ws); o = [f'en words {len(inv)} families {len(fam)} of 2+ {sum(len(x) > 1 for x in fam.values())} missing {sum(w not in of for w in inv)} in 2+ {[w for w in of if of[w] > 1]}']
    # only what is worth an eye: a base absent from the text, and -est / -s / -ed / -ing words whose base is short
    a = []; b = []
    for q, ws in sorted(fam.items()):
        if len(ws) < 2 or q in IRR: continue
        (a if q not in inv else b).append(q + ':' + ' '.join(sorted(ws - {q})))
    o.append('ABSENT BASE: ' + '; '.join(a)); o.append('SHORT OR -est: ' + '; '.join(x for x in b if len(x.split(':')[0]) <= 4 or re.search(r'est\b', x)))
    o.append('ENDINGS LEFT ALONE: ' + ' '.join(sorted(w for q, ws in fam.items() if len(ws) == 1 for w in ws if re.search('(eth|est|ed|ing|s)$', w) and w not in NOT)))
    (C / 'S515_forms_en.txt').write_text('\n'.join(o), 'utf-8'); print(o[0][:300])
