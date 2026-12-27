#!/usr/bin/env bash
# emu_frames.sh - cloud_52 T13a (A-291, FRAMES §3b): the Google Play frames in a job of their own: installs, imports, shoots, nothing else.
#   bash scripts/emu_frames.sh <label> <store|extra>     (emulator.yml, tags `store` / `extra`, API 34 google_apis = a voice for the article frame)
# store = the three upload sets; extra = the Android frames for the site (store/site_extra, /app/versions/). The shooting = scripts/emu_store.sh.
# Output: screens/emu-<label>/store/…, result.txt; exit 1 when the set is not whole or a frame has a fault line.
set -u
LABEL="${1:?label}"; WHICH="${2:?store|extra}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$ROOT/screens/emu-$LABEL"; mkdir -p "$OUT"
APK="$ROOT/android/app/build/outputs/apk/qa/app-qa.apk"; PKG=info.inok.app; NAV="$ROOT/scripts/emu_nav.mjs"
fail() { echo "FAIL: $1" | tee "$OUT/result.txt"; adb logcat -d 2>/dev/null | grep -iE "InokBoot|chromium|AndroidRuntime|FATAL" | tail -n 200 > "$OUT/logcat_filtered.txt" || true; exit 1; }
adb wait-for-device; adb root > /dev/null 2>&1 || true; sleep 2; adb wait-for-device
adb install -r "$APK" > "$OUT/install.txt" 2>&1 || fail "install"
for p in POST_NOTIFICATIONS ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION; do adb shell pm grant "$PKG" "android.permission.$p" 2>/dev/null || true; done
adb shell dumpsys webviewupdate 2>/dev/null | grep -m1 'Current WebView package' | tr -d '\r' | sed -E 's/.*, ([0-9]+)\..*/webview_major=\1/' > "$OUT/webview.txt" || true
adb shell am start -n "$PKG/.MainActivity" > /dev/null
node "$NAV" wait '[data-testid=tiles]' 180 > "$OUT/nav.txt" 2>&1 || fail "no home after 180 s"
# the live export and the lists asked by «Головна» itself (its own flags), before the first frame
node "$NAV" wait '.home__list:has([data-testid="home-new-block"][data-fetched="1"])' 120 >> "$OUT/nav.txt" 2>&1 || echo "note: the home lists not asked after 120 s" >> "$OUT/nav.txt"
bash "$ROOT/scripts/emu_store.sh" "$OUT" "$WHICH"
adb logcat -d 2>/dev/null | grep -iE "InokBoot|AndroidRuntime|FATAL" | tail -n 200 > "$OUT/logcat_filtered.txt" || true
V="$(grep -E '^store screenshots: ' "$OUT/store/sizes.txt" 2>/dev/null | sed 's/ (rules:.*//')"
case "$V" in *PASS*) echo "ok: $WHICH frames, $V" | tee "$OUT/result.txt";; *) fail "$WHICH frames, ${V:-no verdict}; first: $(grep -m1 '^shoot: ' "$OUT/store/sizes.txt" 2>/dev/null | cut -c1-200)";; esac
