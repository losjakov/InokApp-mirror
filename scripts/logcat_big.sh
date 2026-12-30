#!/usr/bin/env bash
# the largest log ring this phone accepts, then its sizes. cloud_53: Android 7 refuses 64M without a word (its limit is a share of the memory) and
# keeps 256Kb - the analytics counts of the ring then went backwards (mirror run 52475990599, «A-36 the log ring rotated»).
for n in 64 32 16 8; do adb logcat -G ${n}M > /dev/null 2>&1; adb logcat -g 2>/dev/null | head -1 | grep -qE "buffer is ${n} ?M" && break; done
adb logcat -g
