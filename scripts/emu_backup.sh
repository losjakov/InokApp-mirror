#!/usr/bin/env bash
# emu_backup.sh - cloud_49 (A-232 (1), SPEC T1) on the emulator (root image): the person's own data in «inok_user», the system backup takes
# ONLY it + the settings, under 25 MB, and gives it back.
# (1) a fresh start, card 37 (the first navigation after a start = `go`, E17): the star and «Я тут був» turned on, read back from the page;
# (2) the app's REAL files (`ls -la` of its folders) -> scripts/backup_rules.py check: every name the rules include is on the device;
#     the own rows are in inok_userSQLite.db and the own tables are gone from inokSQLite.db (the move of 1.0.22);
# (3) `bmgr backupnow` on the LocalTransport -> the backup's size (< 25 MB) and its file list (only included files - backup_rules.py tar);
# (4) `pm clear` + `bmgr restore` -> the star and the mark back in the file AND on the card.
# Output: $OUT/backup.txt (+ backup_files.txt, backup_list.txt, backup_*.png); the last line = «backup ok ...» | «backup FAIL:<what> ...».
#   bash scripts/emu_backup.sh <out-dir>
set -u
OUT="${1:?out dir}"; ROOT="$(cd "$(dirname "$0")/.." && pwd)"; PKG=info.inok.app; NAV="$ROOT/scripts/emu_nav.mjs"
L="$OUT/backup.txt"; : > "$L"; RES=ok; LIMIT=$((25 * 1024 * 1024))
TRANSPORT=com.android.localtransport/.LocalTransport
# the LocalTransport keeps a full backup as <its data dir>/<set>/_full/<package> - the folder differs by Android version: FOUND, never typed
full_file() { adb shell "find /data/data/com.android.localtransport /data/cache/backup /data/user/0/com.android.localtransport -path '*_full*' -name $PKG -type f 2>/dev/null" | tr -d '\r' | head -1; }
fail() { [ "$RES" = ok ] && RES="FAIL:$1" || RES="$RES,$1"; echo "FAIL $1" >> "$L"; }
ev() { local o; o=$(node "$NAV" eval "$1" 2>>"$L") || true; o="${o%%$'\n'*}"; printf '%s\n' "${o#eval: }"; }
appcat() { adb exec-out cat "/data/data/$PKG/$1" > "$2" 2>/dev/null && [ "$(head -c 15 "$2" 2>/dev/null)" = "SQLite format 3" ]; }
rows() { python3 -I "$ROOT/scripts/db_read.py" "$1" "select count(*) from favourite where code = 37; select count(*) from visited where code = 37" 2>/dev/null | tr '\n' ' '; }
# the toggle on the page on top: its data-on («1» / «0»), or «none»
mark() { ev "(() => { const e = Array.from(document.querySelectorAll('[data-testid=$1]')).find((x) => !x.closest('.ion-page-hidden') && x.getClientRects().length > 0); return e ? e.getAttribute('data-on') : 'none'; })()"; }
tapmark() { ev "(() => { const e = Array.from(document.querySelectorAll('[data-testid=$1]')).find((x) => !x.closest('.ion-page-hidden') && x.getClientRects().length > 0); if (!e) return 'none'; e.click(); return 'tapped'; })()" >> "$L"; }
card37() {
  adb shell am force-stop "$PKG"; adb shell am start -n "$PKG/.MainActivity" > /dev/null; sleep 8
  # cloud_49 RUN 1 (API 34): after `pm clear` + restore the first start rebuilds the directory DB - a `go` before the start route has run is
  # replaced by «Головна» (E17's cause). Wait for «Головна» first, then go + wait, at most 3 times.
  node "$NAV" wait '[data-testid=tiles]' >> "$L" 2>&1 || true
  for _ in 1 2 3; do
    node "$NAV" go /monasteries/37 >> "$L" 2>&1
    if node "$NAV" wait '[data-testid=visited]' >> "$L" 2>&1; then break; fi
    sleep 5
  done
  sleep 2
}

# (1) the star and the mark
card37
[ "$(mark fav)" = 1 ] || tapmark fav
[ "$(mark visited)" = 1 ] || tapmark visited
sleep 3; F=$(mark fav); V=$(mark visited); echo "card 37 before: fav=$F visited=$V" >> "$L"
adb exec-out screencap -p > "$OUT/backup_card_before.png"
{ [ "$F" = 1 ] && [ "$V" = 1 ]; } || fail "marks-not-set(fav=$F,visited=$V)"

# (2) the real files vs the rules; the own rows in the own file
{ for d in databases shared_prefs files no_backup cache app_webview; do echo "== $d"; adb shell ls -la "/data/data/$PKG/$d" 2>/dev/null; done; } > "$OUT/backup_files.txt"
python3 -I "$ROOT/scripts/backup_rules.py" check "$OUT/backup_files.txt" >> "$L" 2>&1 || fail rules-vs-device
ALL_KB=$(adb shell du -sk "/data/data/$PKG" 2>/dev/null | awk '{print $1}'); echo "app data on the device (what 1.0.21's rule-less backup would try): ${ALL_KB:-?} KB" >> "$L"
if appcat databases/inok_userSQLite.db "$OUT/inok_user.db"; then
  U=$(rows "$OUT/inok_user.db"); echo "inok_user rows (fav 37, visited 37): $U" >> "$L"; [ "$U" = "1 1 " ] || fail "own-rows($U)"
else fail no-inok_user-file; fi
if appcat databases/inokSQLite.db "$OUT/inok_main.db"; then
  M=$(python3 -I "$ROOT/scripts/db_read.py" "$OUT/inok_main.db" "select group_concat(name) from sqlite_master where type = 'table' and name in ('favourite','visited','saved_article','reading','article_rating','comment_hidden')" 2>/dev/null)
  echo "own tables left in inok: ${M:-none}" >> "$L"; [ -z "$M" ] || fail "own-tables-in-inok($M)"
  rm -f "$OUT/inok_main.db"
fi

# (3) the backup now
adb shell bmgr enable true >> "$L" 2>&1
adb shell bmgr list transports >> "$L" 2>&1
adb shell bmgr transport "$TRANSPORT" >> "$L" 2>&1
adb shell bmgr backupnow "$PKG" > "$OUT/backup_now.txt" 2>&1; tail -3 "$OUT/backup_now.txt" >> "$L"
grep -qi 'success' "$OUT/backup_now.txt" || fail backupnow
FULL=$(full_file); echo "backup file: ${FULL:-not found}" >> "$L"
SIZE=0; [ -n "$FULL" ] && SIZE=$(adb shell stat -c %s "$FULL" 2>/dev/null | tr -d '\r'); SIZE=${SIZE:-0}
echo "backup size: $SIZE bytes (limit $LIMIT)" >> "$L"
[ "$SIZE" -gt 0 ] && [ "$SIZE" -lt "$LIMIT" ] || fail "size($SIZE)"
if [ -n "$FULL" ] && adb exec-out cat "$FULL" > "$OUT/backup.tar" 2>/dev/null && [ -s "$OUT/backup.tar" ]; then
  python3 -I "$ROOT/scripts/backup_rules.py" tar "$OUT/backup.tar" > "$OUT/backup_list.txt" 2>&1; T=$?
  [ "$T" = 0 ] || [ "$T" = 3 ] || fail backup-holds-more
  tail -1 "$OUT/backup_list.txt" >> "$L"; rm -f "$OUT/backup.tar"
else echo "backup file not readable at $FULL" >> "$L"; fi

# (4) a wiped app gets it back
adb shell bmgr list sets > "$OUT/backup_sets.txt" 2>&1
TOKEN=$(tr -d '\r' < "$OUT/backup_sets.txt" | awk -F' : ' 'NF > 1 { gsub(/ /, "", $1); print $1; exit }')
echo "restore set: ${TOKEN:-none}" >> "$L"
adb shell am force-stop "$PKG"; adb shell pm clear "$PKG" > /dev/null
if [ -n "$TOKEN" ]; then adb shell bmgr restore "$TOKEN" "$PKG" >> "$L" 2>&1; else fail no-restore-set; fi
sleep 5
if appcat databases/inok_userSQLite.db "$OUT/inok_user_restored.db"; then
  R=$(rows "$OUT/inok_user_restored.db"); echo "restored rows (fav 37, visited 37): $R" >> "$L"; [ "$R" = "1 1 " ] || fail "restored-rows($R)"
else fail no-restored-file; fi
card37
F2=$(mark fav); V2=$(mark visited); echo "card 37 after the restore: fav=$F2 visited=$V2" >> "$L"
adb exec-out screencap -p > "$OUT/backup_card_after.png"
{ [ "$F2" = 1 ] && [ "$V2" = 1 ]; } || fail "card-after-restore(fav=$F2,visited=$V2)"
rm -f "$OUT/inok_user.db" "$OUT/inok_user_restored.db"
echo "backup $RES size=${SIZE}b app_data=${ALL_KB:-?}KB" >> "$L"
