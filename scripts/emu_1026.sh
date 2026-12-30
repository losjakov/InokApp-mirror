#!/usr/bin/env bash
# emu_1026.sh - cloud_54: the device checks of 1.0.26 (emulator.yml, a tag `n26...`; API 31 / 34 google_apis), written BEFORE the change and run RED
# on the unchanged v1.0.25 code (RUN 1), then green on the new one:
#   awake   A-309  the screen is held in a publication and in a chapter, not on a list / «Ще» / with the switch off; chapter -> publication -> Back;
#                  the phone's timeout 15 s: a publication open 60 s = the screen is on, a list open = it goes off;
#   app     A-306  «Маршрут» -> Google Maps / Waze AFTER Chrome's service is bound: the app is on top, not the browser's window;
#   place   A-316  no fine permission in the installed app; the accuracy the system gives; the words of the distance;
#   voice   A-308  scripts/emu_readaloud.sh bg (P1 - P5, P7, S7);
#   history T7     the three pictures of /app/versions/ (API 34).   place... PlaceTwiceTest when its APK is built (emu_old_android.sh)
#   bash scripts/emu_1026.sh <label>    -> screens/emu-<label>/n26.txt: «<check> ok|RED [facts]», result.txt, *.png; exit 1 = something is red
set -u
LABEL="${1:?label}"; ROOT="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$ROOT/screens/emu-$LABEL"; mkdir -p "$OUT"
PKG=info.inok.app; NAV="$ROOT/scripts/emu_nav.mjs"; L="$OUT/n26.txt"; : > "$L"; RED=""; N=0
say() { echo "$*" | tee -a "$L"; }
judge() { N=$((N + 1)); if [ "$2" = 1 ]; then say "$1 ok [$3]"; else say "$1 RED [$3]"; RED="$RED $1"; fi; }
nav() { node "$NAV" "$@" >> "$OUT/nav.txt" 2>&1; }
ev() { local o; o=$(node "$NAV" eval "$1" 2>>"$OUT/nav.txt") || true; o="${o%%$'\n'*}"; o="${o#eval: }"; printf '%s\n' "${o:-none}"; }
shot() { adb exec-out screencap -p > "$OUT/n26_$1.png" 2>/dev/null || true; }
top() { adb shell dumpsys activity activities 2>/dev/null | tr -d '\r' | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -oE '[A-Za-z0-9_.]+/[A-Za-z0-9_.$]+' | head -1; }
screen() { adb shell dumpsys power 2>/dev/null | tr -d '\r' | grep -m1 -oE 'mWakefulness=[A-Za-z]+' | cut -d= -f2; }
wake() { adb shell input keyevent 224; sleep 1; adb shell wm dismiss-keyguard > /dev/null 2>&1; sleep 2; }
start() { adb shell am force-stop "$PKG"; sleep 2; adb shell am start -n "$PKG/.MainActivity" > /dev/null; nav wait '[data-testid=tiles]' 180 || say "no home after a start"; sleep 6; }
# the page on top: tap the first visible element of a CSS selector whose text matches (a real click of the page)
tap() { ev "(() => { const r = new RegExp($(printf '%s' "${2:-.}" | python3 -I -c 'import json,sys; print(json.dumps(sys.stdin.read()))')); const e = Array.from(document.querySelectorAll('$1')).find((x) => !x.closest('.ion-page-hidden') && x.getClientRects().length > 0 && r.test(x.textContent)); if (!e) return 'none'; e.scrollIntoView({ block: 'center' }); e.click(); return 'tapped'; })()"; }
held() { ev "Capacitor.Plugins.KeepAwake.isKeptAwake().then((r) => String(r.isKeptAwake))"; }

adb wait-for-device; adb root > /dev/null 2>&1 || true; sleep 2; adb wait-for-device
adb shell dumpsys webviewupdate 2>/dev/null | tr -d '\r' | grep -m1 'Current WebView package' | tee "$OUT/webview.txt"
echo "webview_major=$(grep -oE ', [0-9]+\.' "$OUT/webview.txt" | grep -oE '[0-9]+')" >> "$OUT/webview.txt"
bash "$ROOT/scripts/emu_helper.sh" "$OUT" || say "the helper app is not there: P2-focus, P5 and Waze are NOT PROVEN"
adb install -r "$ROOT/android/app/build/outputs/apk/qa/app-qa.apk" > "$OUT/install.txt" 2>&1 || { say "FAIL install"; echo "FAIL install" > "$OUT/result.txt"; exit 1; }
for p in POST_NOTIFICATIONS ACCESS_COARSE_LOCATION; do adb shell pm grant "$PKG" "android.permission.$p" 2>/dev/null; done
adb shell svc power stayon false; adb emu geo fix 30.5234 50.4501 > /dev/null 2>&1
say "device: API $(adb shell getprop ro.build.version.sdk | tr -d '\r'); $(adb shell dumpsys package "$PKG" | grep -m1 versionName | tr -d '\r '); maps/video on the image: $(adb shell pm list packages 2>/dev/null | tr -d '\r' | grep -iE 'maps|youtube|waze|android.chrome' | sed 's/package://' | tr '\n' ' ')"
start
nav go /more/language; nav wait '[data-testid=lang-uk]' 60; sleep 1; tap '[data-testid=lang-uk]' >> "$OUT/nav.txt"; sleep 3; start

# --- awake (A-309)
nav go /articles; nav wait '[data-testid^=arow-]' 60; H1=$(held)
tap '[data-testid^=arow-]' >> "$OUT/nav.txt"; nav wait '[data-testid=article]' 40; sleep 3; H2=$(held); shot publication
# RUN 1: the soft question «Повідомляти про нові публікації?» stood over every publication (the tap on «Слухати» and Back went to it) - answered once, for good
ev "(() => { const b = Array.from(document.querySelectorAll('ion-alert button.alert-button')).pop(); if (!b) return 'no question'; b.click(); return 'the soft question: ' + b.textContent.trim(); })()" >> "$OUT/nav.txt"; sleep 2
judge awake-publication "$([ "$H2" = true ] && echo 1)" "kept=$H2"
judge awake-list "$([ "$H1" = false ] && echo 1)" "kept=$H1 on the list"
wake; adb shell settings put system screen_off_timeout 15000; sleep 60; S=$(screen)
judge awake-60s "$([ "$S" = Awake ] && echo 1)" "the timeout 15 s, a publication open 60 s: $S"
wake; start; nav go /more; sleep 3; H3=$(held); judge awake-more "$([ "$H3" = false ] && echo 1)" "kept=$H3 on «Ще»"
adb shell settings put system screen_off_timeout 600000; wake; start; nav go /articles; sleep 4; adb shell settings put system screen_off_timeout 15000; sleep 60; S=$(screen); [ "$S" != Awake ] || { echo "kept now=$(held)"; adb shell dumpsys power | tr -d '\r' | grep -E "mStayOn|mScreenOffTimeoutSetting|mLastUserActivityTime|mUserActivitySummary|mWakeLockSummary|WAKE_LOCK|mHoldingDisplay" | head -30; adb shell dumpsys window | tr -d '\r' | grep -iE "keep.?screen.?on|mHoldScreen|mCurrentFocus" | head; } > "$OUT/list_off_facts.txt" 2>&1; judge awake-list-off "$([ "$S" != Awake ] && echo 1)" "the timeout 15 s, the list open 60 s: $S"
adb shell settings put system screen_off_timeout 600000; wake; start
nav go /bible/mt/5; nav wait '[data-testid^=rv-]' 40; sleep 3; H4=$(held)
nav go /articles; nav wait '[data-testid^=arow-]' 40; tap '[data-testid^=arow-]' >> "$OUT/nav.txt"; sleep 5; H5=$(held); adb shell input keyevent 4; sleep 3; H6=$(held)
judge awake-two-pages "$([ "$H4$H5$H6" = truetruefalse ] && echo 1)" "chapter=$H4 -> publication=$H5 -> Back to the list=$H6"
start; nav go /more/settings; sleep 3; T=$(ev "(() => { const e = document.querySelector('[data-testid=more-awake]'); if (!e) return 'no row'; e.scrollIntoView({ block: 'center' }); const b = e.querySelector('ion-toggle') ?? e; b.click(); return 'tapped'; })()"); sleep 2; shot awake_row
nav go /articles; nav wait '[data-testid^=arow-]' 40; tap '[data-testid^=arow-]' >> "$OUT/nav.txt"; sleep 5; H7=$(held)
judge awake-switch-off "$([ "$T" = tapped ] && [ "$H7" = false ] && echo 1)" "the row of «Налаштування»: $T; then a publication: kept=$H7"
start; nav go /more/settings; sleep 3; ev "(() => { const e = document.querySelector('[data-testid=more-awake]'); const b = e && (e.querySelector('ion-toggle') ?? e); if (b && !b.checked) b.click(); return 'on again'; })()" >> "$OUT/nav.txt"

# --- app (A-306): the helper stands for Waze; Google Maps when the image has it
adb shell pm set-app-links --package info.inok.helper 2 waze.com 2>&1 | tr -d '\r' >> "$L"
adb shell pm get-app-links com.google.android.apps.maps 2>/dev/null | tr -d '\r' | grep -E 'google.com|Domain|maps' | head -5 >> "$L"
route() { # name  the button's word  the wanted package (regex)
  start; nav go /monasteries/242; nav wait '[data-testid=infos]' 40; sleep 8
  local b t; b=$(adb shell dumpsys activity services 2>/dev/null | grep -ciE 'CustomTabs'); tap '.actions__btn' '^Маршрут$' >> "$OUT/nav.txt"; sleep 2
  t=$(tap 'ion-action-sheet button' "$2"); sleep 7; local f; f=$(top); shot "route_$1"
  judge "app-$1" "$(echo "$f" | grep -qE "$3" && echo 1)" "the browser's service bound: $b; the button $t; on top: $f"
  local _; for _ in 1 2 3; do case "$(top)" in "$PKG"/*) break;; esac; adb shell input keyevent 4; sleep 2; done
}
route waze '^Waze$' '^info.inok.helper/'
if adb shell pm path com.google.android.apps.maps > /dev/null 2>&1; then route google '^Google Maps$' '^com.google.android.apps.maps/'; else say "app-google NOT PROVEN: no Google Maps on this image"; fi

# A-307: a channel of «Трансляції» in the YouTube app of the image, the browser's service bound (its first start may show its own welcome: the package decides)
if adb shell pm path com.google.android.youtube > /dev/null 2>&1; then
  # which addresses the image gives to its YouTube: an image without a Play account may not have checked them (a phone of a person has)
  if [ "$(adb shell getprop ro.build.version.sdk | tr -d '\r')" -ge 31 ]; then
    say "YouTube's links on this image: $(adb shell pm get-app-links com.google.android.youtube 2>/dev/null | tr -d '\r' | grep -E 'youtube.com' | tr -s ' ' | head -4 | tr '\n' ';')"
    adb shell pm set-app-links --package com.google.android.youtube 2 www.youtube.com youtube.com m.youtube.com youtu.be 2>&1 | tr -d '\r' >> "$L"
  fi
  # RUN 3: the browser on top on both images, the reason unknown: the system's own answer for an address of YouTube, then the app's own line
  say "the system gives a video to: $(adb shell cmd package resolve-activity --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'https://www.youtube.com/watch?v=jNQXAC9IVRw' 2>&1 | tr -d '\r' | tail -1)"
  start; nav go /streams; nav wait '[data-testid^=srow-]' 60; sleep 6; adb logcat -c 2>/dev/null; B=$(adb shell dumpsys activity services 2>/dev/null | grep -ciE 'CustomTabs'); tap '[data-testid^=srow-]' >> "$OUT/nav.txt"; sleep 8; F=$(top); shot video
  # RUN 4: the address does reach YouTube (`cmp=com.google.android.youtube/.UrlActivity`), and the image's old YouTube hands it to Chrome itself: the
  # first activity that takes the address decides, not the last one on the screen
  V=$(adb logcat -d 2>/dev/null | grep -aE 'ActivityTaskManager: START' | grep -a -m1 'dat=https://www.youtube.com' | grep -aoE 'cmp=[^ }]+'); adb logcat -d 2>/dev/null | grep -aE 'InokOpen' | tail -2 | cut -c1-200 >> "$L"
  judge app-video "$(echo "$V" | grep -q '^cmp=com.google.android.youtube/' && echo 1)" "the browser's service bound: $B; the address was given to: $V; on top 8 s later: $F"
  for _ in 1 2 3; do case "$(top)" in "$PKG"/*) break;; esac; adb shell input keyevent 4; sleep 2; done
else say "app-video NOT PROVEN: no YouTube on this image"; fi

# --- place (A-316)
F=$(adb shell dumpsys package "$PKG" | tr -d '\r' | grep -c 'android.permission.ACCESS_FINE_LOCATION')
judge place-permission "$([ "$F" = 0 ] && echo 1)" "lines with ACCESS_FINE_LOCATION in the installed app: $F"
adb shell appops set info.inok.helper android:mock_location allow > /dev/null 2>&1; adb shell settings put secure location_mode 3
feed() { local a; for a in gps place; do adb shell am broadcast -f 32 -n info.inok.helper/.ActReceiver --es act "$a" --ei ms 50000 > /dev/null 2>&1; done; }
start; ( for _ in $(seq 1 50); do adb emu geo fix 30.5234 50.4501 > /dev/null 2>&1; sleep 2; done ) & G=$!
feed; sleep 6
A=$(ev "Capacitor.Plugins.Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 20000, maximumAge: 120000 }).then((p) => 'accuracy ' + Math.round(p.coords.accuracy) + ' m, ' + p.coords.latitude.toFixed(3) + ' ' + p.coords.longitude.toFixed(3), (e) => 'refused: ' + e.code + ' ' + e.message)")
say "the place the system gives: $A"
start; feed; sleep 6; tap '[data-testid=home-locate]' >> "$OUT/nav.txt"; sleep 14; W=$(ev "Array.from(document.querySelectorAll('.mrow__dist')).filter((e) => e.getClientRects().length > 0).slice(0, 3).map((e) => e.textContent.trim()).join(' | ')"); kill "$G" 2>/dev/null; shot place
# the emulator's Play services may know no place at all (RUN 1): then the words are proven by API 28 (emu_place.sh) and the browser, not here
if [ "$W" = none ] && [ "${A#refused}" != "$A" ]; then say "place-words NOT PROVEN: this image gives no place"; else
  judge place-words "$(echo "$W" | grep -qE '(^|\| )(близько [0-9]+ км|до 2 км) від вас' && ! echo "$W" | grep -qE '[0-9][.,][0-9]' && echo 1)" "«Поруч»: $W"; fi

# --- voice (A-308, S7)
if bash "$ROOT/scripts/emu_readaloud.sh" "$OUT" bg; then say "voice ok"; else say "voice RED: $(tail -1 "$OUT/readaloud_bg.txt")"; RED="$RED voice"; fi
# --- the three pictures of /app/versions/ (T7; API 34 alone): the size and the bar as the 1.0.25 ones, both put back
if [ "$(adb shell getprop ro.build.version.sdk | tr -d '\r')" = 34 ]; then
  # shellcheck disable=SC2034 # read by store_lib.sh
  S="$OUT/history"; export ART=3641; mkdir -p "$S"
  # shellcheck source=scripts/emu_demo.sh
  . "$ROOT/scripts/emu_demo.sh"
  capture() { adb exec-out screencap -p > "$1"; }
  # shellcheck source=scripts/store_lib.sh
  . "$ROOT/scripts/store_lib.sh"
  ev "(async () => { const P = Capacitor.Plugins.Preferences; const v = (await P.get({ key: 'settings' })).value; await P.set({ key: 'settings', value: JSON.stringify(Object.assign(v ? JSON.parse(v) : {}, { lang: 'uk', theme: 'light', photos: 'any', awake: true, asked: ['articles', 'streams', 'hint_monastery', 'hint_article'], ownDevice: true })) }); return 'set'; })()" >> "$S/nav.txt"; sleep 6
  adb shell cmd overlay enable com.android.internal.systemui.navbar.gestural > /dev/null 2>&1; adb shell settings put global sysui_demo_allowed 1
  adb shell wm size 1080x1920; adb shell wm density 480; sleep 4; start; demo_all
  if W=$(versions_1026 "$S"); then judge history 1 "cancel, awake, letters"; else judge history 0 "$W"; fi
  demo exit; adb shell wm size reset; adb shell wm density reset
fi
# PlaceTwice on a new Android (SPEC §12.8), last: it puts the debug build over this one
if [ -f "$ROOT/android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk" ]; then
  if bash "$ROOT/scripts/emu_old_android.sh" "$OUT"; then judge place-twice 1 "$(tail -1 "$OUT/instrumented.txt")"; else judge place-twice 0 "$(tail -2 "$OUT/instrumented.txt" | tr '\n' ' ')"; fi
fi
say "crashes since the start: $(bash "$ROOT/scripts/emu_crashes.sh" "$OUT")"
adb logcat -d 2>/dev/null | grep -aE 'InokHelper|InokSpeech|InokPlace|InokOpen|FATAL|AndroidRuntime' | tail -200 > "$OUT/logcat_filtered.txt"
if [ -z "$RED" ]; then echo "ok: 1.0.26 device checks, $N + the voice" | tee "$OUT/result.txt"; else echo "RED:$RED" | tee "$OUT/result.txt"; exit 1; fi
