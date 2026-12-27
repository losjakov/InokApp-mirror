#!/usr/bin/env python3
"""store_assemble.py [--play <dir>] [--appstore <dir> ...] [--check] - cloud_50 T9 (A-251, SPEC §3): THE upload sets of 1.0.23 from a run's shots.
cloud_51 T12 (A-268, SPEC §3): the sets of 1.0.24; `copy:` = the file of the SAME set in git now (1.0.23's set).

The line-up = scripts/store_frames.txt `set|<set>|<NN-name>|shot:<file> | copy:<file>` (one source, A-15):
  shot  = the file a run made: Play `<play>/<lang>/<set>/<file>.png` (scripts/emu_store.sh's artifact `store/`), App Store
          `<appstore>/<lang>/<set>/<file>.png` (scripts/ios_sim_tour.sh's `appstore/`, one dir per device job);
  copy  = the 1.0.21 file of the SAME set, byte for byte (never re-shot).
The sets: Play phone / tablet7 / tablet10 -> store/screenshots/<lang>/<set>/; App Store iphone / iphone63 / ipad -> store/ios/screenshots/<lang>/<set>/.
A file of the set in git that the line-up does not name - and no new shot of the SAME screen (`NN-<screen>`) replaces - leaves the upload set for `<root>/retired/<lang>/<set>/` (it stays in git). A set whose shots are
not all given is left as it is (its line says SKIPPED). `history|<file>|<set>|<file | extra:<screen>>` = the /app/versions/ frames (uk), half
size, into store/history/frames/ + manifest.json (alt from store/history/frames/alt_1024.json). `site|<set>|<file>|shot:<file>` = a
frame for the site's /app/ only, into store/site_extra/<lang>/<set>/. --check: the line-up only (no files).
A set with a fault line of its shoot (store_png.py --nav-fails) is REFUSED. `--keep <lang>/<set>/<NN-name>:<reason>` (CD S402) = ONE named
frame whose fault lines are excused because its COMMITTED file stays (not the shot); refused when the reason is empty, the committed file is
missing or no fault line names that exact file - every other line of the set still refuses it.
"""
import json
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LANGS = ('uk', 'ru', 'en')
PLAY = ('phone', 'tablet7', 'tablet10')
APPSTORE = ('iphone', 'iphone63', 'ipad')
VERSION = '1.0.24'


def lineup():
    sets, history, site = {}, [], []
    with open(os.path.join(ROOT, 'scripts', 'store_frames.txt'), encoding='utf-8') as f:
        for line in f:
            p = line.rstrip('\n').split('|')
            if p[0] == 'set':
                kind, src = p[3].split(':', 1)
                sets.setdefault(p[1], []).append((p[2], kind, src))
            elif p[0] == 'history':
                history.append((p[1], p[2], p[3]))
            elif p[0] == 'site':
                site.append((p[1], p[2], p[3].split(':', 1)[1]))
    return sets, history, site


def target(s, lang=''):
    base = os.path.join(ROOT, 'store', 'screenshots') if s in PLAY else os.path.join(ROOT, 'store', 'ios', 'screenshots')
    return os.path.join(base, lang, s) if lang else base


def check(sets):
    """every copy names a file of its 1.0.21 set in every language; numbers 01..N without a gap"""
    bad = []
    for s, rows in sets.items():
        names = [r[0] for r in rows]
        if [n[:2] for n in names] != ['%02d' % (i + 1) for i in range(len(names))]:
            bad.append('%s: numbers %s' % (s, [n[:2] for n in names]))
        for lang in LANGS:
            d = target(s, lang)
            for name, kind, src in rows:
                if kind == 'copy' and not os.path.exists(os.path.join(d, src + '.png')) and not os.path.exists(os.path.join(d, name + '.png')):
                    bad.append('%s/%s: no %s.png to copy' % (lang, s, src))
    return bad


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
    for s, rows in sets.items():
        src_root = shots.get(s)
        bad = refused(src_root, s, keep) if src_root else []
        if bad:
            out.append('%s: REFUSED - %d fault line(s) of the shoot, first: %s' % (s, len(bad), bad[0][:160]))
            continue
        for lang in LANGS:
            d = target(s, lang)
            need = [os.path.join(src_root, lang, s, src + '.png') for _, kind, src in rows if kind == 'shot'] if src_root else []
            if not src_root or not all(os.path.exists(p) for p in need):
                out.append('%s/%s: SKIPPED (shots %s)' % (lang, s, 'not given' if not src_root else 'missing: ' + ', '.join(os.path.basename(p) for p in need if not os.path.exists(p))))
                continue
            old = {f[:-4]: open(os.path.join(d, f), 'rb').read() for f in os.listdir(d) if f.endswith('.png')} if os.path.isdir(d) else {}
            new = {}
            for name, kind, src in rows:
                if (lang, s, name) in keep:  # CD S402: the named frame keeps its committed file (its shot has a fault line)
                    new[name] = old[name]
                    out.append('%s/%s/%s: KEPT the committed frame - %s' % (lang, s, name, keep[(lang, s, name)]))
                elif kind == 'shot':
                    new[name] = open(os.path.join(src_root, lang, s, src + '.png'), 'rb').read()
                else:
                    new[name] = old[src] if src in old else old[name]  # a second run: the copy is already in place under its new name
            used = {src for _, kind, src in rows if kind == 'copy'} | set(new)
            screens = {n.split('-', 1)[1] for n in new}  # cloud_51: an old shot of a screen shot again under a new number is replaced, not retired
            gone = [k for k in old if k not in used and k.split('-', 1)[1] not in screens]
            if gone:
                r = os.path.join(target(s), 'retired', lang, s)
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
            out.append('%s/%s: %d frames (%s shot, %s copied), retired %s' % (lang, s, len(new), sum(1 for r in rows if r[1] == 'shot'),
                                                                      sum(1 for r in rows if r[1] == 'copy'), gone or 'none'))
    return out


def history(rows, shots):
    # CD S406 Q9: PIL only when a history frame is really made - the release build (build.yml, no Pillow, no network) runs the assembly
    # tests with no frames given; a top import there threw before the first line (tag v1.0.24, build 50225564096)
    d = os.path.join(ROOT, 'store', 'history', 'frames')
    man_path = os.path.join(d, 'manifest.json')
    man = json.load(open(man_path, encoding='utf-8'))
    alt = json.load(open(os.path.join(d, 'alt_1024.json'), encoding='utf-8'))
    out = []
    for name, s, src in rows:
        root = shots.get(s)
        p = os.path.join(root, 'history', s, src.split(':', 1)[1] + '.png') if root and src.startswith('extra:') else os.path.join(root or '', 'uk', s, src + '.png')
        if not root or not os.path.exists(p):
            out.append('history %s: SKIPPED (no %s)' % (name, p))
            continue
        from PIL import Image
        im = Image.open(p).convert('RGB')
        w, h = im.size
        im.resize((w // 2, h // 2), Image.LANCZOS).save(os.path.join(d, name + '.png'), optimize=True)
        key = name.split('-', 3)[3]
        entry = {'version': VERSION, 'key': key, 'file': name + '.png',
                 'source': 'cloud_51 T12 (A-268): %s of the %s run (%dx%d, uk), whole frame, %d -> %d px by scripts/store_assemble.py' % (
                     src, 'emulator' if s in PLAY else 'iOS simulator', w, h, w, w // 2),
                 'crop': [0, 0, w, h], 'size': [w // 2, h // 2], 'alt': alt.get(key.rsplit('-', 1)[0])}
        man = [e for e in man if e.get('file') != entry['file']] + [entry]
        out.append('history %s: %dx%d -> %dx%d' % (name, w, h, w // 2, h // 2))
    with open(man_path, 'w', encoding='utf-8') as f:
        json.dump(man, f, ensure_ascii=False, indent=1)
        f.write('\n')
    return out


def site_frames(rows, shots):
    """cloud_51 T12: the site's /app/ frames outside the upload sets (store/site_extra/<lang>/<set>/<file>.png), byte for byte from the shot"""
    out = []
    for s, name, src in rows:
        root = shots.get(s)
        for lang in LANGS:
            p = os.path.join(root or '', lang, s, src + '.png')
            if not root or not os.path.exists(p):
                out.append('site %s/%s/%s: SKIPPED (no %s)' % (lang, s, name, p))
                continue
            d = os.path.join(ROOT, 'store', 'site_extra', lang, s)
            os.makedirs(d, exist_ok=True)
            shutil.copyfile(p, os.path.join(d, name + '.png'))
            out.append('site %s/%s/%s: from %s' % (lang, s, name, src))
    return out


def main(a):
    sets, hist, site = lineup()
    bad = check(sets)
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
        elif a[i] == '--appstore':
            for s in APPSTORE:
                if os.path.isdir(os.path.join(a[i + 1], 'uk', s)):
                    shots[s] = a[i + 1]
        i += 2 if a[i] in ('--play', '--appstore', '--keep') else 1
    lines = assemble(sets, shots, keep)
    ok = {s: d for s, d in shots.items() if not any(ln.startswith(s + ': REFUSED') for ln in lines)}  # a refused set gives no history frame
    for line in lines + history(hist, ok) + site_frames(site, ok):
        print(line)
    return 1 if bad or any(': REFUSED' in ln for ln in lines) else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
