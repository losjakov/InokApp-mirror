#!/usr/bin/env bash
# emu_place.sh - cloud_54 (A-316 (2), SPEC §12.2 - §12.3): «where am I» on an Android WITHOUT Google Play services (API 28 `default`, a tag
# `place...`). The image's own WebView is 69, so the stand takes a newer engine (a tag with `eng`: scripts/emu_engine25.sh, the emulator only).
#   bash scripts/emu_place.sh <label>   -> screens/emu-<label>/place.txt, result.txt
# Two builds of THIS tree, made by the job (emulator.yml): place-fine.apk = the fine permission declared, place-coarse.apk = the coarse one alone.
#   storm-fine    70 s of places that never rest: the app's process lives (RED on 1.0.25: the library answers twice, the app closes);
#   place-coarse  the coarse permission alone, a network provider that answers (the stand's helper): a place comes;
#   silent-coarse the same, no provider answers: a word for the person, the process lives; storm-coarse: as storm-fine.
# (the phone's storm = cloud_53's `place_storm` of scripts/emu_pages.mjs, cut to it)
set -u
LABEL="${1:?label}"; ROOT="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$ROOT/screens/emu-$LABEL"; mkdir -p "$OUT"
PKG=info.inok.app; NAV="$ROOT/scripts/emu_nav.mjs"; L="$OUT/place.txt"; : > "$L"; RED=""; B="$ROOT/android/app/build/outputs/apk"
say() { echo "$*" | tee -a "$L"; }
judge() { if [ "$2" = 1 ]; then say "$1 ok [$3]"; else say "$1 RED [$3]"; RED="$RED $1"; fi; }
ev() { local o; o=$(node "$NAV" eval "$1" 2>>"$OUT/nav.txt") || true; o="${o%%$'\n'*}"; o="${o#eval: }"; printf '%s\n' "${o:-none}"; }
pid() { adb shell pidof "$PKG" | tr -d '\r'; }
start() { adb shell am force-stop "$PKG"; sleep 2; adb shell am start -n "$PKG/.MainActivity" > /dev/null; node "$NAV" wait '[data-testid=tiles]' 180 >> "$OUT/nav.txt" 2>&1 || say "no home after a start"; sleep 5; }
crashes() { bash "$ROOT/scripts/emu_crashes.sh" "$OUT"; }
fresh() { # apk  the permissions to grant
  adb uninstall "$PKG" > /dev/null 2>&1; adb install --no-streaming -r "$1" 2>&1 | tail -1 >> "$L"; shift
  local p; for p in "$@"; do adb shell pm grant "$PKG" "android.permission.$p" 2>/dev/null; done; start; }
storm() { # name  who answers: Geolocation (the library, PlaceTwice's guard) | InokPlace (the app's own ask since 1.0.27)
  local a i0 g ans; a=$(pid); i0=$(crashes)
  ( i=0; while :; do i=$((i + 1)); adb emu geo fix "30.52$((i % 90 + 10))" 50.4501 > /dev/null 2>&1; sleep 0.1; done ) & g=$!
  ans=$(ev "(async () => { let ok = 0, no = 0, last = ''; const w = (ms) => new Promise((r) => setTimeout(r, ms)); const end = Date.now() + 70000; for (let i = 0; i < 200 && Date.now() < end; i++) await Promise.race([($2).then(() => { ok++; }, (e) => { no++; last = e.message; }), w(3200)]); return 'places=' + ok + ' none=' + no + ' ' + last; })()")
  kill "$g" 2>/dev/null; wait "$g" 2>/dev/null; sleep 4; local b; b=$(pid)
  judge "$1" "$([ -n "$a" ] && [ "$a" = "$b" ] && echo 1)" "$ans; the same process: $([ -n "$a" ] && [ "$a" = "$b" ] && echo yes || echo NO); crashes before: $i0, now: $(crashes)"; }
# the app's own button on «Головна»: what the person gets - the rows of «Поруч» with a distance, or the words
near() { local a b w; a=$(pid); start; a=$(pid)
  ev "(() => { const b = document.querySelector('[data-testid=home-locate]'); if (!b) return 'no button (the place is read by itself)'; b.click(); return 'tapped'; })()" >> "$L"
  sleep 23; b=$(pid); w=$(ev "Array.from(document.querySelectorAll('.mrow__dist, [data-testid=home-locate], ion-toast, .toast')).filter((e) => e.getClientRects().length > 0).slice(0, 3).map((e) => (e.textContent || e.message || '').trim()).join(' | ')")
  adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null; NEAR="$w"; SAME=$([ -n "$a" ] && [ "$a" = "$b" ] && echo yes || echo NO); }

adb wait-for-device; adb root > /dev/null 2>&1; sleep 3; adb wait-for-device
case "$LABEL" in *eng*) bash "$ROOT/scripts/emu_engine25.sh" "$OUT" || { echo "FAIL the engine" > "$OUT/result.txt"; exit 1; };; esac
bash "$ROOT/scripts/webview_now.sh" | tee "$OUT/webview.txt"; echo "webview_major=$(grep -oE ', [0-9]+\.' "$OUT/webview.txt" | grep -oE '[0-9]+')" >> "$OUT/webview.txt"
bash "$ROOT/scripts/adb_plain_install.sh"; bash "$ROOT/scripts/logcat_big.sh" > /dev/null 2>&1
bash "$ROOT/scripts/emu_helper.sh" "$OUT" || say "no helper: place-coarse is NOT PROVEN"
adb shell appops set info.inok.helper android:mock_location allow 2>&1 | tr -d '\r' >> "$L"
adb shell settings put secure location_providers_allowed +gps,network; adb emu geo fix 30.5234 50.4501
say "device: API $(adb shell getprop ro.build.version.sdk | tr -d '\r'); Play services: $(adb shell pm path com.google.android.gms 2>/dev/null | grep -c package); providers: $(adb shell dumpsys location 2>/dev/null | tr -d '\r' | grep -oE '(gps|network|passive|fused) provider|provider (gps|network|passive|fused)' | sort -u | tr '\n' ' ')"

fresh "$B/place-fine.apk" ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION; say "place-fine: $(adb shell dumpsys package "$PKG" | tr -d '\r' | grep -m1 versionName | tr -d ' '), fine declared: $(adb shell dumpsys package "$PKG" | grep -c ACCESS_FINE_LOCATION)"
storm storm-fine "Capacitor.Plugins.Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 3000, maximumAge: 0 })"
fresh "$B/place-coarse.apk" ACCESS_COARSE_LOCATION; say "place-coarse: fine declared: $(adb shell dumpsys package "$PKG" | grep -c ACCESS_FINE_LOCATION)"
near silent; judge silent-coarse "$([ "$SAME" = yes ] && [ -n "$NEAR" ] && [ "$NEAR" != none ] && echo 1)" "no provider answers: «$NEAR»; the same process: $SAME; crashes: $(crashes)"
# in the background: `am broadcast` answers when the receiver is done, i.e. when the place is gone again (RUN 3: over at 09:06:04, asked at 09:06:11)
adb shell am broadcast -f 32 -n info.inok.helper/.ActReceiver --es act place --ei ms 90000 > /dev/null 2>&1 < /dev/null & sleep 4
near answered; { adb shell settings get secure location_providers_allowed; adb logcat -d -s InokPlace:V InokHelper:V; adb shell dumpsys location | tr -d '\r' | head -60; } > "$OUT/answered_facts.txt" 2>&1
say "   the app's own word: $(grep -a 'InokPlace' "$OUT/answered_facts.txt" | tail -1 | sed 's/.*InokPlace *: //' | tr -d '\r')"; judge place-coarse "$([ "$SAME" = yes ] && echo "$NEAR" | grep -qE '[0-9] (км|km)' && ! echo "$NEAR" | grep -qE '[0-9][.,][0-9]' && echo 1)" "the network provider answers: «$NEAR»; the same process: $SAME; crashes: $(crashes)"
storm storm-coarse "Capacitor.Plugins.InokPlace.fresh({ ms: 3000 })"
if [ -f "$B/androidTest/debug/app-debug-androidTest.apk" ]; then bash "$ROOT/scripts/emu_old_android.sh" "$OUT" || RED="$RED instrumented"; fi
adb logcat -d 2>/dev/null | grep -aE 'InokHelper|InokPlace|FATAL|AndroidRuntime|LocationManagerService' | tail -300 > "$OUT/logcat_filtered.txt"
if [ -z "$RED" ]; then echo "ok: the place on an Android without Play services" | tee "$OUT/result.txt"; else echo "RED:$RED" | tee "$OUT/result.txt"; exit 1; fi
