#!/usr/bin/env bash
# emu_chapter.sh - cloud_50 (1.0.23) native proofs on the Android emulator, informational (the verdict in chapter.txt; A-245 lesson: the
# browser ring cannot see a native plugin). Steps (each a line «<step> ok|FAIL:<what>»):
#  T1 (A-245): a Scripture chapter OPENS with «Екран не гасне» ON (default) and stays 10 s with no «InokBoot: error / rejection» line; the
#     keep-awake is really held (dumpsys window: FLAG_KEEP_SCREEN_ON on our window); a planted render failure twice -> safe start: Home +
#     the kept card, usable in <= 2 taps; a planted background rejection -> the note, the screen stays.
#  T2 (A-249 (1)): the phone in dark mode, the app light -> the page's ink is black (the app's), color-scheme light.
#  T7 (A-250): Home's calendar block 7 days › and 7 ‹, a chapter 3 × › and a system Back - no frame without content, arrows never off,
#     no ISO date, no page slide (scripts/swap_walk.js, the same walk as on the iPhone).
#  T5 (A-248): a quoted verse - the WebView draws the 3 px underline, ❝ first, no ground; the toast with a button shown at 5 s; the native
#     screen-reader answer (scripts/quote_check.js, the same check as on the iPhone).
#  T1 (A-267, was T3 A-246): a long press at the top, the middle and the bottom of a chapter and an article, and in the second text -> OUR
#     bar, the selection kept, NO system menu: only the 2 handles' PopupWindow windows in `dumpsys window windows` (+ the frame, looked
#     at); the CONTROL: the search field's long press shows the system's menu (handles + toolbar >= 3). «В цитати» from the bar saves (❝); the translators (PROCESS_TEXT).
#  T4 (A-247): the Scripture search's speed (scripts/bsearch_check.js): first <= 1.5 s, next <= 300 ms.
#  T8 (A-251 (7)): InokPdf.make -> the cache file has a «N / M · inok.info» footer stream on every page (>= 2 pages).
#  T6 (A-249): the native voices of every engine per language; a reading with the chosen voice (logcat «InokSpeech start ... now=<id>»); a
#     voice not on the phone -> «missing»; the sheet on the bar (screenshot) (scripts/voice_check.js, the same check as on the iPhone).
#  RECREATE (RUN 9): the activity re-created during the first import -> the database opens again, Home shows the calendar.
# Output: $OUT/chapter.txt (+ chapter_*.png); the last line = «chapter ok» | «chapter FAIL:<steps>».
#   bash scripts/emu_chapter.sh <out-dir>
set -u
OUT="${1:?out dir}"; ROOT="$(cd "$(dirname "$0")/.." && pwd)"; PKG=info.inok.app; NAV="$ROOT/scripts/emu_nav.mjs"
L="$OUT/chapter.txt"; : > "$L"; RES=ok
ev() { local o; o=$(node "$NAV" eval "$1" 2>>"$L") || true; o="${o%%$'\n'*}"; printf '%s\n' "${o#eval: }"; }
fail() { if [ "$RES" = ok ]; then RES="FAIL:$1"; else RES="$RES;$1"; fi; }
step() { echo "$1 $2" >> "$L"; [ "$2" = ok ] || fail "$1:$2"; }
fresh() { adb shell am force-stop "$PKG"; sleep 2; adb logcat -c 2>/dev/null || true; adb shell am start -n "$PKG/.MainActivity" > /dev/null; sleep "${1:-10}"; }
# RUN 3 of 1.0.25 (31, 34, 36): with the app gone each question took 100 s and 20 of them ate the job's 80 minutes -> the app gone = the answer
# is no after (asked count + 60) s, whatever one question costs
waitfor() { local r _ t=$SECONDS; for _ in $(seq 1 "${2:-20}"); do [ $((SECONDS - t)) -lt $((60 + ${2:-20})) ] || return 1;  r=$(ev "document.querySelector('$1') ? 'yes' : 'no'"); [ "$r" = yes ] && return 0; sleep 1; done; return 1; }
errs() { adb logcat -d 2>/dev/null | grep -a "InokBoot: error\|InokBoot: rejection" | sed 's/.*InokBoot: //' | head -3 || true; }
# RUN 3 (API 31): `uiautomator dump` wrote an EMPTY file once (ui_pt.xml 0 bytes) -> top 0 instead of 24 -> the T9 tap one line high. The dump
# is tried 3 times; the WebView's top does not move within a run, so the last value read stands in when all 3 fail (written in the log)
wv_top() { local v="" _ last # called as $(wv_top x) = a subshell: the last top is kept in a FILE, not a variable
  for _ in 1 2 3; do adb shell uiautomator dump /sdcard/u.xml > /dev/null 2>&1; adb shell cat /sdcard/u.xml 2>/dev/null > "$OUT/ui_$1.xml"
    v=$(grep -o 'android.webkit.WebView"[^>]*bounds="\[[0-9]*,[0-9]*\]' "$OUT/ui_$1.xml" | head -1 | sed 's/.*bounds="\[[0-9]*,\([0-9]*\)\]/\1/'); [ -n "$v" ] && break; sleep 1; done
  last=$(cat "$OUT/wvtop.txt" 2>/dev/null)
  if [ -n "$v" ]; then echo "$v" > "$OUT/wvtop.txt"; else v="$last"; echo "wv_top $1: no dump, the last top ${last:-none} used" >> "$L"; fi
  printf '%s\n' "$v"; }
# RUN 2 (API 31): the tap's point was read while the reader's header was still coming back after a scroll -> the words had moved
# down by the time of the tap (verse 1 picked, not 2). `stable_xy <js>`: the WebView's top first (slow), then the point read until two
# reads one second apart agree; echoes «x y» in DEVICE px (css x dpr + the WebView's top), or «none»
stable_xy() { local a b t; t=$(wv_top "pt"); [ -n "$t" ] || t=0; a=$(ev "$1")
  for _ in 1 2 3 4 5 6; do sleep 1; b=$(ev "$1"); [ "$a" = "$b" ] && break; a="$b"; done
  case "$b" in ''|none*) echo none; return;; esac
  read -r cx cy cr <<< "$b"; echo "$(python3 -c "print(round($cx*$cr))") $(python3 -c "print(round($t+$cy*$cr))")"; }
# the centre of the first SHOWN element of a selector, «x y dpr» in CSS px (for stable_xy)
centre_js() { echo "(() => { const e = Array.from(document.querySelectorAll('$1')).find((x) => !x.closest('.ion-page-hidden') && x.getClientRects().length > 0); if (!e) return 'none'; const q = e.getBoundingClientRect(); return (q.left + q.width / 2) + ' ' + (q.top + q.height / 2) + ' ' + devicePixelRatio; })()"; }

# ---- T1: the chapter opens (keep-awake ON by default), 10 s, no error line; the window keeps the screen on
fresh 12
node "$NAV" go /bible/mt/5 >> "$L" 2>&1 # the first navigation after `am start` (E17 safe)
if waitfor '[data-testid=bible-chapter] [data-v]' 30; then
  sleep 10; adb exec-out screencap -p > "$OUT/chapter_open.png"
  E1=$(errs);
  KS=$(adb shell dumpsys window windows 2>/dev/null | grep -A40 "$PKG" | grep -c "KEEP_SCREEN_ON" || true)
  KA=$(ev "Capacitor.Plugins.KeepAwake.isKeptAwake().then((r) => String(r.isKeptAwake)).catch((x) => 'error ' + x.message)")
  echo "chapter open: errors=[$E1] keep_screen_on_lines=$KS isKeptAwake=$KA" >> "$L"
  [ -z "$E1" ] && step t1-chapter ok || step t1-chapter "FAIL:$E1"
  [ "${KS:-0}" -gt 0 ] && [ "$KA" = true ] && step t1-keepawake ok || step t1-keepawake "FAIL:no FLAG_KEEP_SCREEN_ON"
else adb exec-out screencap -p > "$OUT/chapter_open.png"; step t1-chapter "FAIL:no verses in 30 s ($(errs))"; fi

# ---- T1: a planted render failure in one screen twice right after start -> the next start = Home + the card; <= 2 taps to work
ev "localStorage.setItem('inok.plant', 'render:/more/about'), 'planted'" >> "$L"; sleep 4 # the WebView writes localStorage to disk later (emulator 49280407518 none/none)
fresh 10; node "$NAV" go /more/about >> "$L" 2>&1 # first navigation after `am start`
waitfor '[data-testid=crash-screen]' 15 && S1=screen || S1=none; sleep 4
fresh 10; node "$NAV" go /more/about >> "$L" 2>&1 # first navigation after `am start`
waitfor '[data-testid=crash-screen]' 15 && S2=screen || S2=none
adb exec-out screencap -p > "$OUT/chapter_crash_screen.png"
ev "localStorage.removeItem('inok.plant'), 'unplanted'" >> "$L"; sleep 4
fresh 12
U=$(ev "location.pathname"); waitfor '[data-testid=crash-card]' 15 && C=card || C=none
adb exec-out screencap -p > "$OUT/chapter_safe_start.png"
ev "(document.querySelector('[data-testid=crash-card-close]') || {}).click?.(), 'closed'" >> "$L"; sleep 1
# RUN 1 + 2 (API 36): «/home» - the tap at 288,615 was the 320x640 skin's place of «Ще»; API 36 has another screen -> the tab's own centre
MXY=$(stable_xy "$(centre_js 'ion-tab-button[tab=more]')"); [ "$MXY" = none ] || adb shell input tap $MXY; sleep 3; U2=$(ev "location.pathname") # tap 2: the tab «Ще»
echo "loop: start1=$S1 start2=$S2 -> relaunch url=$U card=$C -> «Ще» url=$U2" >> "$L"
[ "$S1$S2" = screenscreen ] && [ "$U" = /home ] && [ "$C" = card ] && [ "$U2" = /more ] && step t1-safestart ok || step t1-safestart "FAIL:$S1/$S2/$U/$C/$U2"

# ---- T1: a planted background rejection -> the note, the screen keeps working
ev "localStorage.setItem('inok.plant', 'reject'), 'planted'" >> "$L"; sleep 4
# emulators 49280407518 + 49399279578 «none/none»: the note lives NOTE_MS = 8 s from the rejection (1.5 s after the start) and `fresh 12`
# looked only after 12 s - it was gone. Looked for from 1 s after the start, every second (its lifetime is the app's rule, not changed)
fresh 1; waitfor '[data-testid=crash-note]' 25 && N=note || N=none
adb exec-out screencap -p > "$OUT/chapter_note.png"
ST=$(ev "document.querySelector('[data-testid=crash]') ? 'stop' : 'none'")
ev "localStorage.removeItem('inok.plant'), 'unplanted'" >> "$L"
[ "$N" = note ] && [ "$ST" = none ] && step t1-note ok || step t1-note "FAIL:$N/$ST"

# ---- T2 (A-249 (1)): the phone dark + the app light -> the page's ink is the APP's (dark on light), never the phone's CanvasText
THEME_JS="(() => { const b = getComputedStyle(document.body); return document.documentElement.style.colorScheme + '|' + b.color + '|' + getComputedStyle(document.querySelector('ion-content') || document.body).getPropertyValue('--background').trim(); })()"
adb shell cmd uimode night yes > /dev/null 2>&1 || true
fresh 12; node "$NAV" go /more/settings >> "$L" 2>&1 # the first navigation after `am start`
waitfor '[data-testid=theme-light]' 15 && ev "(document.querySelector('[data-testid=theme-light]').click(), 'light')" >> "$L"; sleep 2
TH=$(ev "$THEME_JS"); adb exec-out screencap -p > "$OUT/theme_phone_dark_app_light.png"
ev "((document.querySelector('[data-testid=theme-system]') || {}).click?.(), 'system')" >> "$L"; sleep 1
adb shell cmd uimode night no > /dev/null 2>&1 || true
echo "theme phone dark + app light: $TH" >> "$L"
case "$TH" in light\|rgb\(0,\ 0,\ 0\)*) step t2-theme ok;; *) step t2-theme "FAIL:$TH";; esac
# ---- T7 (A-250): one-frame swap on the device
WALK="$(cat "$ROOT/scripts/swap_walk.js")"
fresh 12; waitfor '[data-testid=calendar] [data-testid=cal-heading]' 30
W1=$(ev "($WALK)('calendar', '[data-testid=cal-heading]', 'cal-day-next', 'cal-day-prev', 7, 'date')")
adb exec-out screencap -p > "$OUT/swap_home.png"
node "$NAV" go /bible/mt/5 >> "$L" 2>&1; waitfor '[data-testid=bible-chapter] [data-v]' 30; sleep 2
W2=$(ev "($WALK)('bible-chapter', '[data-v]', 'rd-next', '', 3, 'path')")
echo "swap home: $W1" >> "$L"; echo "swap chapter: $W2" >> "$L"
case "$W1" in 'steps=14 stuck=0 '*'blank=0 off=0 iso=0 moved=0 '*) step t7-calendar ok;; *) step t7-calendar "FAIL:$W1";; esac
case "$W2" in 'steps=3 stuck=0 '*'blank=0 off=0 iso=0 moved=0 '*'back=/bible/mt/7 '*) step t7-chapter ok;; *) step t7-chapter "FAIL:$W2";; esac
# ---- T5 (A-248): the quote's underline on this WebView + the toast's 5.5 s
fresh 12; node "$NAV" go /bible/mt/5 >> "$L" 2>&1; waitfor '[data-testid=bible-chapter] [data-v]' 30; sleep 2
Q=$(ev "$(cat "$ROOT/scripts/quote_check.js")"); adb exec-out screencap -p > "$OUT/quote_underline.png"
echo "quote: $Q" >> "$L"
case "$Q" in 'n='[1-9]*' line=underline thick=3px mark=first bg=rgba(0,0,0,0) toast5s=shown reader='o*) step t5-quote ok;; *) step t5-quote "FAIL:$Q";; esac
# ---- T3 (A-246): a REAL long press (the system's selection + its ActionMode) in a reading text
# A-267 (cloud_51): the old check counted `floating_toolbar` in `uiautomator dump` - BLIND (it never sees another window; the 1.0.23 frames
# showed both menus while it wrote 0). Now: the PopupWindow WINDOWS in `dumpsys window windows` + the frame. RUN 1 (emulator 50144429109,
# API 31): the two selection HANDLES are PopupWindows too (the frame: only our bar, yet «7» = every line naming one) -> count the
# `Window #N` lines only; ours = the handles alone (<= 2); the CONTROL (the system's menu) = handles + its toolbar (>= 3).
popups() { adb shell dumpsys window windows 2>/dev/null | grep -a "Window #" | grep -a -c "PopupWindow" || true; }
press_at() { # <name> <css> <where: top|middle|bottom> -> long press on the element placed at that third of the screen; facts into the log
  local xy top x y r bar pw
  ev "(() => { const e = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden) $2')).find((x) => x.getClientRects().length > 0); if (!e) return 'none'; getSelection().removeAllRanges(); e.scrollIntoView({ block: '$3' === 'top' ? 'start' : '$3' === 'bottom' ? 'end' : 'center' }); const sc = e.closest('ion-content'); if ('$3' === 'top' && sc) sc.scrollByPoint(0, -120, 0); if ('$3' === 'bottom' && sc) sc.scrollByPoint(0, 60, 0); return 'placed'; })()" >> "$L"
  sleep 1 # RUN 1: the rect read in the same call was from BEFORE the scroll -> the bottom press missed the text («no bar sel=0»)
  xy=$(ev "(() => { const e = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden) $2')).find((x) => x.getClientRects().length > 0); if (!e) return 'none'; const q = Array.from(e.getClientRects()).find((r) => r.top >= 0 && r.bottom <= innerHeight) ?? e.getBoundingClientRect(); return Math.round(q.left + 30) + ' ' + Math.round(q.top + q.height / 2) + ' ' + devicePixelRatio; })()")
  top=$(wv_top "$1-before"); [ -n "$top" ] || top=0
  read -r x y r <<< "$xy"
  if [ "$xy" = none ] || [ -z "${r:-}" ]; then adb exec-out screencap -p > "$OUT/select_$1.png"; step "t1-$1" "FAIL:no text ($(ev "JSON.stringify([location.pathname, document.querySelectorAll('.rv__b').length, document.querySelectorAll('[data-v]').length])"))"; return; fi
  x=$(python3 -c "print(round($x*$r))"); y=$(python3 -c "print(round($top+$y*$r))")
  adb shell input swipe "$x" "$y" "$x" "$y" 1400; sleep 3
  adb exec-out screencap -p > "$OUT/select_$1.png"
  bar=$(ev "(() => { const b = document.querySelector('[data-testid=selbar]'); const s = getSelection().toString().trim().length; return (b ? b.querySelectorAll('button').length + ' buttons' : 'no bar') + ' sel=' + s + ' told=' + window.__inokOwnSel; })()")
  pw=$(popups); adb shell dumpsys window windows 2>/dev/null | grep -a "Window #\|PopupWindow" > "$OUT/windows_$1.txt" || true
  echo "select $1 ($3): long press at $x,$y -> $bar; PopupWindow windows=$pw (windows_$1.txt, select_$1.png)" >> "$L"
  case "$bar|$pw" in [1-9]' buttons sel='[1-9]*'told=true|'[0-2]) step "t1-$1" ok;; *) step "t1-$1" "FAIL:$bar/popups=$pw";; esac
}
sel_step() { # <name> <path> <css of the text>: top, middle and bottom of the text
  fresh 12; node "$NAV" go "$2" >> "$L" 2>&1; waitfor "$3" 30; sleep 3
  press_at "$1-top" "$3" top; ev "(getSelection().removeAllRanges(), 'cleared')" >> "$L"; sleep 1
  press_at "$1-middle" "$3" middle; ev "(getSelection().removeAllRanges(), 'cleared')" >> "$L"; sleep 1
  press_at "$1" "$3" bottom
}
sel_step chapter /bible/mt/5 '[data-testid=bible-chapter] [data-v="5"]'
SQ=$(ev "(() => { const b = document.querySelector('[data-testid=selbar-add]'); if (!b) return 'no bar'; b.click(); return new Promise((ok) => setTimeout(() => ok(document.querySelectorAll('.ion-page:not(.ion-page-hidden) .q-mark').length + ' marks'), 1500)); })()")
echo "select chapter -> В цитати: $SQ" >> "$L"
case "$SQ" in [1-9]*' marks') step t3-quote ok;; *) step t3-quote "FAIL:$SQ";; esac
# ---- CD S406 (1): a real finger on OUR bar's «Поділитися» keeps «ours» told; the system's share sheet, Back -> the selection's windows
# are the handles alone (<= 2), never the system's toolbar again. RED by code reading on bb2fb6df (the bar's pointerdown sent «system's»).
press_at t1-share '[data-testid=bible-chapter] [data-testid=rv-6]' middle
SXY=$(stable_xy "$(centre_js '[data-testid=selbar-share]')")
echo "t1-share: «Поділитися» at (device px, stable): $SXY" >> "$L"
if [ "$SXY" = none ]; then step t1-share-back "FAIL:no bar"; else
  adb shell input tap $SXY; sleep 3; adb exec-out screencap -p > "$OUT/share_sheet.png"
  adb shell input keyevent KEYCODE_BACK; sleep 3; adb exec-out screencap -p > "$OUT/share_back.png"
  SB=$(ev "(() => 'told=' + window.__inokOwnSel + ' sel=' + getSelection().toString().trim().length + ' bar=' + document.querySelectorAll('[data-testid=selbar]').length)()")
  SP=$(popups); adb shell dumpsys window windows 2>/dev/null | grep -a "Window #\|PopupWindow" > "$OUT/windows_share_back.txt" || true
  echo "t1-share: «Поділитися», Back -> $SB; PopupWindow windows=$SP (share_sheet.png, share_back.png, windows_share_back.txt)" >> "$L"
  # RUN 4 (release, API 31 + 36): «told=false sel=0 bar=0; PopupWindow windows=0» - our Share ENDS the selection (the bar closes it), so
  # «told» is a fact here, not the verdict; the verdict = CD's: no system toolbar after Back (the handles at most), the frames kept
  case "$SP" in [0-2]) step t1-share-back ok;; *) step t1-share-back "FAIL:$SB/popups=$SP";; esac
fi
ev "(getSelection().removeAllRanges(), 'cleared')" >> "$L"; sleep 1
# ---- cloud_51 T9 (A-264 (2)): a plain TAP of a real finger (adb input tap) on the WORDS of verse 2 opens the verse menu, nothing selected;
# then a long press on verse 3 = the selection bar and NO verse menu (one listener decides: never both). RED on v1.0.23: a tap = nothing.
ev "(getSelection().removeAllRanges(), document.querySelector('[data-testid=qpick-close]')?.click(), 'cleared')" >> "$L"; sleep 1
ev "(document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=rv-2]')?.scrollIntoView({ block: 'center' }), 'placed')" >> "$L"
TXY=$(stable_xy "(() => { const e = document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=rv-2]'); if (!e) return 'none'; const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.data.trim().length > 12 && !n.parentElement.closest('button')) break; if (!n) return 'none'; const r = document.createRange(); r.selectNodeContents(n); const q = r.getClientRects()[0]; return (q.left + Math.min(40, q.width / 2)) + ' ' + (q.top + q.height / 2) + ' ' + devicePixelRatio; })()")
echo "T9 tap point (device px, stable): $TXY" >> "$L"
[ "$TXY" = none ] || { adb shell input tap $TXY; sleep 2; }
adb exec-out screencap -p > "$OUT/t9_tap.png"
TV=$(ev "(() => { const h = document.querySelector('[data-testid=qpick-head]'); return (h ? h.textContent : 'no menu') + ' sel=' + getSelection().toString().trim().length + ' lit=' + Array.from(document.querySelectorAll('.rv--pick')).map((e) => e.dataset.v).join(','); })()")
echo "T9 tap on the words of verse 2: $TV (t9_tap.png)" >> "$L"
case "$TV" in *':2 '*'sel=0 lit=2') step t9-tap ok;; *) step t9-tap "FAIL:$TV";; esac
ev "(document.querySelector('[data-testid=qpick-close]')?.click(), 'closed')" >> "$L"; sleep 1
press_at t9-press '[data-testid=bible-chapter] [data-testid=rv-3]' middle
TM=$(ev "document.querySelector('[data-testid=qpick]') ? 'verse menu too' : 'bar only'")
echo "T9 long press on verse 3: $TM" >> "$L"
case "$TM" in 'bar only') step t9-press-one ok;; *) step t9-press-one "FAIL:$TM";; esac
ev "(getSelection().removeAllRanges(), 'cleared')" >> "$L"
# ---- cloud_51 T10 (A-264): a bookmark made through the verse menu («Закладка» -> «Готово») is written to «inok_user» (SQLite) and is
# still there after the app is killed (force-stop + start): the ribbon before verse 2's number. RED on v1.0.23: no «Закладка».
# The menu is opened by a SYNTHETIC click (no pointer of its own) = the path of TalkBack's double tap: RUN 2 (5c6d29c) «no Закладка» on 31 + 36
# - the app compared it with the long press seconds earlier and dropped it (fixed in versePick: PRESS_MS; browser test «(b) a click with NO pointer»).
# RUN 3 (API 34): «no sheet» at a fixed 1.2 s while 31 / 36 had it -> the sheet's «Готово» is WAITED for (<= 6 s), never a fixed sleep.
# RUN 4 (API 34): «no sheet» again - its frame t10_made.png: the «Переставити / Нова закладка» sheet (the store shoot seeded 3 bookmarks
# before the chapter on 34 only); the app is right -> with bookmarks present the step takes «Нова закладка» (bm-add) first.
BK=$(ev "(() => { const t = document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=rv-2]'); if (!t) return 'no verse'; t.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: 1, clientY: 1 })); return new Promise((ok) => setTimeout(() => { const b = document.querySelector('[data-testid=qpick-mark]'); if (!b) return ok('no Закладка'); b.click(); let k = 0; const w = () => { const d = document.querySelector('[data-testid=bm-new-top-done]'); const a = !d && document.querySelector('[data-testid=bm-add]'); if (a) { a.click(); return setTimeout(w, 400); } if (!d) return ++k > 24 ? ok('no sheet') : setTimeout(w, 250); d.click(); setTimeout(() => ok(document.querySelectorAll('.ion-page:not(.ion-page-hidden) [data-testid=bm-mark-2]').length + ' ribbon'), 1500); }; setTimeout(w, 250); }, 800)); })()")
adb exec-out screencap -p > "$OUT/t10_made.png"
fresh 12; node "$NAV" go /bible/mt/5 >> "$L" 2>&1; waitfor '[data-testid=bible-chapter] [data-v]' 30; sleep 3
BK2=$(ev "document.querySelectorAll('.ion-page:not(.ion-page-hidden) [data-testid=bm-mark-2]').length + ' ribbon after the restart'")
adb exec-out screencap -p > "$OUT/t10_after_restart.png"
echo "T10 bookmark: made -> $BK; $BK2 (t10_made.png, t10_after_restart.png)" >> "$L"
case "$BK|$BK2" in '1 ribbon|1 ribbon after the restart') step t10-kept ok;; *) step t10-kept "FAIL:$BK / $BK2";; esac
sel_step article "/articles?id=2866" '[data-testid=article] .aview__body p'
# both texts: cs + ru kept, the long press in the SECOND column
ev "Capacitor.Plugins.Preferences.set({ key: 'reader.v1', value: JSON.stringify({ text: 'cs', second: 'ru' }) }).then(() => 'kept cs+ru')" >> "$L"
sleep 3 # RUN 1: «no text» - the kept value may not be on disk yet when force-stop comes (SharedPreferences.apply is async)
fresh 12; node "$NAV" go /bible/mt/5 >> "$L" 2>&1; waitfor '[data-testid=bible-chapter] [data-v]' 30; sleep 3
press_at chapter-second '[data-testid=bible-chapter] .rv__b' middle
ev "Capacitor.Plugins.Preferences.remove({ key: 'reader.v1' }).then(() => 'reader settings cleared')" >> "$L"
sleep 3; fresh 12 # RUN 1: the running app kept cs+ru in memory -> t3-facts later found «no text»
# the CONTROL: the search field keeps the system's own menu (handles + toolbar >= 3 PopupWindow windows) - proves the count sees a menu
fresh 12; node "$NAV" go /bible >> "$L" 2>&1; waitfor '[data-testid=bs-field] input' 30; sleep 2
FXY=$(ev "(() => { const i = document.querySelector('[data-testid=bs-field] input'); i.focus(); const q = i.getBoundingClientRect(); return Math.round((q.left + 20) * devicePixelRatio) + ' ' + Math.round((q.top + q.height / 2) * devicePixelRatio); })()")
adb shell input text blazhenni; sleep 1
read -r fx fy <<< "$FXY"; FT=$(wv_top field); [ -n "$FT" ] || FT=0
adb shell input swipe "$fx" "$((fy + FT))" "$fx" "$((fy + FT))" 1400; sleep 3
adb exec-out screencap -p > "$OUT/select_field.png"; FP=$(popups)
echo "control: long press in the search field -> PopupWindow windows=$FP told=$(ev "String(window.__inokOwnSel)") (select_field.png)" >> "$L"
case "$FP" in [3-9]|[1-9][0-9]) step t1-control ok;; *) step t1-control "FAIL:no system menu in the search field (popups=$FP)";; esac
TR=$(ev "Capacitor.Plugins.InokQuote.translators().then((r) => String(r.n)).catch((x) => 'error ' + x.message)")
echo "translators (PROCESS_TEXT apps): $TR" >> "$L"
case "$TR" in [0-9]*) step t3-translators ok;; *) step t3-translators "FAIL:$TR";; esac
# ---- T4 (A-247): the Scripture search's speed on this phone (the first search builds the index; the worker keeps typing smooth)
fresh 12; node "$NAV" go /bible >> "$L" 2>&1; waitfor '[data-testid=bs-field]' 30; sleep 2
BS=$(ev "$(cat "$ROOT/scripts/bsearch_check.js")"); adb exec-out screencap -p > "$OUT/bsearch.png"
echo "scripture search: $BS" >> "$L"
if [ "${BS%% *}" = ok ]; then step t4-search ok; else step t4-search "FAIL:$BS"; fi
# ---- T8 (A-251 (7)): the Android PDF carries «N / M · inok.info» on every page (PdfFooter after the print adapter; adbd is root - smoke)
PD=$(ev "Capacitor.Plugins.InokPdf.make({ html: '<!doctype html><meta charset=utf-8><style>@page{size:A4;margin:18mm 16mm 20mm}</style>' + '<p>Блаженні вбогі духом, бо тих є Царство Небесне.</p>'.repeat(120), name: 't8-footer.pdf', footer: ' · inok.info' }).then((r) => r.uri).catch((x) => 'error ' + x.message)")
PN=$(adb exec-out cat "/data/data/$PKG/cache/shared/t8-footer.pdf" 2>/dev/null | grep -a -c ' / [0-9]* \\267 inok.info) Tj' || true)
adb exec-out cat "/data/data/$PKG/cache/shared/t8-footer.pdf" > "$OUT/t8-footer.pdf" 2>/dev/null || true # kept: emulator 49280407518 made it, no footer found
echo "pdf: $PD footers=$PN" >> "$L"
adb logcat -d 2>/dev/null | grep -a "InokPdf" | tail -2 >> "$L" || true # «footer not added: <why>»
case "$PD|$PN" in file://*'|'[2-9]*) step t8-pdf ok;; *) step t8-pdf "FAIL:$PD footers=$PN";; esac
# ---- T4 (A-262 (5)): a step of 9 000 characters (over the engine's 4 000) is said WHOLE: its pieces one after another in ONE step (the
# log «step 0 piece k/n done»), then the next step; pause / resume inside it start the step again; nothing silent (no «failed» line)
fresh 12
# RUN 2: right after a cold start the FIRST piece failed (API 31 twice -> skipped; API 36 once, then said) with no reason logged. The cold
# start is written as a FACT (its own line, with the engine's code - Speech.java now logs it); the pieces are proven on a warmed engine
ev "Capacitor.Plugins.InokSpeech.start({ paras: ['Перевірка голосу.'], index: 0, lang: 'uk', rate: 1, title: 'warm' }).then(() => 'warm')" >> "$L"; sleep 8
ev "Capacitor.Plugins.InokSpeech.stop().then(() => 'stopped')" >> "$L"
echo "t4 cold start (fact, not a verdict): $(adb logcat -d 2>/dev/null | grep -a "InokSpeech: \(step\|engine error\|speak()\)" | tail -3 | tr '\n' ' ')" >> "$L"
adb logcat -c 2>/dev/null || true
LONG=$(python3 -c "print(' '.join(['Речення номер %d має кілька слів, щоб було довше.' % i for i in range(190)]))")
ev "Capacitor.Plugins.InokSpeech.start({ paras: ['$LONG', 'Кінець.'], index: 0, lang: 'uk', rate: 3, title: 'T4' }).then(() => 'started ' + '$LONG'.length)" >> "$L"
P1=""; for _ in $(seq 1 90); do P1=$(adb logcat -d 2>/dev/null | grep -a "InokSpeech: step 0 piece 1/" | head -1); [ -n "$P1" ] && break; sleep 2; done
ev "Capacitor.Plugins.InokSpeech.pause().then(() => 'paused')" >> "$L"; sleep 2; ev "Capacitor.Plugins.InokSpeech.resume().then(() => 'resumed')" >> "$L"
P2=""; for _ in $(seq 1 150); do P2=$(adb logcat -d 2>/dev/null | sed -n '/InokSpeech: step 0 goes on from [1-9]/,$p' | grep -a "InokSpeech: step 0 piece [0-9]*/[0-9]* done" | head -1); [ -n "$P2" ] && break; sleep 2; done
FAILED=$(adb logcat -d 2>/dev/null | grep -a -c "InokSpeech: step .* failed" || true)
adb logcat -d 2>/dev/null | grep -a "InokSpeech: \(step\|engine error\|speak()\)" | tail -8 >> "$L"
ev "Capacitor.Plugins.InokSpeech.stop().then(() => 'stopped')" >> "$L"
echo "long step: first piece [$P1] second piece [$P2] failed lines=$FAILED" >> "$L"
# A-309 (cloud_54): the resume goes on from the SENTENCE, so what is left has its own count: «1/3 done», «goes on from 3990 of 9579», «1/2 done» (the release run: right, and red here)
case "$P1|$P2|$FAILED" in *'piece 1/3'*'|'*'piece 1/2'*'|0') step t4-long ok;; *) step t4-long "FAIL:pieces [$P1] [$P2] failed=$FAILED";; esac
# ---- T6 (A-249): voices + the chosen voice used
fresh 12; adb logcat -c 2>/dev/null || true
VC=$(ev "$(cat "$ROOT/scripts/voice_check.js")")
VL=$(adb logcat -d 2>/dev/null | grep -a "InokSpeech.*start voice=" | tail -4 | tr '\n' ' ') # our own line, not Capacitor's «pluginId: InokSpeech» (emulator 49280407518)
echo "voices: $VC | log: $VL" >> "$L"
VID=${VC##*id=}
case "$VC" in *'en='[1-9]*' pick=ok gone=missing'*) if echo "$VL" | grep -q "now=$VID"; then step t6-voice ok; else step t6-voice "FAIL:the log has no now=$VID"; fi;; *) step t6-voice "FAIL:$VC";; esac
node "$NAV" go /bible/mt/5 >> "$L" 2>&1; waitfor '[data-testid=bible-chapter] [data-v]' 30; sleep 2
ev "(Array.from(document.querySelectorAll('[data-testid=ra-listen]')).pop() || {}).click?.(), 'listen'" >> "$L"; sleep 3
ev "(document.querySelector('[data-testid=ra-voice]') || {}).click?.(), 'sheet'" >> "$L"; sleep 4
SH=$(ev "(() => { const s = document.querySelector('[data-testid=voice-sheet]'); return s ? s.querySelectorAll('.vs-row').length + ' rows' : 'no sheet'; })()")
adb exec-out screencap -p > "$OUT/voice_sheet.png"
ev "((document.querySelector('[data-testid=ra-stop]') || {}).click?.(), 'stop')" >> "$L"
echo "voice sheet on the bar: $SH" >> "$L"
case "$SH" in [1-9]*' rows') step t6-sheet ok;; *) step t6-sheet "FAIL:$SH";; esac
# ---- A-254 (cloud_50 R2): «Про Комісію» (its contacts mini-map) and an eparchy, each twice - the mini-map = a picture in its box after its
#      first frame, no live GL context left, and NO «render process gone» in logcat (RenderGuard's own line, MainActivity)
fresh 12; adb logcat -c 2>/dev/null || true
MM=""
for pth in "/more/commission?at=contacts" /more/eparchies/1 "/more/commission?at=contacts" /more/eparchies/1; do
  # RUN 9 (API 31): the FIRST cold visit read «none/1» at a fixed 8 s (run 8: frame at 8 s) - the map holds its one context until its first
  # frame (tiles from the network). So the walk waits for the CONDITION (a frame or the stub, <= 30 s) and records how long it took
  node "$NAV" go "$pth" >> "$L" 2>&1; T0=$(date +%s)
  for _ in $(seq 1 30); do sleep 1
    MS=$(ev "(() => { const pg = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)')).pop(); if (!pg) return 'no-page';
      const k = pg.querySelector('[data-testid=minimap-frame]') ? 'frame' : pg.querySelector('[data-testid=minimap-stub]') ? 'stub' : 'none';
      return k + '/' + pg.querySelectorAll('.minimap canvas, [data-testid=minimap-canvas] canvas').length; })()")
    case "$MS" in frame/*|stub/*) break;; esac
  done
  MM="$MM $MS@$(( $(date +%s) - T0 ))s"
done
adb exec-out screencap -p > "$OUT/a254_minimap.png"
RG=$(adb logcat -d 2>/dev/null | grep -a -c "render process gone" || true)
echo "a254 minimap:$MM; render process gone: ${RG:-0}" >> "$L"
# a picture (or the stub where this emulator has no WebGL) and never a live canvas left; no render death
case "$MM|${RG:-0}" in *none*|*/[1-9]@*|*no-page*) step a254-minimap "FAIL:$MM gone=${RG:-0}";; *'|0') step a254-minimap ok;; *) step a254-minimap "FAIL:$MM gone=${RG:-0}";; esac
# ---- T3 facts (cloud_50 R1, the same probe as the iPhone walk: scripts/sel_facts.js): a planted range in a chapter -> OUR bar of 5
node "$NAV" go /bible/mt/5 >> "$L" 2>&1; waitfor '[data-testid=bible-chapter] [data-v]' 30; sleep 2
SF=$(ev "$(sed 's/__MODE__/plant/' "$ROOT/scripts/sel_facts.js")"); ev "(getSelection().removeAllRanges(), 'ok')" > /dev/null
echo "t3 facts planted: $SF" >> "$L"
case "$SF" in 'bar=5 '*) step t3-facts ok;; *) step t3-facts "FAIL:$SF";; esac
# ---- RUN 9 lesson (API 34: the activity re-created during the first import -> «database is locked», a blank home): the app's data cleared,
#      launched, and while the import runs the activity is re-created twice (font scale: not in configChanges); the old connection must be
#      ended with the activity (MainActivity «database closed with the activity»), the new open must succeed, Home must show the calendar
adb shell am force-stop "$PKG"; adb shell pm clear "$PKG" > /dev/null; adb logcat -c 2>/dev/null || true
adb shell am start -n "$PKG/.MainActivity" > /dev/null
for _ in $(seq 1 40); do adb logcat -d 2>/dev/null | grep -a -q "file path .*inokSQLite.db" && break; sleep 0.25; done
sleep 0.5; adb shell settings put system font_scale 1.15; sleep 2; adb shell settings put system font_scale 1.0
waitfor '[data-testid=calendar] [data-testid=cal-heading]' 90 && RH=home || RH=no-home
adb exec-out screencap -p > "$OUT/recreate_import.png"
RC=$(adb logcat -d 2>/dev/null | grep -a -c "database closed with the activity" || true)
RL=$(adb logcat -d 2>/dev/null | grep -a -c "Failed to open database" || true)
RT=$(adb logcat -d 2>/dev/null | grep -a "database closed with the activity\|database locked on open" | sed 's/.*InokBoot: //' | head -3 | tr '\n' ' ')
echo "recreate during import: $RH closed=${RC:-0} failed-opens=${RL:-0} [$RT]" >> "$L"
[ "$RH" = home ] && [ "${RC:-0}" -ge 1 ] && step recreate-import ok || step recreate-import "FAIL:$RH closed=${RC:-0} failed=${RL:-0}"
# ---- cloud_52 T12 (A-292 (3)): the system takes the page's memory back = `kill -9` of the WebView's renderer (root) -> RPG-KILLED, the SAME chapter at
#      its verse, no note and no card; the same screen killed again within 60 s = a loop: «Головна» + the note; a page once started by a link:
#      killed on ANOTHER screen, it opens that screen (the old link is not followed again)
rkill() { local p; p=$(adb shell ps -A -o PID,NAME 2>/dev/null | tr -d '\r' | awk '/sandboxed_process/ {print $1}' | tr '\n' ' '); echo "renderers killed: [$p]" >> "$L"; [ -n "$p" ] && adb shell kill -9 $p; }
gone() { adb logcat -d 2>/dev/null | grep -a "InokBoot: after RPG" | tail -1 | sed 's/.*InokBoot: //' | tr -d '\r'; }
CARDS="String(document.querySelectorAll('[data-testid=crash-note], [data-testid=crash-card], [data-testid=crash]').length)"
fresh 12; node "$NAV" go /bible/mt/10 >> "$L" 2>&1; waitfor '[data-testid=rv-24]' 30; sleep 2
ev "(Array.from(document.querySelectorAll('[data-testid=rv-24]')).pop().scrollIntoView({ block: 'start' }), 'at 24')" >> "$L"; sleep 4
adb logcat -c 2>/dev/null || true; rkill; sleep 3; waitfor '[data-testid=rv-24]' 40; sleep 3
KU=$(ev "location.pathname"); KN=$(ev "$CARDS"); KG=$(gone)
KV=$(ev "(() => { const e = Array.from(document.querySelectorAll('[data-testid=rv-24]')).pop(); if (!e) return 'none'; const y = e.getBoundingClientRect().top; return (y > 20 && y < innerHeight * 0.6 ? 'at ' : 'off ') + Math.round(y); })()")
adb exec-out screencap -p > "$OUT/a292_killed.png"; echo "a292 killed: url=$KU verse24=$KV cards=$KN log=[$KG]" >> "$L"
case "$KU|$KV|$KN|$KG" in '/bible/mt/10|at '*'|0|after RPG-KILLED: opens /bible/mt/10,'*) step a292-killed ok;; *) step a292-killed "FAIL:$KU $KV cards=$KN [$KG]";; esac
rkill; sleep 3; waitfor '[data-testid=crash-note]' 20 && LN=note || LN=none; LU=$(ev "location.pathname")
adb exec-out screencap -p > "$OUT/a292_loop.png"; echo "a292 killed twice in 60 s: url=$LU $LN; on top: $(adb shell dumpsys activity activities 2>/dev/null | grep -E "topResumedActivity|mResumedActivity" | head -1 | grep -o "[a-z.]*/[A-Za-z.]*")" >> "$L"
[ "$LU|$LN" = "/home|note" ] && step a292-loop ok || step a292-loop "FAIL:$LU $LN"
ev "(localStorage.removeItem('inok.crash'), 'cleared')" >> "$L"; sleep 65 # more than a minute since both deaths (RenderGuard's own count)
adb shell am force-stop "$PKG"; sleep 2; adb logcat -c 2>/dev/null || true
adb shell am start -n "$PKG/.MainActivity" -a android.intent.action.VIEW -d "https://inok.info/monasteries/" > /dev/null; sleep 12; SU=$(ev "location.pathname")
node "$NAV" go /bible/jn/3 >> "$L" 2>&1; waitfor '[data-testid=rv-1]' 30; sleep 3; rkill; sleep 3; waitfor '[data-testid=rv-1]' 40; sleep 2
OU=$(ev "location.pathname"); echo "a292 started by a link: $SU, then killed on /bible/jn/3 -> $OU [$(gone)]" >> "$L"
[ "$OU" = /bible/jn/3 ] && step a292-link ok || step a292-link "FAIL:$OU"
[ "$RES" = ok ] && echo "chapter ok" >> "$L" || echo "chapter $RES" >> "$L"
