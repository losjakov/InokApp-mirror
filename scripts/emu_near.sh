#!/usr/bin/env bash
# emu_near.sh - cloud_54, CD_ORDER_PLACE step 1: where «Поруч» is lost after the update 1.0.25 -> 1.0.26. FACTS, no verdict on the cure.
#   bash scripts/emu_near.sh <label> over25near_same|over25near_again|over25near_on|over25near_off   (emulator.yml; APP_ROOT = the tree of v1.0.25, the same debug key)
# The old build with BOTH permissions; the GPS gives ONE place, then SILENCE; asked 20 s, 3 min, 15 min after it; then «steady» = the network
# `same` / `again` (CD S541, 16:20: his phone has Google's accuracy ON) = a place every 5 s all the time (LiveService); the app asks, gets one, asks
# again 20 s, 2, 5, 9, 11 min later: in ONE process and then on «Карта» / after a force-stop. A refusal there = the system rations THIS app.
# provider gives a place every 20 s, asked three times; then `install -r` of THIS build and the same again. `on` / `off` = Google's «Location
# Accuracy» (off: the network provider disabled too), read back. Output: screens/emu-<label>/near.txt (the table), dump_*.txt, near_*.png.
set -u
LABEL="${1:?label}"; MODE="${2##*near_}"; ROOT="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$ROOT/screens/emu-$LABEL"; mkdir -p "$OUT"
PKG=info.inok.app; NAV="$ROOT/scripts/emu_nav.mjs"; L="$OUT/near.txt"; : > "$L"; A=android/app/build/outputs/apk/qa/app-qa.apk
say() { echo "$*" | tee -a "$L"; }
ev() { local o; o=$(node "$NAV" eval "$1" 2>>"$OUT/nav.txt") || true; o="${o%%$'\n'*}"; o="${o#eval: }"; printf '%s\n' "${o:-none}"; }
start() { adb shell am force-stop "$PKG"; sleep 1; adb shell am start -n "$PKG/.MainActivity" > /dev/null; node "$NAV" wait '[data-testid=tiles]' 90 >> "$OUT/nav.txt" 2>&1 || say "   no home after a start"; }
act() { adb shell am broadcast -f 32 -n info.inok.helper/.ActReceiver --es act "$1" --ei ms "${2:-3000}" > /dev/null 2>&1 < /dev/null; }
now() { date +%s; }
granted() { adb shell dumpsys package "$PKG" | tr -d '\r' | grep -oE 'ACCESS_(FINE|COARSE)_LOCATION: granted=[a-z]+' | sort -u | tr '\n' ' '; }
version() { adb shell dumpsys package "$PKG" | grep -m1 versionName | tr -d '\r '; }
accuracy() { # on|off: Google's own setting + (off) the network provider
  local v=1; [ "$1" = off ] && v=0
  adb shell "content insert --uri content://com.google.settings/partner --bind name:s:network_location_opt_in --bind value:s:$v" >> "$OUT/setting.txt" 2>&1
  adb shell "settings put secure location_providers_allowed $([ "$1" = off ] && echo -network || echo +network)" >> "$OUT/setting.txt" 2>&1; sleep 4
  say "Google's accuracy asked $1; read back: $(adb shell "content query --uri content://com.google.settings/partner --where \"name='network_location_opt_in'\"" 2>&1 | tr -d '\r' | tail -1 | cut -c1-120); providers: $(adb shell settings get secure location_providers_allowed | tr -d '\r'); network enabled: $(adb shell dumpsys location | tr -d '\r' | grep -A12 -iE 'network provider' | grep -m1 -oE 'enabled=?[^ ]*|\{.*enabled.*' | cut -c1-80)"; }
ASK="(async () => { const t = Date.now(); const s = () => ((Date.now() - t) / 1000).toFixed(1) + ' s'; try { const p = await Capacitor.Plugins.Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 10000, maximumAge: 120000 }); return 'PLACE ' + Math.round(p.coords.accuracy) + ' m, aged ' + Math.round((t - p.timestamp) / 1000) + ' s, in ' + s(); } catch (e) { return 'NONE ' + (e.code || '') + ' «' + e.message + '» in ' + s(); } })()"
cell() { # name  since
  local a p f="$OUT/dump_$1.txt"
  { echo "== before"; adb shell dumpsys location; } 2>&1 | tr -d '\r' > "$f"; adb logcat -c 2>/dev/null
  a=$(ev "$ASK"); { echo "== after"; adb shell dumpsys location; } 2>&1 | tr -d '\r' >> "$f"
  start; sleep 14 # what the person sees: «Головна» asks by itself
  p=$(ev "Array.from(document.querySelectorAll('.mrow__dist, [data-testid=home-locate]')).filter((e) => e.getClientRects().length > 0).slice(0, 2).map((e) => e.textContent.trim()).join(' | ')")
  adb logcat -d 2>/dev/null | grep -aiE 'IONGLOC|OSGLOC|InokPlace|InokHelper|Geolocation|LocationManagerService|SettingsCheck' | tail -80 >> "$f"; adb exec-out screencap -p > "$OUT/near_$1.png" 2>/dev/null
  say "| $1 | $(($(now) - $2)) s | $a | $p |"; }
facts() { ev "(async () => { try { return (await Capacitor.Plugins.InokPlace.facts()).text; } catch (e) { return 'no facts in this build'; } })()"; }
screen() { ev "(() => { const w = ['ісцезнах', 'еопозиц', 'еолокац', 'місце']; const v = (e) => e.getClientRects().length > 0 && !e.closest('.ion-page-hidden'); const d = Array.from(document.querySelectorAll('.mrow__dist, [data-testid=near-count], [data-testid=home-locate]')).filter(v).slice(0, 3).map((e) => e.textContent.trim()); const t = Array.from(document.querySelectorAll('.map-banner, ion-label, p')).filter(v).map((e) => e.textContent.trim()).filter((x) => x.length < 200 && w.some((y) => x.includes(y))).slice(0, 1); return d.concat(t).join(' | ') || 'nothing'; })()"; }
live_cell() { # name since
  local a b f="$OUT/dump_$1.txt"; adb logcat -c 2>/dev/null
  if [ "$MODE" = again ]; then start; sleep 13; b=$(screen); else b=-; fi
  local k; k=$(facts); a=$(ev "$ASK"); adb shell dumpsys location 2>&1 | tr -d '\r' > "$f"
  if [ "$MODE" = same ]; then sleep 5; node "$NAV" go /map >> "$OUT/nav.txt" 2>&1; sleep 4; ev "(async () => { const b = () => Array.from(document.querySelectorAll('[data-testid=near-me]')).filter((e) => e.getClientRects().length > 0).pop(); if (!b()) return 'no near-me'; if (b().getAttribute('fill') === 'solid') { b().click(); await new Promise((r) => setTimeout(r, 500)); } b().click(); return 'asked on the map'; })()" >> "$OUT/nav.txt"; sleep 12; b=$(screen); adb exec-out screencap -p > "$OUT/near_$1.png" 2>/dev/null; node "$NAV" go /home >> "$OUT/nav.txt" 2>&1; fi
  adb logcat -d 2>/dev/null | grep -aiE 'IONGLOC|InokPlace|InokHelper|Geolocation|LocationManagerService|FusedLocation|GCoreFlp' | tail -80 >> "$f"
  say "| $1 | $(($(now) - $2)) s | $a | $b | $k |"; }
live() { local t; start; sleep 14; t=$(now); live_cell "$1-first" "$t"; t=$(now); for m in 20 120 300 540 660; do until_s $((t + m)); live_cell "$1-${m}s" "$t"; done; }
until_s() { local left=$(($1 - $(now))); [ "$left" -gt 0 ] && sleep "$left"; }
round() { # v25|v26
  local t; start; adb shell am broadcast -f 32 -n info.inok.helper/.ActReceiver --es act single > /dev/null 2>&1 < /dev/null; t=$(($(now) - 4))
  say "   the helper: $(adb logcat -d -s InokHelper:V 2>/dev/null | grep -a 'single:' | tail -4 | sed 's/.*InokHelper: //' | tr -d '\r' | tr '\n' ';')"
  until_s $((t + 20)); cell "$1-silence-20s" "$t"; until_s $((t + 180)); cell "$1-silence-3min" "$t"; until_s $((t + 900)); cell "$1-silence-15min" "$t"
  if [ "$MODE" = on ]; then t=$(now); ( for _ in 1 2 3 4 5; do act steady 40000; done ) & local g=$!; sleep 50; cell "$1-steady-1" "$t"; sleep 30; cell "$1-steady-2" "$t"; sleep 30; cell "$1-steady-3" "$t"; wait "$g"; act clear; fi; }

adb wait-for-device; adb root > /dev/null 2>&1; sleep 3; adb wait-for-device; bash "$ROOT/scripts/logcat_big.sh" > /dev/null 2>&1
bash "$ROOT/scripts/emu_helper.sh" "$OUT" || { echo "FAIL: no helper" > "$OUT/result.txt"; exit 1; }
adb shell appops set info.inok.helper android:mock_location allow; adb shell settings put secure location_mode 3; adb shell svc wifi disable
adb install -r "${APP_ROOT:?the tree of 1.0.25}/$A" > "$OUT/install.txt" 2>&1 || { echo "FAIL: install of 1.0.25" > "$OUT/result.txt"; exit 1; }
for p in POST_NOTIFICATIONS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION; do adb shell pm grant "$PKG" "android.permission.$p" 2>/dev/null; done
say "device: API $(adb shell getprop ro.build.version.sdk | tr -d '\r'); Google's services $(adb shell dumpsys package com.google.android.gms | grep -m1 versionName | tr -d '\r ')"; case "$MODE" in same|again) R=live; accuracy on; adb shell am start-foreground-service -n info.inok.helper/.LiveService >> "$OUT/setting.txt" 2>&1; sleep 30;; *) R=round; accuracy "$MODE";; esac
say "$(version); $(granted)"; say "| cell | after the place | the plugin | «Головна» |"; $R v25
adb install -r "$ROOT/$A" >> "$OUT/install.txt" 2>&1 || { echo "FAIL: install of this build" > "$OUT/result.txt"; exit 1; }
say "$(version); $(granted)"; [ "$R" = live ] || accuracy "$MODE"; $R v26
echo "facts: $(grep -c '^| v2[56].*| PLACE' "$L") places, $(grep -c '^| v2[56].*| NONE' "$L") refusals" | tee "$OUT/result.txt"
