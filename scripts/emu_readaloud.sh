#!/usr/bin/env bash
# emu_readaloud.sh - cloud_49 read aloud on the emulator (A-222, A-225, A-229, A-231 (1)), INFORMATIONAL (the browser ring gates the player):
# (1) T14/T15: the voices the image has; a publication (else the English chapter when the image has no Ukrainian voice) -> «Слухати» -> the
#     foreground mediaPlayback service + the MediaSession «playing» + the notification on the channel «read_aloud»;
# (2) the screen locked -> still playing; the notification's pause / play / next (media keys of the session) work; unlocked -> stopped;
# (3) T17: the whole walk recorded by `screenrecord` (<= 55 s) -> readaloud/t17_play_fgs.mp4 (an ARTIFACT for CD, never published);
# (4) T16: the TEST recordings of scripts/tts_1022_inputs.json through the app's own engine (InokSpeech.record) -> readaloud/*.wav +
#     the engine / voice line of each (CD gives them to the owner; nothing is published, nothing enters the app).
# Output: $OUT/readaloud.txt; its last line = «readaloud ok ...» | «readaloud FAIL:<what> ...».   bash scripts/emu_readaloud.sh <out-dir>
# cloud_54 (A-308, reports/next_version/READ_ALOUD_BACKGROUND.md §6): `... <out-dir> bg` = the SAME opening, then P1 - P5, P7 with the screen off
# (about 11 minutes, scripts/emu_1026.sh calls it; the stand's helper app gives the foreign sound) -> $OUT/readaloud_bg.txt, «P<n> ok|RED [facts]»
set -u
OUT="${1:?out dir}"; MODE="${2:-}"; ROOT="$(cd "$(dirname "$0")/.." && pwd)"; PKG=info.inok.app; NAV="$ROOT/scripts/emu_nav.mjs"
L="$OUT/readaloud${MODE:+_$MODE}.txt"; : > "$L"; D="$OUT/readaloud"; mkdir -p "$D"; RES=ok
ev() { local o; o=$(node "$NAV" eval "$1" 2>>"$L") || true; o="${o%%$'\n'*}"; printf '%s\n' "${o#eval: }"; }
centre() { ev "(() => { const e = Array.from(document.querySelectorAll('$1')).find((x) => !x.closest('.ion-page-hidden') && x.getClientRects().length > 0); if (!e) return 'none';
  e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); const d = devicePixelRatio; return Math.round((r.left + r.width / 2) * d) + ' ' + Math.round((r.top + r.height / 2) * d); })()"; }
# the session's PlaybackState (3 = playing, 2 = paused, 1 = stopped), the service in the foreground, the notification's channel
# (Android 13+ writes the word too: «state=PLAYING(3)» - the rings of 34 and 36 read «none» since cloud_49, RUN 2 of cloud_54 found it)
session() { local r s; r=$(adb shell dumpsys media_session 2>/dev/null | tr -d '\r' | grep -A40 "package=$PKG")
  s=$(echo "$r" | grep -m1 -oE 'state=PlaybackState \{state=([A-Z_]+\()?[0-9]+' | grep -oE '[0-9]+$'); [ -n "$s" ] || echo "$r" > "$D/session_unread.txt"; echo "${s:-none}"; }
fgs() { adb shell dumpsys activity services "$PKG/.ReadAloudService" 2>/dev/null | grep -m1 -oE 'isForeground=[a-z]+' || echo 'isForeground=none'; }
chan() { adb shell dumpsys notification --noredact 2>/dev/null | grep -c "mId='read_aloud'" || true; }
bar() { ev "(() => { const b = document.querySelector('[data-testid=ra-bar]'); return b ? b.dataset.state + '#' + b.dataset.index : 'no bar'; })()"; }
state() { echo "$1: session=$(session) $(fgs) channel=$(chan) bar=$(bar)" | tee -a "$L"; }

echo "engines: $(adb shell pm list packages 2>/dev/null | grep -iE 'tts|speech|pico' | tr -d '\r' | tr '\n' ' ') default=$(adb shell settings get secure tts_default_synth 2>/dev/null | tr -d '\r')" >> "$L"
adb shell am start -n "$PKG/.MainActivity" > /dev/null; sleep 6
V_UK=$(ev "Capacitor.Plugins.InokSpeech.hasVoice({ lang: 'uk' }).then((r) => String(r.ok))"); V_EN=$(ev "Capacitor.Plugins.InokSpeech.hasVoice({ lang: 'en' }).then((r) => String(r.ok))")
echo "voices: uk=$V_UK en=$V_EN" >> "$L"

REC=
if [ "$MODE" != bg ]; then
  adb shell rm -f /sdcard/t17.mp4 > /dev/null 2>&1
  adb shell screenrecord --time-limit 55 /sdcard/t17.mp4 > /dev/null 2>&1 & REC=$!
  sleep 1
fi
open_text() {
  if [ "$V_UK" = true ]; then
    # the publication opened as a person does (E5 / E7 in emu_select.sh): «Публікації» -> its first row
    node "$NAV" go /articles >> "$L" 2>&1; sleep 4
    ev "(() => { const r = Array.from(document.querySelectorAll('[data-testid^=arow-]')).find((x) => !x.closest('.ion-page-hidden') && x.getClientRects().length > 0); if (!r) return 'no row'; r.click(); return 'tapped ' + r.dataset.testid; })()" >> "$L"
    WHAT=publication
  else
    node "$NAV" go '/bible/mt/5?lang=en' >> "$L" 2>&1; WHAT="chapter en (no uk voice on this image)"
  fi
  # a question over the page (the soft one, once per install) takes the tap: answered with its last button, «Ні, дякую»
  sleep 4; ev "(() => { const b = Array.from(document.querySelectorAll('ion-alert button.alert-button')).pop(); if (!b) return 'no question over the page'; b.click(); return 'answered: ' + b.textContent.trim(); })()" >> "$L"; sleep 1
  xy=none; for _ in 1 2 3 4 5 6 7 8 9 10; do sleep 2; xy=$(centre '[data-testid=ra-listen]'); [ "$xy" != none ] && [ -n "$xy" ] && break; done
  echo "opened: $WHAT; «Слухати» at: $xy" >> "$L"
}
open_text

if [ "$MODE" = bg ]; then
  N=0; RED=""
  judge() { N=$((N + 1)); if [ "$2" = 1 ]; then echo "$1 ok [$3]"; else echo "$1 RED [$3]"; fi | tee -a "$L"; [ "$2" = 1 ] || RED="$RED $1"; }
  # the step = the session's own `position` (ReadAloudService writes the index there). The release run: with the screen off the PAGE is not drawn after some
  # minutes, its «3#11» stood still while the voice read steps 11 - 17 (`tts_speak_success` of each) - P3 and P4 were red on the page's number
  # E-20: the same line goes on with «buffered position=0» - the FIRST number only (tests/unit/emuReadaloud.test.ts runs this function on the system's own lines)
  idx() { local i; i=$(adb shell dumpsys media_session 2>/dev/null | tr -d '\r' | grep -A40 "package=$PKG" | grep -m1 'state=PlaybackState' | grep -oE 'position=[0-9]+' | head -1 | cut -d= -f2); echo "${i:--1}"; }
  page() { local b; b=$(bar); case "$b" in *'#'*) echo "${b##*#}";; *) echo -1;; esac; }
  screen() { adb shell dumpsys power 2>/dev/null | tr -d '\r' | grep -m1 -oE 'mWakefulness=[A-Za-z]+' | cut -d= -f2; }
  # the locks that keep the phone awake now: «<ours>/<the audio system's>» (P7)
  locks() { adb shell dumpsys power 2>/dev/null | tr -d '\r' | awk '/^Wake Locks:/{f=1;next} f&&/^$/{exit} f' | grep PARTIAL_WAKE_LOCK > "$D/locks.now"; echo "$(grep -c "$PKG" "$D/locks.now")/$(grep -ciE 'audio' "$D/locks.now")"; }
  dark() { [ "$(screen)" = Awake ] && { adb shell input keyevent 26; sleep 3; }; }
  pid() { adb shell pidof "$PKG" | tr -d '\r'; }
  focused() { adb shell dumpsys audio 2>/dev/null | tr -d '\r' | awk '/Audio Focus stack entries/{f=1;next} f&&/^ *$/{exit} f' | tail -1 | grep -oE 'pack: [^ ]+|gain: [A-Z_]+' | tr '\n' ' '; }
  # `am broadcast` answers only when the receiver is done, i.e. AFTER the sound (RUN 2): in the background, or nothing is ever «during» it
  sound() { adb shell am broadcast -f 32 -n info.inok.helper/.ActReceiver --es act focus --ei ms "$1" > /dev/null 2>&1 & }
  # the person's button. RUN 2, RUN 3 (and the ring of v1.0.25) on API 31: the shell's command answers with its usage. Three ways in turn, the app's
  # own line «media key N» tells whether one came (the state cannot: in P5 the voice is paused already): the command, the key, the plugin's own call
  keys() { adb logcat -d -s InokSpeech:I 2>/dev/null | grep -ac 'media key'; }
  key() { local n o; n=$(keys)
    o=$(adb shell cmd media_session dispatch "$1" 2>&1 | tr -d '\r' | head -1); sleep 1.5; [ "$(keys)" -gt "$n" ] && return
    # RUN 4, API 31: an injected key with the screen off goes to the window that has no focus = «ANR», the system killed the app (a real headset's key does not)
    [ "$(screen)" = Awake ] && adb shell input keyevent "$([ "$1" = play ] && echo 126 || echo 127)"; sleep 1.5; [ "$(keys)" -gt "$n" ] && { echo "   $1: by the key; the command said «$o»" >> "$L"; return; }
    o="$o; $(ev "Capacitor.Plugins.InokSpeech.$([ "$1" = play ] && echo resume || echo pause)().then(() => 'called')")"; sleep 1.5
    echo "   $1: neither command nor key reached the app; «$o» -> session=$(session); $(adb shell dumpsys media_session 2>/dev/null | tr -d '\r' | grep -iE 'media button session|global priority' | head -2 | tr '\n' ' ')" >> "$L"; }
  # the app gone (RUN 3: closed at P2 on 34, died 15 s after P5 on 31): the system's word on it, then opened anew - the later steps are measured all the same
  again() {
    adb shell input keyevent 224; adb shell wm dismiss-keyguard > /dev/null 2>&1; adb shell am force-stop "$PKG"; sleep 2; adb shell am start -n "$PKG/.MainActivity" > /dev/null; node "$NAV" wait '[data-testid=tiles]' 90 >> "$L" 2>&1; sleep 4
    open_text; ev "(() => { const b = Array.from(document.querySelectorAll('[data-testid=ra-listen]')).find((e) => e.getClientRects().length > 0); if (!b) return 'no «Слухати»'; b.click(); return 'read anew'; })()" >> "$L"; sleep 8; A=$(pid); }
  alive() { [ "$(pid)" = "$A" ] && [ "$(session)" != none ] && return
    [ "$(pid)" != "$A" ] || { echo "   the text is read to its end (session none, the same process): opened anew" >> "$L"; again; return; }
    { echo "   the app's process: was $A, now «$(pid)», session=$(session); the system's word:"; adb shell dumpsys activity exit-info "$PKG" 2>/dev/null | tr -d '\r' | grep -E 'timestamp|process=|reason=|description|importance' | head -12; adb logcat -d -b events 2>/dev/null | grep -aE 'am_anr|am_kill|am_crash' | grep -a "$PKG" | tail -3; } >> "$L"
    RED="$RED app-gone"
    adb logcat -d -b all 2>/dev/null | tail -4000 > "$D/bg_gone_$N.txt"
    again; }
  # playing again and going on: up to 90 s for the next step from index $1 (a paragraph may be long) -> «<session> <index>»
  going() { local i=-1 _; for _ in $(seq 1 18); do sleep 5; i=$(idx); [ "$i" -gt "$1" ] && break; done; echo "$(session) $i"; }
  playing_now() { [ "$(session)" = 3 ] || { key play; sleep 4; }; }
  if [ "$xy" = none ] || [ -z "$xy" ]; then echo "readaloud bg FAIL:no «Слухати» ($WHAT)" | tee -a "$L"; exit 1; fi
  adb shell svc power stayon false; adb logcat -c 2>/dev/null
  # shellcheck disable=SC2086
  adb shell input tap $xy; sleep 8; state "playing"
  # RUN 1 of cloud_54: a red here without a fact - now the screen, a question over the page and a frame are named
  [ "$(session)" = 3 ] || echo "facts: screen=$(screen) over the page: $(ev "Array.from(document.querySelectorAll('ion-alert, ion-toast, ion-modal.show-modal')).map((e) => e.tagName + ' ' + e.textContent.slice(0, 60)).join(' | ') || 'nothing'")" | tee -a "$L"
  [ "$(session)" = 3 ] || { adb exec-out screencap -p > "$D/bg_not_playing.png"; echo "readaloud bg FAIL:not playing" | tee -a "$L"; exit 1; }
  A=$(pid)
  # P1 + P7: the screen off by the button, 3 minutes
  adb shell input keyevent 26; sleep 4; I0=$(idx); LK=""; HELD=1; echo "P1 begins: screen=$(screen) index=$I0" >> "$L"
  for _ in $(seq 1 22); do sleep 8; k=$(locks); LK="$LK $k"; [ "$k" = 0/0 ] && HELD=0; done
  I1=$(idx); S=$(session); F=$(fgs); judge P1 "$([ "$I1" -gt "$I0" ] && [ "$S" = 3 ] && [ "$F" = isForeground=true ] && [ "$(pid)" = "$A" ] && echo 1)" "screen=$(screen) index $I0 -> $I1 in 3 min, session=$S $F"
  judge P7-while-playing "$HELD" "locks ours/audio every 8 s:$LK"
  # P2 (a): a real notification with a sound, by the shell
  dark; I0=$(idx); adb shell "cmd notification post -S bigtext -t Test inok54 'a message with a sound'" > /dev/null 2>&1
  W=""; for _ in 1 2 3 4 5 6; do W="$W|$(focused)"; sleep 0.4; done; sleep 9; R=$(going "$I0")
  judge P2-message "$(set -- $R; [ "$1" = 3 ] && [ "$2" -gt "$I0" ] && [ "$(pid)" = "$A" ] && echo 1)" "focus seen:$W; after: session, index = $R from $I0"
  # P2 (b): the focus itself, 3 s, by the stand's helper
  dark; I0=$(idx); sound 3000; sleep 1.5; W="$(focused) session=$(session)"; sleep 8; R=$(going "$I0")
  judge P2-focus "$(set -- $R; [ "$1" = 3 ] && [ "$2" -gt "$I0" ] && [ "$(pid)" = "$A" ] && echo 1)" "while it sounded: $W; after: session, index = $R from $I0; the app's process $([ "$(pid)" = "$A" ] && echo same || echo ANOTHER)"
  adb logcat -d 2>/dev/null | grep -aE 'InokSpeech|InokHelper|InokReadAloud|ForegroundServiceStart|FATAL|AndroidRuntime' | tail -40 >> "$L"
  # P5: the person pauses while the foreign sound lasts - the end of the sound must not start the voice
  alive; playing_now; dark; sound 8000; sleep 2.5; key pause; sleep 1; W=$(session); sleep 10; S=$(session)
  adb logcat -d 2>/dev/null | grep -aE 'InokSpeech|InokHelper' | tail -12 >> "$L"
  judge P5 "$([ "$S" = 2 ] && echo 1)" "paused by the person during the sound: session=$W; 5 s after the sound: session=$S (2 = paused)"
  # P7: nothing of ours holds the phone 5 s after a pause
  [ "$S" = 2 ] || { key pause; sleep 6; }
  k=$(locks); judge P7-after-pause "$([ "${k%%/*}" = 0 ] && echo 1)" "locks ours/audio $k"
  # P3: Doze, 2 minutes
  alive; [ "$(idx)" -lt 10 ] || { echo "   step $(idx): too near the end for 2 minutes of Doze, the text opened anew" >> "$L"; again; }
  alive; playing_now; dark; I0=$(idx); adb shell "dumpsys battery unplug; dumpsys deviceidle force-idle" 2>&1 | tr -d '\r' | tail -1 >> "$L"
  sleep 120; I1=$(idx); [ "$I1" -gt "$I0" ] || { R=$(going "$I0"); I1="${R##* }"; } # a paragraph of 1222 letters lasts longer than the 2 minutes (RUN 4, 34)
  S=$(session); adb shell "dumpsys deviceidle unforce; dumpsys battery reset" > /dev/null 2>&1
  judge P3 "$([ "$I1" -gt "$I0" ] && [ "$S" = 3 ] && echo 1)" "Doze 2 min: index $I0 -> $I1, session=$S"
  # P8: the page is not drawn in the dark; the screen on again = it stands where the voice is (the lit paragraph, «До місця читання»)
  adb shell input keyevent 224; adb shell wm dismiss-keyguard > /dev/null 2>&1; sleep 4
  I0=$(idx); I1=$(page); judge P8-page "$([ "$I0" = "$I1" ] || { sleep 3; [ "$(idx)" = "$(page)" ]; } && echo 1)" "the screen on again: the voice at step $I0, the page at $I1"
  # P4: the engine killed in mid-paragraph: either it reads on from there, or it says «paused» - never a run through the text
  alive; playing_now; dark; E=$(adb shell settings get secure tts_default_synth | tr -d '\r'); [ "$E" = null ] && E=com.google.android.tts
  I0=$(idx); adb shell am force-stop "$E"; W=""; for _ in 1 2 3 4 5 6; do sleep 4; W="$W $(session)#$(idx)"; done
  # RUN 2: «3#11» six times = the player says «playing», nobody speaks: green only when it says «paused» or the next steps come (the longest paragraph = 2 min)
  R=""; [ "$(session)" = 2 ] || R=$(going "$I0") ; [ "$(session)" = 2 ] || [ "${R##* }" -gt "$I0" ] || R=$(going "$I0"); I1=$(idx); S=$(session)
  judge P4 "$({ [ "$S" = 2 ] || { [ "$S" = 3 ] && [ "$I1" -gt "$I0" ] && [ $((I1 - I0)) -le 4 ]; } || { [ "$S" = none ] && adb logcat -d 2>/dev/null | grep -aq 'InokSpeech.*opened again'; }; } && [ "$(pid)" = "$A" ] && echo 1)" "$E stopped at $I0: session#index every 4 s:$W; up to 3 min later: $S#$I1"
  adb logcat -d 2>/dev/null | grep -aE 'InokSpeech|TextToSpeech|InokHelper|FATAL' | tail -40 >> "$L"
  # S7 (A-309): paused in the middle of a paragraph and resumed - the app's own line says from which character it went on
  alive; adb shell input keyevent 224; adb shell wm dismiss-keyguard > /dev/null 2>&1; playing_now; sleep 6
  key pause; sleep 2; adb logcat -c 2>/dev/null; key play; sleep 4
  W=$(adb logcat -d -s InokSpeech:I 2>/dev/null | grep -a 'goes on from' | tail -1 | sed 's/.*InokSpeech *: //' | tr -d '\r'); judge S7 "$([ -n "$W" ] && echo 1)" "${W:-no word of the place it went on from}"
  ev "(document.querySelector('[data-testid=ra-stop]') || { click() {} }).click(), 'stop tapped'" >> "$L"; sleep 6
  k=$(locks); judge P7-after-stop "$([ "${k%%/*}" = 0 ] && echo 1)" "locks ours/audio $k, session=$(session)"
  adb logcat -d 2>/dev/null | grep -aE 'InokSpeech|FATAL|AndroidRuntime' | tail -40 >> "$L"
  echo "readaloud bg: $N checks, red:${RED:- none}" | tee -a "$L"; [ -z "$RED" ]; exit
fi
if [ "$xy" != none ] && [ -n "$xy" ]; then
  # shellcheck disable=SC2086
  adb shell input tap $xy; sleep 8; state "playing"
  adb exec-out screencap -p > "$D/ra_playing.png"
  P1=$(session); F1=$(fgs)
  NOVOICE=$(ev "document.querySelector('ion-alert') ? 'alert: ' + document.querySelector('ion-alert').textContent.slice(0, 80) : 'no alert'"); echo "message: $NOVOICE" >> "$L"
  WAY=$(ev "$(cat "$ROOT/scripts/ra_back.js")"); echo "way back (A-283): $WAY; session=$(session)" | tee -a "$L"; adb exec-out screencap -p > "$D/ra_back.png"
  adb shell input keyevent 26; sleep 6; adb shell input keyevent 224; sleep 3; state "locked"; P2=$(session)
  echo "media button session: $(adb shell dumpsys media_session 2>/dev/null | grep -m1 -iE 'media button session is' | tr -d '\r')" | tee -a "$L"
  adb exec-out screencap -p > "$D/ra_locked.png"
  adb shell uiautomator dump /sdcard/ra.xml > /dev/null 2>&1; adb exec-out cat /sdcard/ra.xml > "$D/ra_locked_ui.xml" 2>/dev/null
  # the notification's buttons = the session's transport controls; media keys reach the same callbacks (MediaSession.Callback)
  adb shell cmd media_session dispatch pause > /dev/null 2>&1 || adb shell media dispatch pause > /dev/null 2>&1; sleep 3; state "pause key"; P3=$(session)
  adb shell cmd media_session dispatch play > /dev/null 2>&1 || adb shell media dispatch play > /dev/null 2>&1; sleep 3; state "play key"; P4=$(session)
  adb shell cmd media_session dispatch next > /dev/null 2>&1 || adb shell media dispatch next > /dev/null 2>&1; sleep 4; state "next key"
  adb shell wm dismiss-keyguard > /dev/null 2>&1; sleep 3
  ev "(document.querySelector('[data-testid=ra-stop]') || { click() {} }).click(), 'stop tapped'" >> "$L"; sleep 3; state "stopped"; P5=$(session)
  echo "states: playing=$P1 locked=$P2 pause=$P3 play=$P4 stopped=$P5 fg=$F1" >> "$L"
  [ "$P1" = 3 ] || RES="FAIL:not playing after «Слухати» ($P1)"
  [ "$RES" = ok ] && case "$WAY" in ok*) ;; *) RES="FAIL:the way back: $WAY";; esac
  [ "$RES" = ok ] && { [ "$P2" = 3 ] || RES="FAIL:stopped when the screen locked ($P2)"; }
  [ "$RES" = ok ] && { [ "$P3" = 2 ] && [ "$P4" = 3 ] || RES="FAIL:controls pause=$P3 play=$P4"; }
  [ "$RES" = ok ] && { [ "$F1" = isForeground=true ] || RES="FAIL:service not in the foreground ($F1)"; }
else RES="FAIL:no «Слухати» ($WHAT)"; fi
adb shell pkill -INT screenrecord > /dev/null 2>&1 || true; wait "$REC" 2>/dev/null; sleep 2
adb pull /sdcard/t17.mp4 "$D/t17_play_fgs.mp4" > /dev/null 2>&1 || echo "no video" >> "$L"
echo "video: $(stat -c %s "$D/t17_play_fgs.mp4" 2>/dev/null || echo 0) bytes" >> "$L"

# T16 - the test recordings (inputs written by scripts/tts_research.mjs; nothing published)
REC16=""
for n in csg_marks csg_plain grc_mono; do
  js=$(python3 -I -c "import json,sys; d=json.load(open(sys.argv[1])); i=[x for x in d['items'] if x['name']==sys.argv[2]][0]; print('Capacitor.Plugins.InokSpeech.record(' + json.dumps({'text': i['text'], 'tag': i['tag'], 'name': 'android_' + i['name']}, ensure_ascii=False) + ').then((r) => JSON.stringify(r))')" "$ROOT/scripts/tts_1022_inputs.json" "$n")
  r=$(ev "$js"); echo "t16 $n: $r" >> "$L"; REC16="$REC16 $n:$(printf '%s' "$r" | grep -oE '"bytes":[0-9]+' | grep -oE '[0-9]+' || echo 0)"
done
adb pull "/data/data/$PKG/cache/tts_research/." "$D/" > /dev/null 2>&1 || echo "t16: nothing to pull" >> "$L"
echo "readaloud $RES uk=$V_UK en=$V_EN video=$(stat -c %s "$D/t17_play_fgs.mp4" 2>/dev/null || echo 0) t16=[${REC16# }]" | tee -a "$L"
