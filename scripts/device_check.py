#!/usr/bin/env python3
"""device_check.py - the device scripts' lint (cloud_48, owner 06.12.2026: «learn from every error, never repeat it»).

A device run (emulator / iOS simulator) costs 20-90 minutes; the errors below were each paid with a whole run. Each rule = one paid error,
checked here in seconds, BEFORE the push / dispatch (scripts/preflight.sh runs it):
  D1 (E20)  a value read from the page through `emu_nav.mjs eval` and captured in $(...) must cut the «eval: » prefix the tool prints
            (`${o#eval: }` or `sed 's/^eval: //'`), or say on the line why the raw line is enough: `# eval-raw: <why>`; a raw
            «eval: 1» compared with «1» failed a switch that was on.
  D2 (E8)   a test id that DISAPPEARED from src/ since the last release tag but is still used by scripts/, screens/ or the workflows
            (a moved / renamed control: 15 red screens and the emulator's tap on nothing).
  D3 (E17/E19) a `nav go` ADDED since the last release tag after a `nav click` in the same flow (no fresh start between): the tools'
            pushState + popstate draws nothing after an in-app navigation. Reach the page by taps, start the app afresh, or write on the
            line WHY the click before it does not navigate: `# go-after-tap: <reason>`.
Usage: python3 -I scripts/device_check.py [--self-test]
"""
import glob
import re
import subprocess
import sys

DEVICE = ['scripts/emulator_smoke.sh', 'scripts/emu_store.sh', 'scripts/store_lib.sh', 'scripts/ios_sim_tour.sh', 'scripts/emu_links.sh',
          'scripts/emu_select.sh', 'scripts/emu_notify.sh', 'scripts/emu_integrity.sh', 'scripts/emu_backup.sh', 'scripts/emu_chapter.sh', 'scripts/emu_writes.sh', 'scripts/emu_frames.sh', 'scripts/emu_over.sh',
          'scripts/emu_1026.sh', 'scripts/emu_place.sh', 'scripts/emu_readaloud.sh']
USERS = ['scripts/*.sh', 'scripts/*.mjs', 'screens/*.ts', '.github/workflows/*.yml']
EVAL_CAPTURE = re.compile(r'\$\(\s*node\s+"?\$[\w{}/"]*(?:emu_nav\.mjs|NAV|NAVJS)"?\s+eval\b')
STRIP = re.compile(r'#eval: |s/\^eval: //')
TESTID_USE = re.compile(r'''data-testid\^?=\\?["']?([\w-]+)|getByTestId\(['"]([\w-]+)['"]''')
FRESH = re.compile(r'am start|force-stop|\blaunch\b|simctl (?:launch|terminate)')
ACTION = re.compile(r'\bnav (go|click)\b')


def d1(name, text):
    """E20: every captured eval strips the prefix (the helper's own line, or the same line)"""
    return [f'{name}:{i}: D1 a captured `eval` keeps «eval: » - cut it (${{o#eval: }}) as emu_select / ios_sim_tour do (E20)'
            for i, line in enumerate(text.splitlines(), 1)
            if EVAL_CAPTURE.search(line.split(' # ')[0]) and not STRIP.search(line) and 'eval-raw:' not in line]


def d3(name, text, added):
    """E17/E19: a new `nav go` after a `nav click` with no fresh start between, unless the line says why it is safe"""
    out, clicked = [], 0
    for i, line in enumerate(text.splitlines(), 1):
        code = line.split(' # ')[0]
        if FRESH.search(code):
            clicked = 0
        for m in ACTION.finditer(code):
            if m.group(1) == 'click':
                clicked = i
            elif clicked and i in added and 'go-after-tap:' not in line:
                out.append(f'{name}:{i}: D3 `nav go` after the `nav click` of line {clicked} draws nothing if that click navigated (E17/E19) - '
                           'reach the page by taps, start afresh, or add `# go-after-tap: <why the click does not navigate>`')
    return out


def tokens(text):
    return set(re.findall(r'[\w-]+', text))


def git(*a):
    return subprocess.run(['git', *a], capture_output=True, text=True, check=False).stdout


def last_tag():
    """the last release: its tag (CD's), else the last «release: v…» commit (a clone without tags)"""
    return git('describe', '--tags', '--abbrev=0', '--match', 'v*').strip() or git('log', '-1', '--format=%h', '--grep', '^release: v').strip()


def src_text():
    return ''.join(open(f, encoding='utf-8').read() for f in glob.glob('src/**/*.ts*', recursive=True))


def src_tokens(ref=None):
    if ref is None:
        return tokens(src_text())
    files = [f for f in git('ls-tree', '-r', '--name-only', ref, 'src').split() if re.search(r'\.tsx?$', f)]
    return tokens(''.join(git('show', f'{ref}:{f}') for f in files))


def built(src_text):
    """ids built from a prop: `${prefix}-start` -> the suffix «-start» (an id «chron-start» is then made by prefix="chron")"""
    return set(re.findall(r'\$\{\w+\}(-[\w-]+)`', src_text))


def d2(gone, uses, suffixes=frozenset(), now=frozenset()):
    def made(k):
        return any(k.endswith(x) and k[:-len(x)] in now for x in suffixes)
    return [f'{f}: D2 test id «{k}» left src/ since the last release but is still used here (E8) - follow the control'
            for k, fs in sorted(uses.items()) if k in gone and not made(k) for f in sorted(fs)]


def added_lines(ref, name):
    """line numbers of `name` added since ref (git diff -U0)"""
    out, n = set(), 0
    for line in git('diff', '-U0', ref, '--', name).splitlines():
        m = re.match(r'@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@', line)
        if m:
            n = int(m.group(1))
            out.update(range(n, n + int(m.group(2) or 1)))
    return out


def self_test():
    assert d1('t', 'X=$(node "$ROOT/scripts/emu_nav.mjs" eval "1")') != []                      # E20 as it was
    assert d1('t', 'ev() { local o; o=$(node "$NAV" eval "$1") || true; printf "%s" "${o#eval: }"; }') == []
    assert d1('t', 'R=$(node "$ROOT/scripts/emu_nav.mjs" eval "$JS" 2>&1 | tail -1 | sed \'s/^eval: //\')') == []
    assert d1('t', 'node "$NAV" eval "x" >> log') == []                                          # not captured
    assert d1('t', 'X=$(node "$NAV" eval "1") # eval-raw: only tested for non-empty') == []
    flow = "tab articles; nav click '[x]'; sleep 4\nnav go '/more/settings'\n"                    # E19 as it was
    assert d3('t', flow, {2}) != [] and d3('t', flow, set()) == []                               # only lines added since the tag
    assert d3('t', flow.replace("'/more/settings'", "'/more/settings' # go-after-tap: the click opened a dialog"), {2}) == []
    assert d3('t', "nav click '[x]'\nadb shell am start -n p/.Main\nnav go /a\n", {3}) == []      # a fresh start between
    assert d2({'more-eparchies'}, {'more-eparchies': {'scripts/emulator_smoke.sh'}}) != []      # E8 as it was
    assert d2(set(), {'more-sections': {'x'}}) == []
    assert d2({'chron-start'}, {'chron-start': {'x'}}, built('data-testid={`${prefix}-start`}'), {'chron'}) == []  # made by prefix="chron"
    print('device_check self-test PASS')


def main():
    if '--self-test' in sys.argv:
        return self_test()
    tag, errs = last_tag(), []
    for name in DEVICE:
        try:
            text = open(name, encoding='utf-8').read()
        except FileNotFoundError:
            continue
        errs += d1(name, text)
        if tag:
            errs += d3(name, text, added_lines(tag, name))
    if tag:
        gone = src_tokens(tag) - src_tokens()
        uses = {}
        for pat in USERS:
            for f in glob.glob(pat):
                for m in TESTID_USE.finditer(open(f, encoding='utf-8').read()):
                    uses.setdefault(m.group(1) or m.group(2), set()).add(f)
        now = src_text()
        errs += d2(gone, uses, built(now), tokens(now))
    for e in errs:
        print(e)
    print(f'device_check: {"FAIL" if errs else "PASS"} ({len(errs)}) since {tag or "no tag"}')
    sys.exit(1 if errs else 0)


if __name__ == '__main__':
    main()
