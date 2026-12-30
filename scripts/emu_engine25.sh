#!/usr/bin/env bash
# emu_engine25.sh - cloud_53 (A-305, SPEC §3): a web engine >= our floor on the THROW-AWAY Android 7.1 emulator. The stock image carries a
# WebView far below 89 and nothing can update it; the engine = Bromite's x64 SystemWebView 108 (a third party's build: it lives only inside
# this emulator, its sha256 pinned here, never in the repository, an artifact or the app).
#   bash scripts/emu_engine25.sh <out dir>          -> <out>/engine.txt; exit 1 = the system does not name the engine
# How: the APK is installed as an ordinary package; the system's own list of WebView packages (framework-res.apk) gets its name in place of
# the stock one (scripts/webview_provider.py) and is laid over the original by a bind mount - /system itself is not written; the framework
# starts again and reads it. A signature check does not apply: the image is `userdebug` (ro.debuggable=1).
set -u
OUT="${1:?out dir}"; ROOT="$(cd "$(dirname "$0")/.." && pwd)"; mkdir -p "$OUT"; R="$OUT/engine.txt"; : > "$R"
PKG=org.bromite.webview
URL=https://github.com/bromite/bromite/releases/download/108.0.5359.156/x64_SystemWebView.apk
SHA=990e1c052eeca7380496f1ec81843d002402346dffddf60368fa77c888ac10e5
T="${RUNNER_TEMP:-$(mktemp -d)}/engine"; mkdir -p "$T"
FR=/system/framework/framework-res.apk; TMP=/data/local/tmp/framework-res.apk
say() { echo "$*" | tee -a "$R"; }
current() { bash "$ROOT/scripts/webview_now.sh"; }
settled() { local _; for _ in $(seq 1 30); do adb shell pm list packages 2>/dev/null | grep -q webview && return 0; sleep 3; done; return 1; } # the package manager answers
booted() { local _; for _ in $(seq 1 100); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && adb shell pm path android > /dev/null 2>&1 && return 0; sleep 3; done; return 1; }

say "stock: $(current)"
current | grep -q "$PKG" && { say "engine: already there"; exit 0; }
[ -s "$T/engine.apk" ] || bash "$ROOT/scripts/ci_step.sh" "engine apk" net -- curl -fsSL --retry 3 --retry-all-errors -o "$T/engine.apk" "$URL" || { say "FAIL download"; exit 1; }
echo "$SHA  $T/engine.apk" | sha256sum -c - > /dev/null || { say "FAIL sha256: $(sha256sum "$T/engine.apk" | cut -d' ' -f1)"; exit 1; }
adb root > /dev/null 2>&1; sleep 3; adb wait-for-device; settled
adb pull "$FR" "$T/fr.apk" > /dev/null || { say "FAIL pull"; exit 1; }
python3 -I "$ROOT/scripts/webview_provider.py" "$T/fr.apk" "$T/fr2.apk" "$PKG" 2>&1 | tee -a "$R"; [ "${PIPESTATUS[0]}" = 0 ] || exit 1
bash "$ROOT/scripts/adb_plain_install.sh"
for _ in 1 2; do I=$(adb install --no-streaming -r "$T/engine.apk" 2>&1 | tail -1); say "install: $I"; [ "$I" = Success ] && break; sleep 10; done
adb push "$T/fr2.apk" "$TMP" > /dev/null || { say "FAIL push"; exit 1; }
adb shell "setenforce 0; touch -r $FR $TMP; chown 0:0 $TMP; chmod 644 $TMP; chcon u:object_r:system_file:s0 $TMP; mount -o bind $TMP $FR; ls -lZ $FR; grep framework-res /proc/mounts" 2>&1 | tr -d '\r' | tee -a "$R"
# the image's own backup transport is not on its list of allowed ones («No transports available», run 52492685180): allowed here for emu_backup.sh
adb shell "mount -o rw,remount /system; mkdir -p /system/etc/sysconfig; chmod 755 /system/etc/sysconfig; echo '<config><backup-transport-whitelisted-service service=\"android/com.android.internal.backup.LocalTransportService\" /></config>' > /system/etc/sysconfig/inok_backup.xml; chmod 644 /system/etc/sysconfig/inok_backup.xml; ls -l /system/etc/sysconfig" 2>&1 | tr -d '\r' | tee -a "$R"
adb shell "setprop sys.boot_completed 0; stop; sleep 3; start"; sleep 10; adb wait-for-device
booted || say "the framework did not say boot_completed in 5 min"
adb shell setenforce 1; sleep 5   # the app under test runs under the image's own SELinux policy again
# the google_apis image offers Chrome (69) BEFORE its WebView: the list alone is not enough, the choice is made (as in the developer settings)
# ... and a «fallback» package (the WebView's row) is switched off by Android 7 while Chrome is there: both kept, or Chrome off (run 52481205949)
adb shell "cmd webviewupdate enable-redundant-packages; pm enable $PKG" 2>&1 | tr -d '\r' | tail -1 | tee -a "$R"
say "the choice: $(adb shell cmd webviewupdate set-webview-implementation "$PKG" 2>&1 | tr -d '\r' | head -1)"
current | grep -q "$PKG" || { say "Chrome off: $(adb shell pm disable-user com.android.chrome 2>&1 | tr -d '\r' | tail -1)"; sleep 5; say "the choice: $(adb shell cmd webviewupdate set-webview-implementation "$PKG" 2>&1 | tr -d '\r' | head -1)"; }
say "the phone's list: $(adb shell service call webviewupdate 5 2>/dev/null | grep -oE "'[^']*'" | tr -d "'\n" | tr -d '.' | head -c 900)"
adb shell input keyevent 82 > /dev/null 2>&1; adb shell settings put global window_animation_scale 0; adb shell settings put global transition_animation_scale 0; adb shell settings put global animator_duration_scale 0
current | grep -q "$PKG" || { say "FAIL the system does not name $PKG: $(current)"; exit 1; }
say "engine: $(current)"
