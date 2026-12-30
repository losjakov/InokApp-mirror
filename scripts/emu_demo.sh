# shellcheck shell=bash
# emu_demo.sh - THE clean status bar of a picture on the Android emulator (SystemUI demo mode); sourced by emu_store.sh and emu_1026.sh
demo() { adb shell am broadcast -a com.android.systemui.demo -e command "$@" >/dev/null 2>&1 || true; }
demo_all() { # D58: re-applied after every size / density change and before every shot
  demo enter; demo clock -e hhmm 1000; demo battery -e level 100 -e plugged false -e powersave false
  # N8 (REVIEW cloud_22): API 34 drew the mobile signal hollow (no data) even at level 4 - Google wants it full OR absent: no mobile icon at all
  demo network -e wifi show -e level 4 -e fully true; demo network -e mobile hide
  demo network -e airplane hide -e nosim hide -e carriernetworkchange hide
  demo notifications -e visible false
  demo status -e volume hide -e bluetooth hide -e location hide -e alarm hide -e zen hide -e sync hide -e tty hide -e eri hide -e mute hide -e speakerphone hide -e managed_profile hide
}
