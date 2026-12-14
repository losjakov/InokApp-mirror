#!/usr/bin/env bash
# emu_chapter.sh - cloud_50 (1.0.23) native proofs on the Android emulator, informational (the verdict in chapter.txt; A-245 lesson: the
# browser ring cannot see a native plugin). Steps (each a line «<step> ok|FAIL:<what>»):
#  T1 (A-245): a Scripture chapter OPENS with «Екран не гасне» ON (default) and stays 10 s with no «InokBoot: error / rejection» line; the
#     keep-awake is really held (dumpsys window: FLAG_KEEP_SCREEN_ON on our window); a planted render failure twice -> safe start: Home +
#     the kept card, usable in <= 2 taps; a planted background rejection -> the note, the screen stays.
# Output: $OUT/chapter.txt (+ chapter_*.png); the last line = «chapter ok» | «chapter FAIL:<steps>».
#   bash scripts/emu_chapter.sh <out-dir>
set -u
OUT="${1:?out dir}"; ROOT="$(cd "$(dirname "$0")/.." && pwd)"; PKG=info.inok.app; NAV="$ROOT/scripts/emu_nav.mjs"
L="$OUT/chapter.txt"; : > "$L"; RES=ok
ev() { local o; o=$(node "$NAV" eval "$1" 2>>"$L") || true; o="${o%%$'\n'*}"; printf '%s\n' "${o#eval: }"; }
fail() { if [ "$RES" = ok ]; then RES="FAIL:$1"; else RES="$RES;$1"; fi; }
step() { echo "$1 $2" >> "$L"; [ "$2" = ok ] || fail "$1:$2"; }
fresh() { adb shell am force-stop "$PKG"; sleep 2; adb logcat -c 2>/dev/null || true; adb shell am start -n "$PKG/.MainActivity" > /dev/null; sleep "${1:-10}"; }
waitfor() { local r _; for _ in $(seq 1 "${2:-20}"); do r=$(ev "document.querySelector('$1') ? 'yes' : 'no'"); [ "$r" = yes ] && return 0; sleep 1; done; return 1; }
errs() { adb logcat -d 2>/dev/null | grep -a "InokBoot: error\|InokBoot: rejection" | sed 's/.*InokBoot: //' | head -3 || true; }

# ---- T1: the chapter opens (keep-awake ON by default), 10 s, no error line; the window keeps the screen on
fresh 12
node "$NAV" go /bible/mt/5 >> "$L" 2>&1 # the first navigation after `am start` (E17 safe)
if waitfor '[data-testid=bible-chapter] [data-v]' 30; then
  sleep 10; adb exec-out screencap -p > "$OUT/chapter_open.png"
  E1=$(errs);
  KS=$(adb shell dumpsys window windows 2>/dev/null | grep -A40 "$PKG" | grep -c "KEEP_SCREEN_ON" || true)
  KA=$(ev "Capacitor.Plugins.KeepAwake.isKeptAwake().then((r) => String(r.isKeptAwake)).catch((x) => 'error ' + x.message)")
  echo "chapter open: errors=[$E1] keep_screen_on_lines=$KS isKeptAwake=$KA" >> "$L"
  [ -z "$E1" ] && step t1-chapter ok || step t1-chapter "FAIL:$E1"
  [ "${KS:-0}" -gt 0 ] && [ "$KA" = true ] && step t1-keepawake ok || step t1-keepawake "FAIL:no FLAG_KEEP_SCREEN_ON"
else adb exec-out screencap -p > "$OUT/chapter_open.png"; step t1-chapter "FAIL:no verses in 30 s ($(errs))"; fi

# ---- T1: a planted render failure in one screen twice right after start -> the next start = Home + the card; <= 2 taps to work
ev "localStorage.setItem('inok.plant', 'render:/more/about'), 'planted'" >> "$L"
fresh 10; node "$NAV" go /more/about >> "$L" 2>&1 # first navigation after `am start`
waitfor '[data-testid=crash-screen]' 15 && S1=screen || S1=none
fresh 10; node "$NAV" go /more/about >> "$L" 2>&1 # first navigation after `am start`
waitfor '[data-testid=crash-screen]' 15 && S2=screen || S2=none
adb exec-out screencap -p > "$OUT/chapter_crash_screen.png"
ev "localStorage.removeItem('inok.plant'), 'unplanted'" >> "$L"
fresh 12
U=$(ev "location.pathname"); waitfor '[data-testid=crash-card]' 15 && C=card || C=none
adb exec-out screencap -p > "$OUT/chapter_safe_start.png"
ev "(document.querySelector('[data-testid=crash-card-close]') || {}).click?.(), 'closed'" >> "$L"; sleep 1
adb shell input tap 288 615; sleep 3; U2=$(ev "location.pathname") # tap 2: the tab «Ще»
echo "loop: start1=$S1 start2=$S2 -> relaunch url=$U card=$C -> «Ще» url=$U2" >> "$L"
[ "$S1$S2" = screenscreen ] && [ "$U" = /home ] && [ "$C" = card ] && [ "$U2" = /more ] && step t1-safestart ok || step t1-safestart "FAIL:$S1/$S2/$U/$C/$U2"

# ---- T1: a planted background rejection -> the note, the screen keeps working
ev "localStorage.setItem('inok.plant', 'reject'), 'planted'" >> "$L"
fresh 12; waitfor '[data-testid=crash-note]' 15 && N=note || N=none
adb exec-out screencap -p > "$OUT/chapter_note.png"
ST=$(ev "document.querySelector('[data-testid=crash]') ? 'stop' : 'none'")
ev "localStorage.removeItem('inok.plant'), 'unplanted'" >> "$L"
[ "$N" = note ] && [ "$ST" = none ] && step t1-note ok || step t1-note "FAIL:$N/$ST"

[ "$RES" = ok ] && echo "chapter ok" >> "$L" || echo "chapter $RES" >> "$L"
