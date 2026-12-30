#!/usr/bin/env bash
# emu_over.sh - cloud_52 (SPEC §5 «old -> new data»): an OLD version with the person's data, the new build installed over it, the rows compared.
#   bash scripts/emu_over.sh <label> over21|over24|over25|over26   (emulator.yml; APP_ROOT = the old version's tree, built in the same job = the same debug key)
# The old app makes its own tables (a real first start); scripts/db_over.py puts one row of every kind into them while the app is stopped, the old
# app starts once more on them; then `install -r` of this build, a start, the screens that show the rows, a second start; the rows are read by a
# query from the app's own files. Output: screens/emu-<label>/over.txt, before.json, after.json, PNG; exit 1 = a row lost or changed, or not shown.
set -u
LABEL="${1:?label}"; OLD="${2:?over21|over24|over25|over26}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$ROOT/screens/emu-$LABEL"; mkdir -p "$OUT"
PKG=info.inok.app; NAV="$ROOT/scripts/emu_nav.mjs"; L="$OUT/over.txt"; : > "$L"; D=/data/data/$PKG/databases; A=android/app/build/outputs/apk/qa/app-qa.apk
T=$(mktemp -d); USERDB="$T/inok_userSQLite.db"; [ "$OLD" = over21 ] && USERDB=- # 1.0.21 kept the person's tables in the one file
say() { echo "$*" | tee -a "$L"; }
fail() { say "FAIL: $1"; echo "FAIL: $1" > "$OUT/result.txt"; adb logcat -d 2>/dev/null | grep -iE "InokBoot|AndroidRuntime|FATAL|F DEBUG|libc +:|SQLite|am_|Activity(Task)?Manager.*info\.inok" | tail -n 300 > "$OUT/logcat_filtered.txt" || true; exit 1; }
nav() { node "$NAV" "$@" >> "$OUT/nav.txt" 2>&1; }
ev() { local o; o=$(node "$NAV" eval "$1" 2>>"$OUT/nav.txt") || true; o="${o%%$'\n'*}"; o="${o#eval: }"; printf '%s\n' "${o:-none}"; }
version() { adb shell dumpsys package "$PKG" | grep -m1 versionName | tr -d '\r '; }
start() { adb shell am force-stop "$PKG"; sleep 2; adb shell am start -W -n "$PKG/.MainActivity" 2>&1 | tr -d '\r' >> "$OUT/starts.txt"
  if ! nav wait '[data-testid=tiles]' 180; then gone
    # the release run of cloud_54: Google's services of the image renewed themselves and the system closed the app with them («DEPENDENCY DIED»): once more, only then
    if [ -z "${AGAIN:-}" ] && grep -a -A3 'ApplicationExitInfo #[01]:' "$OUT/gone.txt" | grep -q 'DEPENDENCY DIED'; then AGAIN=1; say "   closed together with Google's services, not by us: started once more ($1)"; start "$@"; return; fi
    adb exec-out screencap -p > "$OUT/no_home.png"; fail "no home ($1)"; fi; sleep "${2:-8}"; }
# cloud_54 RUN 2: «no home» with the phone's own desktop on the screen and nothing written down - now the system's own word on the process
gone() { { echo "pid now: $(adb shell pidof "$PKG" | tr -d '\r')"; adb shell dumpsys activity exit-info "$PKG" | tr -d '\r' | head -40; adb logcat -b events -d 2>/dev/null | grep -a "$PKG" | tail -40; adb shell ls -lZ "$D"; } > "$OUT/gone.txt" 2>&1; say "   the process: $(grep -m1 -oE 'reason=[^)]*\)' "$OUT/gone.txt" || echo 'no exit written')"; }
stopped() { adb shell am force-stop "$PKG"; sleep 2; }
pull() { local f; rm -f "$T"/*; for f in inokSQLite.db inok_userSQLite.db; do adb shell ls "$D/$f" > /dev/null 2>&1 || continue
  adb exec-out cat "$D/$f" > "$T/$f"; if adb shell ls "$D/$f-wal" > /dev/null 2>&1; then adb exec-out cat "$D/$f-wal" > "$T/$f-wal"; fi; done; [ -s "$T/inokSQLite.db" ]; }
# the edited file goes INTO the app's own one (its owner and SELinux label stay), its old log is taken away
push() { local f; for f in inokSQLite.db inok_userSQLite.db; do [ -f "$T/$f" ] || continue
  adb push "$T/$f" /data/local/tmp/over.db > /dev/null 2>&1 && adb shell "cat /data/local/tmp/over.db > $D/$f && rm -f $D/$f-wal $D/$f-shm /data/local/tmp/over.db" || return 1; done; }
shows() { nav go "$1"; nav wait "$2" 40; sleep 2; adb exec-out screencap -p > "$OUT/new_$4.png" 2>/dev/null || true
  local n; n=$(ev "String([...document.querySelectorAll('$2')].filter((e) => e.getClientRects().length).length)"); # a hidden page keeps its rows (RUN 3: 4 for 2)
  say "   shown $1 $2: $n (wanted $3)"; [ "$n" = "$3" ] || SEEN="$SEEN $4=$n"; }

adb wait-for-device; adb root > /dev/null 2>&1 || true; sleep 2; adb wait-for-device
say "device: API $(adb shell getprop ro.build.version.sdk | tr -d '\r')"
adb install -r "${APP_ROOT:?the old tree}/$A" > "$OUT/install.txt" 2>&1 || fail "install of the old build"
F=ACCESS_FINE_LOCATION; [ "$OLD" = over26 ] && F=; for p in POST_NOTIFICATIONS $F ACCESS_COARSE_LOCATION; do adb shell pm grant "$PKG" "android.permission.$p" 2>/dev/null || true; done # the place allowed in the old version
say "old: $(version)"; start "the old build, first start" 15
nav go /articles; nav wait '[data-testid^=arow-]' 60; nav click '[data-testid^=arow-]'; sleep 6 # an article with its body in the old cache
stopped; pull || fail "the old databases cannot be read"
python3 -I "$ROOT/scripts/db_over.py" seed "$T/inokSQLite.db" "$USERDB" 2>&1 | tee -a "$L"; [ "${PIPESTATUS[0]}" = 0 ] || fail "seed"
push || fail "the seeded databases cannot be written"
start "the old build on the seeded rows"
P="Capacitor.Plugins.Preferences"; READ="(async () => { const s = JSON.parse((await $P.get({ key: 'settings' })).value || '{}'); const r = (await $P.get({ key: 'reader.v1' })).value || ''; return ['theme ' + s.theme, 'photos ' + s.photos, 'reader ' + r].join(' | '); })()"
ev "(async () => { const s = JSON.parse((await $P.get({ key: 'settings' })).value || '{}'); await $P.set({ key: 'settings', value: JSON.stringify({ ...s, theme: 'dark', photos: 'any' }) }); $([ "$OLD" != over21 ] && echo "await $P.set({ key: 'reader.v1', value: JSON.stringify({ text: 'cs', second: 'ru', size: 4, ground: 'sepia'$([ "$OLD" = over25 ] && echo ', awake: false') }) });") return 'set'; })()" >> "$OUT/nav.txt"
sleep 3; start "the old build with the settings"; S0=$(ev "$READ"); say "   settings before: $S0"; adb exec-out screencap -p > "$OUT/old_home.png"
stopped; pull || fail "read before"; python3 -I "$ROOT/scripts/db_over.py" rows "$T/inokSQLite.db" "$USERDB" "$OUT/before.json" || fail "rows before"
adb install -r "$ROOT/$A" >> "$OUT/install.txt" 2>&1 || fail "install -r of this build over the old one: $(tail -1 "$OUT/install.txt")"
say "new: $(version)"; start "this build over the old data" 15; adb exec-out screencap -p > "$OUT/new_home.png"
SEEN=""
shows /more/visited '[data-testid^=mrow-]' 2 visited; shows /more/favourites '[data-testid^=mrow-]' 2 favourites
if [ "$OLD" != over21 ]; then shows /more/bookmarks '[data-testid=bm-card]' 3 bookmarks; shows /more/quotes '[data-testid^=qrow-]' 2 quotes
  Q=$(ev "Array.from(document.querySelectorAll('[data-testid^=qrow-]')).map((e) => e.textContent).join(' ').includes('¶') ? 'shown' : 'none'"); say "   the sign ¶ in «Мої цитати»: $Q"; [ "$Q" = none ] || SEEN="$SEEN pilcrow"; fi
# A-309: «Екран не гасне» switched off in 1.0.25's reader = off in the app's settings; A-316 (2): the place allowed before = no question now
W=$(ev "(async () => { const s = JSON.parse((await $P.get({ key: 'settings' })).value || '{}'); const g = await Capacitor.Plugins.Geolocation.checkPermissions().catch((e) => ({ coarseLocation: 'error ' + e.message })); return 'awake ' + s.awake + ' | place ' + g.coarseLocation; })()")
TOP=$(adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -oE '[A-Za-z0-9_.]+/[A-Za-z0-9_.$]+' | head -1); say "   $W | on top $TOP"
case "$W" in *'place granted') ;; *) SEEN="$SEEN place";; esac; case "$TOP" in "$PKG"/*) ;; *) SEEN="$SEEN question";; esac
if [ "$OLD" = over25 ]; then case "$W" in 'awake false'*) ;; *) SEEN="$SEEN awake";; esac; fi
S1=$(ev "$READ"); say "   settings after:  $S1"; case "$S0" in *'theme dark'*) ;; *) fail "the old build did not keep the settings";; esac; [ "$S0" = "$S1" ] || SEEN="$SEEN settings"
start "this build, second start"; stopped; pull || fail "read after"
python3 -I "$ROOT/scripts/db_over.py" rows "$T/inokSQLite.db" "$T/inok_userSQLite.db" "$OUT/after.json" || fail "rows after"
python3 -I "$ROOT/scripts/db_over.py" compare "$OUT/before.json" "$OUT/after.json" 2>&1 | tee -a "$L"; [ "${PIPESTATUS[0]}" = 0 ] || fail "a row lost or changed: $(grep -m1 '^FAIL' "$L" | cut -c1-200)"
[ -z "$SEEN" ] || fail "the rows are kept, a screen shows another number:$SEEN"
say "ok: $OLD -> $(version): every row kept"; echo "ok: $OLD -> $(version): every row kept" > "$OUT/result.txt"; rm -rf "$T"
