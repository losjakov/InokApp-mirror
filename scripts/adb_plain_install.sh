#!/usr/bin/env bash
# Google's images of Android 7.1: `adb install` right after the boot waited for the old Play's app check until the limit (mirror run 52475990599, 240 s
# each) - the check off, and the callers install by a copied file (`--no-streaming`) instead of the stream.
adb shell "settings put global verifier_verify_adb_installs 0; settings put global package_verifier_enable 0"
