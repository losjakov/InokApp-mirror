#!/usr/bin/env bash
# emu_writes.sh - cloud_52 (A-270): are the person's writes kept by a REAL Android engine after a Scripture chapter was opened? The rows are
# read by a query from the app's own file (root image), never the screen alone.
#   bash scripts/emu_writes.sh <label> <lost|kept>      APP_ROOT = the tree whose qa APK is installed (default: this one)
#   lost = v1.0.24 (T0, RED expected): the plugin rolls a statement back while last_insert_rowid() is -1 (Database.java runSQL);
#   kept = the mended build.
# A: card 37 - the star and «Я тут був» on (rows 1 1). B: a chapter, a bookmark at verse 2, a scroll (the place is written), then the bookmark
# deleted, the star and the mark taken off -> force-stop -> start. C (the control): a fresh start, NO chapter, the same acts -> they stay done:
# so only the chapter makes the difference.
# Output: screens/emu-<label>/writes.txt + PNG; exit 1 when what was seen is not what $2 says.
set -u
LABEL="${1:?label}"; WANT="${2:?lost|kept}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$ROOT/screens/emu-$LABEL"; mkdir -p "$OUT"
APK="${APP_ROOT:-$ROOT}/android/app/build/outputs/apk/qa/app-qa.apk"
PKG=info.inok.app; NAV="$ROOT/scripts/emu_nav.mjs"; L="$OUT/writes.txt"; : > "$L"
say() { echo "$*" | tee -a "$L"; }
ev() { local o; o=$(node "$NAV" eval "$1" 2>>"$OUT/nav.txt") || true; o="${o%%$'\n'*}"; o="${o#eval: }"; printf '%s\n' "${o:-none}"; }
nav() { node "$NAV" "$@" >> "$OUT/nav.txt" 2>&1; }
shot() { adb exec-out screencap -p > "$OUT/$1.png" 2>/dev/null || true; }
fresh() { adb shell am force-stop "$PKG"; sleep 2; adb shell am start -n "$PKG/.MainActivity" > /dev/null; nav wait '[data-testid=tiles]' 90 || say "note: no home after 90 s"; sleep 3; }
sql() { python3 -I "$ROOT/scripts/db_read.py" "$OUT/u.db" "$1" 2>&1 | tr '\n' ' ' | sed 's/ $//'; }
# the file AND its write-ahead log: a commit may still live in the log only
pull() { rm -f "$OUT/u.db" "$OUT/u.db-wal"; adb exec-out cat "/data/data/$PKG/databases/inok_userSQLite.db" > "$OUT/u.db" 2>/dev/null
  if adb shell ls "/data/data/$PKG/databases/inok_userSQLite.db-wal" > /dev/null 2>&1; then adb exec-out cat "/data/data/$PKG/databases/inok_userSQLite.db-wal" > "$OUT/u.db-wal" 2>/dev/null; fi; }
# «bookmarks|star|mark|place rows (id < 0)»
rows() { pull; sql "select (select count(*) from bookmark) || '|' || (select count(*) from favourite where code = 37) || '|' || (select count(*) from visited where code = 37) || '|' || (select count(*) from reading where id < 0)"; }
TOP=".ion-page:not(.ion-page-hidden)"
mark() { ev "(document.querySelector('$TOP [data-testid=$1]')?.getAttribute('data-on')) || 'none'"; }
set_mark() { # <fav|visited> <1|0>: tapped only when it is not so already; read back
  local i; for i in 1 2 3; do [ "$(mark "$1")" = "$2" ] && return 0; [ "$i" = 1 ] && ev "(() => { const e = document.querySelector('$TOP [data-testid=$1]'); if (!e) return 'none'; e.click(); return 'tapped'; })()" >> "$OUT/nav.txt"; sleep 2; done
  say "note: $1 shows $(mark "$1"), wanted $2"; }
card() { nav go /monasteries/37; nav wait '[data-testid=visited]' 40 || say "note: card 37 did not open"; sleep 2; }
add_mark() { ev "(() => { const t = document.querySelector('$TOP [data-testid=rv-2]'); if (!t) return 'no verse'; t.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: 1, clientY: 1 })); return new Promise((ok) => setTimeout(() => { const b = document.querySelector('[data-testid=qpick-mark]'); if (!b) return ok('no menu'); b.click(); let k = 0; const w = () => { const d = document.querySelector('[data-testid=bm-new-top-done]'); const a = !d && document.querySelector('[data-testid=bm-add]'); if (a) { a.click(); return setTimeout(w, 400); } if (!d) return ++k > 24 ? ok('no sheet') : setTimeout(w, 250); d.click(); setTimeout(() => ok(document.querySelectorAll('$TOP [data-testid=bm-mark-2]').length + ' ribbon'), 2000); }; setTimeout(w, 250); }, 800)); })()"; }
# 1.0.24: the dots -> the action sheet's red button; 1.0.25: the dots -> the form's «Видалити закладку»
drop_mark() { nav go /more/bookmarks; nav wait '[data-testid=bm-dots]' 30 || say "note: no bookmark card"
  ev "(() => { const d = document.querySelector('$TOP [data-testid=bm-dots]'); if (!d) return 'no dots'; d.click(); return new Promise((ok) => { let k = 0; const w = () => { const b = document.querySelector('ion-action-sheet .action-sheet-destructive, [data-testid=bm-delete]'); if (!b) return ++k > 24 ? ok('no delete') : setTimeout(w, 250); b.click(); setTimeout(() => ok('deleted; toast ' + (document.querySelector('ion-toast') ? 'shown' : 'none') + '; cards ' + document.querySelectorAll('$TOP [data-testid=bm-card]').length), 2500); }; setTimeout(w, 400); }); })()"; }
cards() { nav go /more/bookmarks; nav wait '[data-testid=bm-page]' 30; sleep 2; ev "String(document.querySelectorAll('$TOP [data-testid=bm-card]').length)"; }

adb wait-for-device; adb root > /dev/null 2>&1 || true; sleep 2; adb wait-for-device
say "device: API $(adb shell getprop ro.build.version.sdk | tr -d '\r'), WebView $(adb shell dumpsys webviewupdate | grep -m1 'Current WebView package' | tr -d '\r' | sed 's/.*, //; s/)//')"
adb install -r "$APK" > "$OUT/install.txt" 2>&1 || { say "FAIL: install"; exit 1; }
say "app: $(adb shell dumpsys package "$PKG" | grep -m1 versionName | tr -d '\r ' ), expected writes: $WANT"
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS 2>/dev/null || true

adb shell am start -n "$PKG/.MainActivity" > /dev/null; nav wait '[data-testid=tiles]' 180 || { shot no_home; say "FAIL: no home"; exit 1; }
sleep 5
# A
card; set_mark fav 1; set_mark visited 1; sleep 1; A=$(rows); say "A  marks on, no chapter yet          bookmark|star|mark|place = $A"
# B
fresh; nav go /bible/mt/10; nav wait '[data-testid=rv-2]' 60 || say "note: the chapter did not open"; sleep 2
say "B  bookmark made: $(add_mark)"
ev "(() => { const c = document.querySelector('$TOP ion-content'); return c.scrollByPoint(0, 600, 300).then(() => 'scrolled'); })()" >> "$OUT/nav.txt"; sleep 3
B0=$(rows); say "B  after the chapter and a scroll      bookmark|star|mark|place = $B0; place rows: [$(sql 'select id, anchor, snap from reading where id < 0')]"; shot b_chapter
say "B  bookmark: $(drop_mark)"; shot b_deleted
card; set_mark fav 0; set_mark visited 0; shot b_card
B1=$(rows); say "B  after the acts                      bookmark|star|mark|place = $B1"
fresh; B2=$(rows); BC=$(cards); shot b_after_restart
say "B  after force-stop + start            bookmark|star|mark|place = $B2; cards on the screen $BC"
# C: the control - what is still there is taken off again in a launch that opened no chapter
if [ "$WANT" = lost ]; then
  fresh; say "C  bookmark: $(drop_mark)"; card; set_mark fav 0; set_mark visited 0
  fresh; C2=$(rows); say "C  no chapter in this launch, after force-stop bookmark|star|mark|place = $C2"
  if [ "$B2" = '1|1|1|0' ] && [ "${C2%|*}" = '0|0|0' ]; then V="RED as A-270 says: after a chapter every delete is lost and the place is never kept; without a chapter they hold"; rc=0
  else V="NOT as A-270 says (B $B2, C $C2)"; rc=1; fi
else
  if [ "$B2" = '0|0|0|1' ] && [ "$BC" = 0 ]; then V="ok: every write kept"; rc=0; else V="FAIL: B $B2, cards $BC"; rc=1; fi
fi
rm -f "$OUT/u.db" "$OUT/u.db-wal"
say "writes $V"; echo "$V" > "$OUT/result.txt"
exit "$rc"
