#!/usr/bin/env python3
"""store_assemble.py [--play <dir>] [--extra <dir>] [--appstore <dir> ...] [--check] - THE sets of store pictures from a run's shots.
cloud_52 T13a (A-291, FRAMES §3, §5): the line-up = scripts/store_frames.txt (`<sets>|<NN-name>|...`, one source, A-15); every frame of every
set is a shot of the runs, none is copied from the set before.
The runs: Play `<play>/<lang>/<set>/<file>.png` (the job `store`), `<extra>/<lang>/phone_extra/` (the job `extra`), App Store
`<appstore>/<lang>/<set>/` (scripts/ios_sim_tour.sh's `appstore/`, one dir per device job, its `join` frames put in by the same job).
The targets: Play -> store/screenshots/<lang>/<set>/; App Store -> store/ios/screenshots/<lang>/<set>/; the frames for the site only ->
store/site_extra/<lang>/{phone,iphone}/ (never uploaded).
A file of the set in git that the line-up does not name - and no new shot of the SAME screen (`NN-<screen>`) replaces - leaves the set for
`<root>/retired/<lang>/<set>/` (it stays in git). A set whose shots are not all given is left as it is (its line says SKIPPED).
`history|<file>|<set>|<NN-name>` = the /app/versions/ frames (uk), half size, into store/history/frames/ + manifest.json (alt from
store/history/frames/alt_1025.json). --check: the line-up only (no files).
`--history <version> <dir>` = the pictures of ONE version alone, from the walks (cloud_54: no store shoot): <dir>/<key>-<android|iphone>.png.
A set with a fault line of its shoot (store_png.py --nav-fails) is REFUSED. `--keep <lang>/<set>/<NN-name>:<reason>` (CD S402) = ONE named
frame whose fault lines are excused because its COMMITTED file stays (not the shot); refused when the reason is empty, the committed file is
missing or no fault line names that exact file - every other line of the set still refuses it.
"""
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LANGS = ('uk', 'ru', 'en')
PLAY = ('phone', 'tablet7', 'tablet10')
APPSTORE = ('iphone', 'iphone63', 'ipad')
EXTRA = {'phone_extra': 'phone', 'iphone_extra': 'iphone'}
VERSION = '1.0.25'


def lineup():
    sets, history = {s: [] for s in PLAY + APPSTORE + tuple(EXTRA)}, []
    with open(os.path.join(ROOT, 'scripts', 'store_frames.txt'), encoding='utf-8') as f:
        for line in f:
            p = line.rstrip('\n').split('|')
            if line.startswith('#'):
                continue
            if p[0] == 'history':
                history.append((p[1], p[2], p[3]))
            else:
                for s in p[0].split(','):
                    sets[s].append(p[1])
    return sets, history


def target(s, lang=''):
    base = os.path.join(ROOT, 'store', *(('site_extra',) if s in EXTRA else ('screenshots',) if s in PLAY else ('ios', 'screenshots')))
    return os.path.join(base, lang, EXTRA.get(s, s)) if lang else base


def check(sets, history):
    """numbers without a gap (01..N; the site's own go on after the set's), every history frame a frame of its set"""
    bad = []
    for s, names in sets.items():
        first = int(names[0][:2]) if names else 0
        if [n[:2] for n in names] != ['%02d' % (first + i) for i in range(len(names))] or (s not in EXTRA and first != 1):
            bad.append('%s: numbers %s' % (s, [n[:2] for n in names]))
    return bad + ['history %s: no %s in %s' % (h, name, s) for h, s, name in history if name not in sets.get(s, [])]


def refused(src_root, s, keep=None):
    """CD S402: the shoot's fault lines for set `s` (scripts/store_png.py --nav-fails, ONE rule) - a set with any is never assembled;
    the lines naming exactly a kept frame's file (`keep`: {(lang, set, name): reason}) are excused, and each keep must excuse one"""
    r = subprocess.run([sys.executable, '-I', os.path.join(ROOT, 'scripts', 'store_png.py'), '--nav-fails', src_root, s], capture_output=True, text=True, check=True)
    lines = [ln for ln in r.stdout.splitlines() if ln]
    for (lang, ks, name), reason in (keep or {}).items():
        if ks != s:
            continue
        mine = [ln for ln in lines if re.search(r'/%s/%s/%s\.png:' % (lang, ks, re.escape(name)), ln)]
        if not reason.strip():
            lines.insert(0, 'KEEP REFUSED %s/%s/%s: no reason' % (lang, ks, name))
        elif not os.path.exists(os.path.join(target(ks, lang), name + '.png')):
            lines.insert(0, 'KEEP REFUSED %s/%s/%s: no committed frame to keep' % (lang, ks, name))
        elif not mine:
            lines.insert(0, 'KEEP REFUSED %s/%s/%s: no fault line names this frame' % (lang, ks, name))
        else:
            lines = [ln for ln in lines if ln not in mine]
    return lines


def assemble(sets, shots, keep=None):
    keep = keep or {}
    out = []
    for s, names in sets.items():
        src_root = shots.get(s)
        bad = refused(src_root, s, keep) if src_root else []
        if bad:
            out.append('%s: REFUSED - %d fault line(s) of the shoot, first: %s' % (s, len(bad), bad[0][:160]))
            continue
        for lang in LANGS:
            d = target(s, lang)
            shot = {n: os.path.join(src_root or '', lang, s, n + '.png') for n in names}
            miss = [n for n in names if not src_root or not os.path.exists(shot[n])]
            if miss:
                out.append('%s/%s: SKIPPED (shots %s)' % (lang, s, 'not given' if not src_root else 'missing: ' + ', '.join(miss)))
                continue
            old = {f[:-4]: open(os.path.join(d, f), 'rb').read() for f in os.listdir(d) if f.endswith('.png')} if os.path.isdir(d) else {}
            new = {}
            for name in names:
                if (lang, s, name) in keep:  # CD S402: the named frame keeps its committed file (its shot has a fault line)
                    new[name] = old[name]
                    out.append('%s/%s/%s: KEPT the committed frame - %s' % (lang, s, name, keep[(lang, s, name)]))
                else:
                    new[name] = open(shot[name], 'rb').read()
            screens = {n.split('-', 1)[1] for n in new}  # cloud_51: an old shot of a screen shot again under a new number is replaced, not retired
            gone = [k for k in old if k not in new and k.split('-', 1)[1] not in screens]
            if gone:
                r = os.path.join(target(s), 'retired', lang, EXTRA.get(s, s))
                os.makedirs(r, exist_ok=True)
                for k in gone:
                    with open(os.path.join(r, k + '.png'), 'wb') as f:
                        f.write(old[k])
            for k in old:
                os.remove(os.path.join(d, k + '.png'))
            os.makedirs(d, exist_ok=True)
            for k, b in new.items():
                with open(os.path.join(d, k + '.png'), 'wb') as f:
                    f.write(b)
            out.append('%s/%s: %d frames, retired %s' % (lang, s, len(new), ', '.join(gone) or 'none'))
    return out


def history(rows, shots):
    # CD S406 Q9: PIL only when a history frame is really made - the release build (build.yml, no Pillow, no network) runs the assembly
    # tests with no frames given; a top import there threw before the first line (tag v1.0.24, build 50225564096)
    d = os.path.join(ROOT, 'store', 'history', 'frames')
    man_path = os.path.join(d, 'manifest.json')
    man = json.load(open(man_path, encoding='utf-8'))
    alt = json.load(open(os.path.join(d, 'alt_1025.json'), encoding='utf-8'))
    out = []
    for name, s, src in rows:
        root = shots.get(s)
        p = os.path.join(root or '', 'uk', s, src + '.png')
        if not root or not os.path.exists(p):
            out.append('history %s: SKIPPED (no %s)' % (name, p))
            continue
        from PIL import Image
        im = Image.open(p).convert('RGB')
        w, h = im.size
        im.resize((w // 2, h // 2), Image.LANCZOS).save(os.path.join(d, name + '.png'), optimize=True)
        key = name.split('-', 3)[3]
        entry = {'version': VERSION, 'key': key, 'file': name + '.png',
                 'source': 'cloud_52 T13b (A-291): %s of the %s run (%dx%d, uk), whole frame, %d -> %d px by scripts/store_assemble.py' % (
                     src, 'emulator' if s in PLAY or s == 'phone_extra' else 'iOS simulator', w, h, w, w // 2),
                 'crop': [0, 0, w, h], 'size': [w // 2, h // 2], 'alt': alt.get(key.rsplit('-', 1)[0])}
        man = [e for e in man if e.get('file') != entry['file']] + [entry]
        out.append('history %s: %dx%d -> %dx%d' % (name, w, h, w // 2, h // 2))
    with open(man_path, 'w', encoding='utf-8') as f:
        json.dump(man, f, ensure_ascii=False, indent=1)
        f.write('\n')
    return out


def history_dir(version, src):
    """cloud_54 (SPEC §7.3): the pictures of ONE version, shot by the walks: <src>/<key>-<android|iphone>.png -> store/history/frames/ (half size) +
    manifest.json, the words of alt_<version digits>.json. All of them or nothing: a key without its two pictures or its words = refused."""
    d = os.path.join(ROOT, 'store', 'history', 'frames')
    dash = version.replace('.', '-')
    alt = {k: v for k, v in json.load(open(os.path.join(d, 'alt_%s.json' % version.replace('.', '')), encoding='utf-8')).items() if k != 'about'}
    want = ['%s-%s' % (k, s) for k in alt for s in ('android', 'iphone')]
    got = sorted(f[:-4] for f in os.listdir(src) if f.endswith('.png'))
    if sorted(want) != got or not all(sorted(v) == ['en', 'ru', 'uk'] and all(v.values()) for v in alt.values()):
        raise SystemExit('history %s: REFUSED - wanted %s, given %s' % (version, sorted(want), got))
    from PIL import Image  # after the refusals: the unit tests of the release build have no Pillow (CD S406 Q9)
    man_path = os.path.join(d, 'manifest.json')
    man = json.load(open(man_path, encoding='utf-8'))
    out = []
    for key in want:
        im = Image.open(os.path.join(src, key + '.png')).convert('RGB')
        w, h = im.size
        name = '%s-%s.png' % (dash, key)
        im.resize((w // 2, h // 2), Image.LANCZOS).save(os.path.join(d, name), optimize=True)
        entry = {'version': version, 'key': key, 'file': name,
                 'source': 'the walk of %s on the %s (%dx%d, uk), whole frame, %d -> %d px by scripts/store_assemble.py --history' % (
                     version, 'emulator' if key.endswith('android') else 'iOS simulator', w, h, w, w // 2),
                 'crop': [0, 0, w, h], 'size': [w // 2, h // 2], 'alt': alt[key.rsplit('-', 1)[0]]}
        man = [e for e in man if e.get('file') != name] + [entry]
        out.append('history %s: %dx%d -> %dx%d' % (name, w, h, w // 2, h // 2))
    with open(man_path, 'w', encoding='utf-8') as f:
        json.dump(man, f, ensure_ascii=False, indent=1)
        f.write('\n')
    return out


def main(a):
    if a[:1] == ['--history'] and len(a) == 3:
        print('\n'.join(history_dir(a[1], a[2])))
        return 0
    sets, hist = lineup()
    bad = check(sets, hist)
    for b in bad:
        print('LINE-UP FAIL ' + b)
    if '--check' in a:
        print('store line-up: %s (%s)' % ('PASS' if not bad else 'FAIL', ', '.join('%s %d' % (s, len(r)) for s, r in sets.items())))
        return 1 if bad else 0
    shots, keep = {}, {}
    i = 0
    while i < len(a):
        if a[i] == '--play':
            for s in PLAY:
                shots[s] = a[i + 1]
        elif a[i] == '--keep':
            path, _, reason = a[i + 1].partition(':')
            lang, s, name = path.split('/')
            keep[(lang, s, name)] = reason
        elif a[i] == '--extra':
            shots['phone_extra'] = a[i + 1]
        elif a[i] == '--appstore':
            for s in APPSTORE + ('iphone_extra',):
                if os.path.isdir(os.path.join(a[i + 1], 'uk', s)):
                    shots[s] = a[i + 1]
        i += 2 if a[i] in ('--play', '--extra', '--appstore', '--keep') else 1
    lines = assemble(sets, shots, keep)
    ok = {s: d for s, d in shots.items() if not any(ln.startswith(s + ': REFUSED') for ln in lines)}  # a refused set gives no history frame
    for line in lines + history(hist, ok):
        print(line)
    return 1 if bad or any(': REFUSED' in ln for ln in lines) else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
