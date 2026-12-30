#!/usr/bin/env bash
# emu_crashes.sh <out dir> - every crash of OUR app since the emulator was made, whatever cleared the log meanwhile: the system's own store
# (DropBox). cloud_53: the app closed twice in a walk whose log was gone (mirror run 52481205949) - seen only on a screenshot.
# -> <out>/crashes.txt, prints «<n>[: the first causes]»
set -u
O="${1:?out dir}/crashes.txt"
for t in data_app_crash data_app_native_crash SYSTEM_TOMBSTONE; do adb shell dumpsys dropbox --print "$t" 2>/dev/null | tr -d '\r'; done | python3 -I -c '
import re, sys
for e in re.split(r"\n={10,}\n", sys.stdin.read()):
    if re.search(r"(Process: |>>> )info\.inok\.app\b", e): print(e.strip()[:3000] + "\n==========")' > "$O"
n=$(grep -c '^==========$' "$O"); w=$(grep -aoE '^(java|kotlin|android|info|com)[a-zA-Z.]*(Error|Exception)[^\[]{0,80}|signal [0-9]+ \([A-Z]+\)' "$O" | sort | uniq -c | sort -rn | head -3 | tr -s ' ' | tr '\n' ';')
echo "$n${w:+:$w}"
