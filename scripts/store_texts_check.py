# -*- coding: utf-8 -*-
"""store_texts_check.py - the store descriptions tell the app's sections, all of them, in the app's own order (A-299; InokSite rulings 903 / 904).
  python scripts/store_texts_check.py [git ref, default = HEAD]      exit 0 GREEN, 1 RED. Run it on the release day, before the texts go up.
ONE list of sections (DRY): the app's own source at that ref, read by InokSite's scripts/app_sections_check.py parse() (nav.tsx TABS,
SectionsLink.tsx shownSections, More.tsx «Особисте», i18n). The texts: store/full_current/{play,asc}_{uk,ru,en}.txt.
RED: a section of the app has no paragraph, an extra or misplaced one, a heading that does not begin with the section's name, a row of
«Особисте» not named anywhere, a text over 4000 characters, another platform named in a store's text."""
import importlib.util, re, subprocess, sys
from pathlib import Path
A = Path(__file__).resolve().parent.parent
SITE = Path(r'D:\Developer\ClodeDesctopProjects\InokSite\scripts\app_sections_check.py')
def main():
    ref = sys.argv[1] if len(sys.argv) > 1 else 'HEAD'
    sp = importlib.util.spec_from_file_location('app_sections_check', SITE); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m)
    src = {n: subprocess.run(['git', '-C', str(A), 'show', f'{ref}:{n}'], capture_output=True, check=True).stdout.decode('utf-8') for n in m.FILES}
    sections, mine = m.parse(src); bad = []
    for st in ('play', 'asc'):
        for l in ('uk', 'ru', 'en'):
            t = (A / f'store/full_current/{st}_{l}.txt').read_text(encoding='utf-8').strip(); who = f'{st} {l}: '
            blocks = [b.split('\n', 1) for b in t.split('\n\n')]; heads = [b[0] for b in blocks if len(b) == 2][:-1]   # the last headed block = «Також»
            names = [n for _, n in sections[l]]
            if len(heads) != len(names) or not all(h.startswith(n) for h, n in zip(heads, names)): bad.append(f'{who}sections {heads} != the app {names}')
            norm = lambda s: re.sub(r'[«»"“”]', '', s).lower()
            bad += [f'{who}«{n}» is not named' for _, n in mine[l] if norm(n) not in norm(t)]
            if len(t) > 4000: bad.append(f'{who}{len(t)} > 4000')
            if re.search('Android|Google' if st == 'asc' else 'iPhone|iPad|iOS|App Store', t): bad.append(who + 'another platform is named')
            if '@' in t: bad.append(who + 'a placeholder left')
            print(who, len(t), 'sections', len(heads))
    print('\n'.join('RED ' + b for b in bad) or f'GREEN at {ref}')
    return 1 if bad else 0
if __name__ == '__main__': sys.exit(main())
