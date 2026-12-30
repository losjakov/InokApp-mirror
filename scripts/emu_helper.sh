#!/usr/bin/env bash
# emu_helper.sh - cloud_54 T0: builds scripts/emu_helper (the stand's own app: a foreign sound, a maps app for waze.com/ul, a network place)
# WITHOUT Gradle - aapt2 + javac + d8 + apksigner of the SDK - and installs it.   bash scripts/emu_helper.sh <out dir>
# -> <out>/helper.txt, its last line «helper ok» | «helper FAIL:<step>»; exit 1 on a failure (the caller says what it leaves unproven).
set -u
OUT="${1:?out dir}"; ROOT="$(cd "$(dirname "$0")/.." && pwd)"; S="$ROOT/scripts/emu_helper"; L="$OUT/helper.txt"; : > "$L"; T=$(mktemp -d)
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"; J="$SDK/platforms/android-36/android.jar"; BT="$SDK/build-tools/36.0.0"
step() { local n="$1"; shift; "$@" >> "$L" 2>&1 || { echo "helper FAIL:$n" | tee -a "$L"; rm -rf "$T"; exit 1; }; }
mkdir -p "$T/c" "$T/d"
step aapt2 "$BT/aapt2" link -I "$J" --manifest "$S/AndroidManifest.xml" -o "$T/h.apk"
step javac javac --release 11 -cp "$J" -d "$T/c" "$S"/src/info/inok/helper/*.java
step jar jar cf "$T/c.jar" -C "$T/c" .
step d8 "$BT/d8" --lib "$J" --min-api 26 --output "$T/d" "$T/c.jar"
step dex python3 -I -c 'import sys, zipfile; zipfile.ZipFile(sys.argv[1], "a").write(sys.argv[2], "classes.dex")' "$T/h.apk" "$T/d/classes.dex"
step zipalign "$BT/zipalign" -f 4 "$T/h.apk" "$T/a.apk"
step keytool keytool -genkeypair -keystore "$T/k" -storepass android -keypass android -alias h -keyalg RSA -validity 9 -dname CN=stand
step apksigner "$BT/apksigner" sign --ks "$T/k" --ks-pass pass:android --out "$T/s.apk" "$T/a.apk"
step install adb install -r -g "$T/s.apk"
rm -rf "$T"; echo "helper ok" | tee -a "$L"
