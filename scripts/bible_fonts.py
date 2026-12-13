#!/usr/bin/env python3
"""bible_fonts.py - cloud_49 T10 (A-226 (1), A-228): the reader's two faces, cut to the characters of the bundled packs.

  python3 scripts/bible_fonts.py subset <packs dir>   -> src/assets/fonts/{gentium-grc,monomakh-cs}.ttf from fonts/*.ttf (fontTools)
  python3 scripts/bible_fonts.py check  <packs dir>   -> the shipped subsets cover every character of the packs (stdlib only)
  python3 scripts/bible_fonts.py --self-test
<packs dir> holds the gzip packs: `public/bundled/bible` (<key>.json.gz.bin, the build) or `fixtures` (bible_<key>.json.gz, the tests).
A character of a pack missing from the face (subset) or from the shipped subset (check) = exit 1 naming it: the build is RED.
Gentium Plus = `grc` only; Monomakh = `cs` (church script) only - csg and the interface keep the app's face (A-228 (2)).
"""
import gzip, json, os, struct, sys

FACES = {'grc': ('fonts/GentiumPlus-Regular.ttf', 'src/assets/fonts/gentium-grc.ttf'),
         'cs': ('fonts/Monomakh-Regular.ttf', 'src/assets/fonts/monomakh-cs.ttf')}
# shown by the reader around a verse but not from the pack: the verse number digits, the space, the punctuation the layout adds
EXTRA = ' 0123456789.,:;·-–—()[]«»"\'!?'


def pack_path(d, key):
    for n in (f'{key}.json.gz.bin', f'bible_{key}.json.gz'):
        if os.path.exists(os.path.join(d, n)):
            return os.path.join(d, n)
    raise SystemExit(f'bible_fonts: no pack of {key} in {d}')


def chars_of(pack):
    """every character a chapter of the pack can print: text, text_plain, headings"""
    out = set()
    def walk(o):
        if isinstance(o, str):
            out.update(o)
        elif isinstance(o, list):
            for x in o: walk(x)
        elif isinstance(o, dict):
            for k, v in o.items():
                if k in ('text', 'text_plain', 'headings'): walk(v)
                elif k in ('books', 'verses', 'parts') or isinstance(v, (dict, list)): walk(v)
    for chs in pack['books'].values():
        walk(chs)
    out.update(EXTRA)
    return {c for c in out if c not in '\n\r\t'}


def load(d, key):
    with open(pack_path(d, key), 'rb') as f:
        return json.loads(gzip.decompress(f.read()))


def cmap_codes(path):
    """the code points of a TrueType font's Unicode cmap (formats 4 and 12) - stdlib, no fontTools"""
    b = open(path, 'rb').read()
    n = struct.unpack('>H', b[4:6])[0]
    tables = {b[12 + 16 * i:16 + 16 * i].decode('latin1'): struct.unpack('>I', b[20 + 16 * i:24 + 16 * i])[0] for i in range(n)}
    base = tables['cmap']
    count = struct.unpack('>H', b[base + 2:base + 4])[0]
    codes = set()
    for i in range(count):
        pid, eid, off = struct.unpack('>HHI', b[base + 4 + 8 * i:base + 12 + 8 * i])
        if (pid, eid) not in ((3, 1), (3, 10), (0, 3), (0, 4)):
            continue
        t = base + off
        fmt = struct.unpack('>H', b[t:t + 2])[0]
        if fmt == 4:
            segx2 = struct.unpack('>H', b[t + 6:t + 8])[0]; s = segx2 // 2
            ends = struct.unpack(f'>{s}H', b[t + 14:t + 14 + segx2])
            starts = struct.unpack(f'>{s}H', b[t + 16 + segx2:t + 16 + 2 * segx2])
            deltas = struct.unpack(f'>{s}h', b[t + 16 + 2 * segx2:t + 16 + 3 * segx2])
            ro_at = t + 16 + 3 * segx2
            ros = struct.unpack(f'>{s}H', b[ro_at:ro_at + segx2])
            for k in range(s):
                for c in range(starts[k], ends[k] + 1):
                    if c == 0xFFFF: continue
                    if ros[k] == 0:
                        g = (c + deltas[k]) & 0xFFFF
                    else:
                        gi = ro_at + 2 * k + ros[k] + 2 * (c - starts[k])
                        g = struct.unpack('>H', b[gi:gi + 2])[0]
                        g = (g + deltas[k]) & 0xFFFF if g else 0
                    if g: codes.add(c)
        elif fmt == 12:
            ng = struct.unpack('>I', b[t + 12:t + 16])[0]
            for k in range(ng):
                a, z, g = struct.unpack('>III', b[t + 16 + 12 * k:t + 28 + 12 * k])
                codes.update(range(a, z + 1))
    return codes


def missing(path, chars):
    have = cmap_codes(path)
    return sorted(c for c in chars if ord(c) not in have)


def subset(d):
    from fontTools import subset as fs  # the build's tool (pip install fonttools)
    for key, (src, dst) in FACES.items():
        chars = chars_of(load(d, key))
        miss = missing(src, chars)
        if miss:
            raise SystemExit(f'bible_fonts: {src} has no glyph for {", ".join(f"U+{ord(c):04X}" for c in miss)} ({key}) - the build is red')
        opt = fs.Options(); opt.layout_features = ['*']; opt.name_IDs = ['*']; opt.notdef_outline = True; opt.hinting = False
        font = fs.load_font(src, opt)
        sub = fs.Subsetter(opt); sub.populate(unicodes=[ord(c) for c in chars]); sub.subset(font)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        fs.save_font(font, dst, opt)
        print(f'bible_fonts: {dst} {os.path.getsize(dst)} b, {len(chars)} characters of {key}')
    check(d)


def check(d):
    bad = []
    for key, (_, dst) in FACES.items():
        miss = missing(dst, chars_of(load(d, key)))
        if miss: bad.append(f'{dst} misses {", ".join(f"U+{ord(c):04X}" for c in miss)} ({key})')
    if bad:
        raise SystemExit('bible_fonts check: ' + '; '.join(bad) + ' - run `python3 scripts/bible_fonts.py subset <packs>` (the build is red)')
    print(f'bible_fonts check: PASS ({", ".join(FACES)}) against {d}')


def self_test():
    import tempfile
    sub = FACES['grc'][1]
    have = cmap_codes(sub)
    assert ord('α') in have and ord('ῶ') in have, 'the Greek subset holds α and ῶ'
    assert ord('ж') not in have, 'a Cyrillic letter is not in the Greek subset'
    with tempfile.TemporaryDirectory() as t:
        pack = {'text': 'grc', 'books': {'Mt': {'5': {'verses': [{'v': 3, 'parts': [{'text': 'Μακάριοι ж', 'text_plain': '', 'headings': []}]}]}}}}
        with gzip.open(os.path.join(t, 'bible_grc.json.gz'), 'wt', encoding='utf-8') as f: json.dump(pack, f)
        with gzip.open(os.path.join(t, 'bible_cs.json.gz'), 'wt', encoding='utf-8') as f: json.dump({'text': 'cs', 'books': {}}, f)
        try:
            check(t); raise AssertionError('a planted Cyrillic letter in the Greek pack must fail the check')
        except SystemExit as e:
            assert 'U+0436' in str(e), e
    print('bible_fonts self-test: PASS')


if __name__ == '__main__':
    a = sys.argv[1:]
    if a == ['--self-test']: self_test()
    elif len(a) == 2 and a[0] in ('subset', 'check'): (subset if a[0] == 'subset' else check)(a[1])
    else: raise SystemExit(__doc__)
