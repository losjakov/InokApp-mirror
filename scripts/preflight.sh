#!/usr/bin/env bash
# preflight.sh - the A-74 local gate (ref/DECISIONS_9.md, ref/REF_app_testing.md «Before a run»): everything the sandbox can prove, BEFORE a push
# that starts build / screens and before any manual or emulator run. No PASS line = no push, no run.
#   bash scripts/preflight.sh                      -> budgets, lint, typecheck, unit tests, actionlint, bash -n + shellcheck, bash 3.2 (macOS), the mirror snapshot
#                                                     (+ the 320 px / 200 % screens in the runner's font, when the push touches src/ or screens/)
#   bash scripts/preflight.sh '<playwright grep>'  -> + the screens the change touches (Playwright --grep), with THROTTLE=4 (a slow runner)
# Tools: actionlint + shellcheck from PyPI (`pip install actionlint-py==1.7.12.25 shellcheck-py==0.11.0.1`: 0.12 adds SC2337, 17 old lines red by it alone).
set -euo pipefail
cd "$(dirname "$0")/.."
step() { printf '\n== %s\n' "$1"; }
# cloud_52: three groups that share nothing run side by side (its time was the sum, now the longest); each writes its own log, printed whole in
# order; one red group = no PASS (`wait` on each, never `|| true`)
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
static() { set -euo pipefail
  step budgets;   python3 scripts/doc_budget_check.py | tail -1
  step lint;      npm run -s lint
  step typecheck; npm run -s typecheck
  step workflows; SHELLCHECK_OPTS='-S warning' actionlint .github/workflows/*.yml
  step ci;        python3 -I scripts/backup_rules.py --self-test; python3 -I scripts/ci_infra.py --self-test; python3 -I scripts/db_read.py --self-test; python3 -I scripts/a11y_report.py --self-test; python3 -I scripts/a11y_dump.py --self-test; python3 -I scripts/bible_fonts.py --self-test; python3 -I scripts/bible_fonts.py check fixtures   # A-87 / A-88: the INFRA / CODE rule, the stdlib DB reads
  step java;      bash scripts/java_unit.sh; python3 -I scripts/dex_check.py --self-test; python3 -I scripts/release_check.py --self-test; python3 -I scripts/r8_stats.py --self-test
  step shell;     for f in scripts/*.sh; do bash -n "$f"; done; shellcheck -S warning scripts/*.sh
  step bash32;    python3 -I scripts/bash32_check.py --self-test; python3 -I scripts/bash32_check.py   # B3 (cloud_39): what macOS runs, read as bash 3.2
  step device;    python3 -I scripts/device_check.py --self-test; python3 -I scripts/device_check.py   # cloud_48 (owner 06.12): each paid device error = a rule
}
unit() { set -euo pipefail; step unit; npm test --silent > "$TMP/unit.full" 2>&1 || { tail -60 "$TMP/unit.full"; return 1; }; grep -E '^ +(Test Files|Tests) ' "$TMP/unit.full"; }
# A-104 (cloud_32): the public mirror must build ALONE - the snapshot of HEAD (commit first: never the working tree) in a temp dir, and npm ci +
# lint + typecheck + unit run INSIDE it once; a test that reads a private path fails here, not in the mirror. cloud_52: `git init` in it, for the
# mirror IS a repository (a test that asks only for .git was skipped here and red there)
mirror() { set -euo pipefail; step mirror; python3 -I scripts/mirror_snapshot.py --self-test
  python3 -I scripts/mirror_snapshot.py build "$TMP/s"; cd "$TMP/s"; git init -q .
  npm ci --prefer-offline --no-audit --no-fund --silent > /dev/null; npm run -s lint; npm run -s typecheck
  npm test --silent > "$TMP/snap.full" 2>&1 || { tail -60 "$TMP/snap.full"; return 1; }; grep -E '^ +(Test Files|Tests) ' "$TMP/snap.full" | sed 's/^/snapshot /'; }
for g in static unit mirror; do ( "$g" ) > "$TMP/$g.log" 2>&1 & echo "$!" > "$TMP/$g.pid"; done
bad=0; for g in static unit mirror; do rc=0; wait "$(cat "$TMP/$g.pid")" || rc=$?; cat "$TMP/$g.log"; [ "$rc" = 0 ] || { echo "pre-flight FAIL: $g ($rc)"; bad=1; }; done
[ "$bad" = 0 ] || exit 1
if [ -n "${1:-}" ]; then step "screens ~ $1 (THROTTLE=4)"; THROTTLE=4 npx playwright test -c screens/playwright.config.ts --grep "$1" 2>&1 | tail -3; fi
# cloud_54 T7 (RETRO cloud_52 (a)): GitHub's runner draws the system font a fifth wider than ours - a long word broke at 320 px / 200 % there only.
# The same tests with ITS face (scripts/fonts_runner.conf), whenever this push touches what a person sees; NO_FONT=1 = said by hand (nothing drawn changed)
if [ -z "${NO_FONT:-}" ] && ! git diff --quiet "$(git rev-parse -q --verify '@{u}' || git merge-base HEAD origin/main)" HEAD -- src screens index.html package-lock.json; then
  step "320 px / 200 % in the runner's face"
  FONTCONFIG_FILE="$PWD/scripts/fonts_runner.conf" npx playwright test -c screens/playwright.config.ts --trace off --grep '320.*200' > "$TMP/font.full" 2>&1 || { grep -E '^ +[0-9]+\) |Error:|✘' "$TMP/font.full" | head -40; echo "pre-flight FAIL: the runner's face"; exit 1; }
  grep -E '^ +[0-9]+ (passed|skipped|flaky)' "$TMP/font.full"
fi
printf '\npre-flight PASS %s %s%s\n' "$(date -u +%FT%TZ)" "$(git rev-parse --short HEAD)" "$([ -n "$(git status --porcelain)" ] && echo ' +dirty')"
