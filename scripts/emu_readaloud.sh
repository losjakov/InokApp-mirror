#!/usr/bin/env bash
# emu_readaloud.sh - cloud_49 read aloud on the emulator (A-222, A-225, A-229, A-231 (1)), INFORMATIONAL (the browser ring gates the player):
# (1) T14/T15: the voices the image has; a publication (else the English chapter when the image has no Ukrainian voice) -> «Слухати» -> the
#     foreground mediaPlayback service + the MediaSession «playing» + the notification on the channel «read_aloud»;
# (2) the screen locked -> still playing; the notification's pause / play / next (media keys of the session) work; unlocked -> stopped;
# (3) T17: the whole walk recorded by `screenrecord` (<= 55 s) -> readaloud/t17_play_fgs.mp4 (an ARTIFACT for CD, never published);
# (4) T16: the TEST recordings of scripts/tts_1022_inputs.json through the app's own engine (InokSpeech.record) -> readaloud/*.wav +
#     the engine / voice line of each (CD gives them to the owner; nothing is published, nothing enters the app).
# Output: $OUT/readaloud.txt; its last line = «readaloud ok ...» | «readaloud FAIL:<what> ...».   bash scripts/emu_readaloud.sh <out-dir>
set -u
OUT="${1:?out dir}"; ROOT="$(cd "$(dirname "$0")/.." && pwd)"; PKG=info.inok.app; NAV="$ROOT/scripts/emu_nav.mjs"
L="$OUT/readaloud.txt"; : > "$L"; D="$OUT/readaloud"; mkdir -p "$D"; RES=ok
ev() { local o; o=$(node "$NAV" eval "$1" 2>>"$L") || true; o="${o%%$'\n'*}"; printf '%s\n' "${o#eval: }"; }
centre() { ev "(() => { const e = Array.from(document.querySelectorAll('$1')).find((x) => !x.closest('.ion-page-hidden') && x.getClientRects().length > 0); if (!e) return 'none';
  e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); const d = devicePixelRatio; return Math.round((r.left + r.width / 2) * d) + ' ' + Math.round((r.top + r.height / 2) * d); })()"; }
# the session's PlaybackState (3 = playing, 2 = paused, 1 = stopped), the service in the foreground, the notification's channel
session() { adb shell dumpsys media_session 2>/dev/null | grep -A25 "package=$PKG" | grep -m1 -oE 'state=PlaybackState \{state=[0-9]+' | grep -oE '[0-9]+$' || echo none; }
fgs() { adb shell dumpsys activity services "$PKG/.ReadAloudService" 2>/dev/null | grep -m1 -oE 'isForeground=[a-z]+' || echo 'isForeground=none'; }
chan() { adb shell dumpsys notification --noredact 2>/dev/null | grep -c "mId='read_aloud'" || true; }
bar() { ev "(() => { const b = document.querySelector('[data-testid=ra-bar]'); return b ? b.dataset.state + '#' + b.dataset.index : 'no bar'; })()"; }
state() { echo "$1: session=$(session) $(fgs) channel=$(chan) bar=$(bar)" | tee -a "$L"; }

echo "engines: $(adb shell pm list packages 2>/dev/null | grep -iE 'tts|speech|pico' | tr -d '\r' | tr '\n' ' ') default=$(adb shell settings get secure tts_default_synth 2>/dev/null | tr -d '\r')" >> "$L"
adb shell am start -n "$PKG/.MainActivity" > /dev/null; sleep 6
V_UK=$(ev "Capacitor.Plugins.InokSpeech.hasVoice({ lang: 'uk' }).then((r) => String(r.ok))"); V_EN=$(ev "Capacitor.Plugins.InokSpeech.hasVoice({ lang: 'en' }).then((r) => String(r.ok))")
echo "voices: uk=$V_UK en=$V_EN" >> "$L"

adb shell rm -f /sdcard/t17.mp4 > /dev/null 2>&1
adb shell screenrecord --time-limit 55 /sdcard/t17.mp4 > /dev/null 2>&1 & REC=$!
sleep 1
if [ "$V_UK" = true ]; then
  # the publication opened as a person does (E5 / E7 in emu_select.sh): «Публікації» -> its first row
  node "$NAV" go /articles >> "$L" 2>&1; sleep 4
  ev "(() => { const r = Array.from(document.querySelectorAll('[data-testid^=arow-]')).find((x) => !x.closest('.ion-page-hidden') && x.getClientRects().length > 0); if (!r) return 'no row'; r.click(); return 'tapped ' + r.dataset.testid; })()" >> "$L"
  WHAT=publication
else
  node "$NAV" go '/bible/mt/5?lang=en' >> "$L" 2>&1; WHAT="chapter en (no uk voice on this image)"
fi
xy=none; for _ in 1 2 3 4 5 6 7 8 9 10; do sleep 2; xy=$(centre '[data-testid=ra-listen]'); [ "$xy" != none ] && [ -n "$xy" ] && break; done
echo "opened: $WHAT; «Слухати» at: $xy" >> "$L"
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
