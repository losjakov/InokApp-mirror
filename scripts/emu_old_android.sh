#!/usr/bin/env bash
# emu_old_android.sh - cloud_53, cloud_54 (A-316): the instrumented tests (android/app/src/androidTest, PlaceTwiceTest) on the
# connected device, each test in its OWN process start: a missing class kills the process, and one run for all would hide every later test.
#   bash scripts/emu_old_android.sh <out dir>    -> <out>/instrumented.txt: «<test> ok|FAIL <the first cause>»; last line «instrumented n/m»
set -u
OUT="${1:?out dir}"; ROOT="$(cd "$(dirname "$0")/.." && pwd)"; PKG=info.inok.app; L="$OUT/instrumented.txt"; : > "$L"
B="$ROOT/android/app/build/outputs/apk"; T="$ROOT/android/app/src/androidTest/java/info/inok/app/PlaceTwiceTest.java"
adb install -r "$B/debug/app-debug.apk" > /dev/null || { echo "instrumented FAIL: debug APK" | tee -a "$L"; exit 1; }
adb install -r "$B/androidTest/debug/app-debug-androidTest.apk" > /dev/null || { echo "instrumented FAIL: test APK" | tee -a "$L"; exit 1; }
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null
n=0; ok=0
for t in $(grep -oE '@Test public void [a-zA-Z]+' "$T" | awk '{print $4}'); do
  n=$((n + 1)); adb logcat -c 2>/dev/null
  r=$(timeout 200 adb shell am instrument -w -r -e class "info.inok.app.PlaceTwiceTest#$t" "$PKG.test/androidx.test.runner.AndroidJUnitRunner" 2>&1 < /dev/null | tr -d '\r')
  note=$(adb logcat -d -s InokPlace:I 2>/dev/null | grep -a 'InokPlace' | tail -1 | sed 's/.*InokPlace *: //' | tr -d '\r')
  if echo "$r" | grep -q 'OK (1 test)'; then ok=$((ok + 1)); echo "$t ok $note" | tee -a "$L"
  else echo "$t FAIL $( { echo "$r"; adb logcat -d -s AndroidRuntime:E 2>/dev/null; } | grep -aoE '(java|kotlin|android)[a-zA-Z.]*\.[A-Za-z]*(Error|Exception)[^|]*|shortMsg=.*' | sort -u | head -3 | tr '\n' ' ' | tr -d '\r')" | tee -a "$L"; fi
done
echo "instrumented $ok/$n" | tee -a "$L"
[ "$ok" = "$n" ]
