#!/usr/bin/env bash
# webview_now.sh - THE web engine the phone gives an app now, one line in the words of `dumpsys webviewupdate`:
#   Current WebView package (name, version): (<package>, <version>)
# cloud_53: Android 7 has no such dump (mirror run 52461890134: an empty answer read as «no engine») - there the service itself is asked:
# IWebViewUpdateService.getCurrentWebViewPackageName (call 6), its parcel decoded, and the version from the package manager.
set -u
l=$(adb shell dumpsys webviewupdate 2>/dev/null | tr -d '\r' | grep -m1 'Current WebView package'); [ -z "$l" ] || { echo "${l#"${l%%[![:space:]]*}"}"; exit 0; }
p=$(adb shell service call webviewupdate 6 2>/dev/null | python3 -I -c '
import re, struct, sys
t = re.sub(r"\x27[^\n]*\x27", "", sys.stdin.read())
w = [int(x, 16) for x in re.findall(r"(?<![0-9a-fx])[0-9a-f]{8}(?![0-9a-f:])", t)]
print(struct.pack(f"<{len(w) - 2}I", *w[2:]).decode("utf-16-le", "ignore")[:w[1]] if len(w) > 2 and w[0] == 0 and w[1] < 200 else "")')
[ -n "$p" ] || { echo "no engine named"; exit 1; }
v=$(adb shell dumpsys package "$p" 2>/dev/null | tr -d '\r' | grep -m1 versionName | sed 's/.*versionName=//; s/ .*//')
echo "Current WebView package (name, version): ($p, ${v:-0.0})"
