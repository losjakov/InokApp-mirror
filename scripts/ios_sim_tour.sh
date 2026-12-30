#!/bin/bash
# ios_sim_tour.sh - cloud_37 (A-121, A-122): the iOS simulator ring WITH TAPS, on the newest and on the oldest iOS runtime the runner has
# (or can download), iPhone + iPad. The app's simulator bundle carries the remote hand (src/app/simDriver.ts, VITE_SIM_DRIVER=1); the
# SAME commands as the Android emulator (scripts/emu_nav.mjs: go, click, wait, check, do, drawn) reach it through scripts/ios_relay.mjs.
# A «tap» = a DOM click on the element inside the real WKWebView (as on the emulator); the system's own UI (share sheet, Safari view,
# permission prompts) has no DOM - those spots are screenshots or NOT-PROVABLE (a line for the owner's iPhone).
#   bash scripts/ios_sim_tour.sh <App.app> <out dir> newest|oldest [iphone|ipad|both] [walk|appstore]
# cloud_38 (A-124 / P10): one device and one task per CI job (the 1.0.11 release job ran out of its 150 min); a walk exits 1 on ANY FAIL
# spot (the TestFlight upload waits for every simulator job to be green); the App Store task exits 1 unless its set is whole and checked.
# Output: <out>/runtimes.txt (what the runner has and what was downloaded), a3.txt (one line per trouble spot: device | runtime | spot |
# PASS / FAIL / NOT-PROVABLE | evidence), a3-<spot>__<device>.png, <device>_console.txt; newest only: appstore/<lang>/<iphone|ipad>/NN-*.png
# (A-122: the App Store set from the LIVE export, the frames of scripts/store_frames.txt, the read-backs of scripts/store_lib.sh) + sizes.txt.
set -uo pipefail
APP="$1"; OUT="$2"; WHICH="$3"; DEV="${4:-both}"; MODE="${5:-$([ "$WHICH" = newest ] && echo both || echo walk)}"; ROOT="$(cd "$(dirname "$0")/.." && pwd)"; BUNDLE=info.inok.app
mkdir -p "$OUT"; OUT="$(cd "$OUT" && pwd)"
export INOK_NAV_RELAY=http://localhost:8765
NAVJS="$ROOT/scripts/emu_nav.mjs"
S="$OUT"; ART=${STORE_ARTICLE:-3641} # cloud_50 T9 (A-251): «Бог покликав мене, і я пішов» - the article frames read aloud
# shellcheck source=scripts/store_lib.sh
. "$ROOT/scripts/store_lib.sh"
# cloud_38 (E5, ios run 2: the App Store frames of iOS 26.5 showed the real clock): the status bar override is re-applied before EVERY frame
# cloud_39 (ios run 1 of the session, iOS 26.5 / Xcode 26.6): `--time 10:00` is refused («Invalid, non-ISO date/time string») and the REAL
# clock showed in the App Store frames (E5 again) - an ISO time first, the short form only where an older simctl wants it; ONE override
# cloud_40 (NOTE 4 of REVIEW cloud_39): the forms are tried in order and the one Xcode 26.6 TOOK is written (statusbar.txt) with simctl's own
# read-back (`status_bar list`) - the REPORT says which, measured; none taken = the real clock, said so (one clock for the set either way)
sb_override() {
  local a=(--dataNetwork wifi --wifiMode active --wifiBars 3 --cellularMode notSupported --batteryState charged --batteryLevel 100) t
  # ios run 2 of cloud_40: Xcode 26.6 refused all four («Invalid, non-ISO date/time string» / «Invalid argument») - once NONE is written,
  # the forms are not tried again before every frame (the rest of the override still is)
  grep -q 'NONE' "$OUT/statusbar.txt" 2>/dev/null && { xcrun simctl status_bar "$U" override "${a[@]}" 2>>"$OUT/nav.txt" || true; return 0; }
  for t in 2026-11-16T10:00:00Z 2026-11-16T10:00:00+00:00 "Mon Nov 16 10:00:00 UTC 2026" 10:00; do
    if xcrun simctl status_bar "$U" override --time "$t" "${a[@]}" 2>>"$OUT/nav.txt"; then
      [ -s "$OUT/statusbar.txt" ] || { echo "time form taken: ${t}"; xcrun simctl status_bar "$U" list 2>&1 | head -5; } >> "$OUT/statusbar.txt"; return 0
    fi
  done
  [ -s "$OUT/statusbar.txt" ] || echo "time form taken: NONE (the real clock)" >> "$OUT/statusbar.txt"
  xcrun simctl status_bar "$U" override "${a[@]}" 2>>"$OUT/nav.txt" || true
}
# ios run 1 (cloud_39): a snackbar lives 2.5 s and one remote-hand call can take longer - every toast shown is RECORDED in the page from
# before the tap (testid|message, every 100 ms) and read back after it; never a poll from outside
toast_watch() { ev "(() => { window.__toasts = []; clearInterval(window.__toastTimer); window.__toastTimer = setInterval(() => document.querySelectorAll('ion-toast').forEach((t) => {
  const k = (t.getAttribute('data-testid') || '') + '|' + (t.message || ''); if (t.message && !window.__toasts.includes(k)) window.__toasts.push(k); }), 100); return 'ok'; })()" > /dev/null; }
toasts() { ev "(window.__toasts || []).join(' ; ') || 'no toast'"; }
demo_all() { sb_override; sleep 1; }
ev() { local o; o=$(node "$NAVJS" eval "$1" 2>>"$OUT/nav.txt") || true; o="${o%%$'\n'*}"; printf '%s\n' "${o#eval: }"; }
# cloud_46 E8 (ios 45368637795 newest iPad: «live tap» FAIL with an EMPTY address - the page busy for a moment): an answer that must exist is asked again (<= 3)
ask() { local o="" i; for i in 1 2 3; do o=$(ev "$1"); [ -n "$o" ] && break; sleep 4; done; printf '%s\n' "$o"; }

# ---- the runtime: the newest iOS the runner has; «oldest» (A-169, cloud_45) = the LOWEST rung of OLDEST_LADDER whose simulator STARTS
# this Xcode's simulator build - measured in every run (the device loop below), each rung present or downloaded, each refusal written with
# the loader's own line. Xcode 26.6 (macos-26): its simulator app links SwiftUICore (iOS 18+) - 16.4 printed «dyld: Library not loaded:
# SwiftUICore» (cloud_44, ios 45037644332 / 45052241324); 15.5 «is not available for download». iOS 15-17 = the archive check (ios.yml:
# «release links SwiftUICore: none», minimumOS 15.0) + TestFlight on real phones. The rungs: ref/REF_ios_state.md
OLDEST_LADDER="17.5 18.0 18.6"
runtimes() { xcrun simctl list runtimes -j | python3 -I -c '
import json, sys
rs = [r for r in json.load(sys.stdin)["runtimes"] if r.get("platform", "iOS") == "iOS" and r.get("isAvailable")]
rs.sort(key=lambda r: [int(x) for x in r["version"].split(".")])
for r in rs: print(r["identifier"], r["version"], len(r.get("supportedDeviceTypes", [])))'; }
{ echo "== Xcode: $(xcodebuild -version | tr '\n' ' ')"; echo "== iOS runtimes available at start:"; runtimes; } > "$OUT/runtimes.txt"
# one rung: iOS $1 present (its version or $1.x), else downloaded now -> RTID / RTV; exit 1 = not to be had on this runner (written)
rung() {
  local v="$1" r; r="$(runtimes | awk -v v="$v" '$2 == v || index($2, v ".") == 1 { print $1 " " $2; exit }')"
  if [ -z "$r" ]; then
    echo "== download iOS $v: xcodebuild -downloadPlatform iOS -buildVersion $v" >> "$OUT/runtimes.txt"
    # macOS has no `timeout`: perl's alarm stops each download after 15 min
    if perl -e 'alarm shift; exec @ARGV' 900 xcodebuild -downloadPlatform iOS -buildVersion "$v" > "$OUT/download-$v.log" 2>&1; then echo "   downloaded" >> "$OUT/runtimes.txt"
    else echo "   FAILED (exit $?): $(grep -iE 'error|not|unable|unsupported' "$OUT/download-$v.log" | head -3 | tr '\n' ' ' | cut -c1-300)" >> "$OUT/runtimes.txt"; return 1; fi
    r="$(runtimes | awk -v v="$v" '$2 == v || index($2, v ".") == 1 { print $1 " " $2; exit }')"
  fi
  [ -n "$r" ] || { echo "   iOS $v: not in the runtime list after the download" >> "$OUT/runtimes.txt"; return 1; }
  RTID="${r%% *}"; RTV="${r#* }"
}
RTID=""; RTV=""
if [ "$WHICH" != oldest ]; then
  RT="$(runtimes | tail -1 | awk '{print $1" "$2}')"; RTID="${RT%% *}"; RTV="${RT#* }"
  echo "== chosen ($WHICH): $RTID ($RTV)" | tee -a "$OUT/runtimes.txt"
  [ -n "$RTID" ] || { echo "::error::no iOS runtime"; exit 1; }
fi
# the device types this runtime serves: the NEWEST biggest iPhone (Pro Max: 1320 x 2868 = Apple's 6.9") and iPad (Pro 13": 2064 x 2752)
devtype() { xcrun simctl list runtimes -j | python3 -I -c '
import json, re, sys
rid, kind = sys.argv[1], sys.argv[2]
r = next(r for r in json.load(sys.stdin)["runtimes"] if r["identifier"] == rid)
six3 = kind == "iPhone63"  # cloud_41 (E): the 6.3-inch iPhone Pro (1206 x 2622) - the REQUIRED «medium display» size of App Store Connect
ts = [t for t in r.get("supportedDeviceTypes", []) if t["name"].startswith("iPhone" if six3 else kind)]
pref = ([t for t in ts if re.search(r"^iPhone \d+ Pro$", t["name"])] if six3 else
        [t for t in ts if re.search(r"Pro Max|Pro 13", t["name"])] or [t for t in ts if re.search(r"Plus|Pro \(12\.9", t["name"])])
num = lambda t: [float(x) for x in re.findall(r"\d+(?:\.\d+)?", t["name"])]  # ios run 1: the list is not newest-last (iPhone 11 Pro Max came)
t = max(pref or ts, key=num); print(t["identifier"] + "|" + t["name"])' "$RTID" "$1"; }

A3="$OUT/a3.txt"
OFFER14="not met"   # the A2 offer as spot 14 meets it
a3() { echo "$TAG | iOS $RTV | $1 | $2 | $3" | tee -a "$A3"; }
# A-127: «yes» when the text is the app's honest iOS cast line (`cast.ios`) in one of the three languages - read from the app's own i18n files
honest() { "${PY:-python3}" -I -c 'import json, sys; t = sys.argv[1]; print("yes" if any(json.load(open(f"{sys.argv[2]}/src/i18n/{l}.json", encoding="utf-8"))["cast.ios"] in t for l in ("uk", "ru", "en")) else "no")' "$1" "$ROOT"; }
# cloud_38 (A8: «blank screenshots on iOS 26.5 while the DOM checks passed»): every shot is read by its pixels (scripts/store_png.py --paint);
# a BLANK one is taken again after 3 s and both verdicts are written to blank.txt - the cause is measured, never guessed
shot() {
  xcrun simctl io "$U" screenshot --type=png "$1" > /dev/null 2>&1 || { echo "SHOT FAIL $1" >> "$OUT/nav.txt"; return 1; }
  local p; p=$("${PY:-python3}" -I "$ROOT/scripts/store_png.py" --paint "$1" 2>/dev/null || echo '?')
  case "$p" in BLANK*) sleep 3; xcrun simctl io "$U" screenshot --type=png "$1" > /dev/null 2>&1
    local q; q=$("${PY:-python3}" -I "$ROOT/scripts/store_png.py" --paint "$1" 2>/dev/null || echo '?')
    echo "$(basename "$1") | iOS $RTV | first: $p | after 3 s: $q" >> "$OUT/blank.txt";; esac
}
# REVIEW cloud_37 NOTE 5 (the «gallery» frame showed the eparchy): a frame is shot only when what its NAME promises is on the screen -
# $2 = the CSS that proves it (on the page on top or an open overlay); else the file gets «-WRONG» and the spot FAILs
shotof() {
  local on; on=$(ev "(() => { const e = Array.from(document.querySelectorAll('$2')).find((x) => x.getClientRects().length > 0 && !x.closest('.ion-page-hidden') && !x.closest('.overlay-hidden')); return e ? 'yes' : 'no'; })()")
  if [ "$on" = yes ]; then shot "$1"; return 0; fi
  shot "${1%.png}-WRONG.png"; echo "WRONG CONTENT $(basename "$1"): no $2" >> "$OUT/nav.txt"; return 1
}
capture() { shot "$1"; }
launch() { # (re)start the app with its console captured; wait for a NEW «home painted» and for the remote hand to ask the relay
  # cloud_41 (NOTE 2 of REVIEW cloud_40, «favourites after a restart: rows of 242: 2»): the console file is APPENDED across launches, so
  # `grep -q 'home painted'` matched the PREVIOUS start at once and the relay's health was still the old process's - the spot could read
  # the app while it was going down / coming up (two pages in the DOM). Now: the count of «home painted» lines must GROW.
  local n0; n0=$(grep -c 'home painted' "$OUT/${TAG}_console.txt" 2>/dev/null || true); n0=${n0:-0}
  xcrun simctl terminate "$U" "$BUNDLE" > /dev/null 2>&1 || true
  xcrun simctl launch --console-pty --terminate-running-process "$U" "$BUNDLE" -AppleLanguages '(uk)' -AppleLocale uk_UA >> "$OUT/${TAG}_console.txt" 2>&1 &
  # cloud_44 (REVIEW cloud_43 backlog): `grep -c … || echo 0` printed «0» TWICE (grep prints 0 and exits 1) -> «[: 0\n0: integer expression
  # expected»; the same form as n0 above. The OLDEST runtime's FIRST launch (iOS 16.4 iPad «start» timed out twice on 22.11: a cold simulator
  # compiles the WebKit caches) waits up to 300 s, every other launch 180 s; the time it took is written down (measured, not guessed)
  # cloud_44 (ios 45031613354: iPhone AND iPad 16.4 - a runtime DOWNLOADED in the job - printed nothing for 318 s): the first launch waits 600 s
  local tries=90 t0=$SECONDS n _; if [ "$WHICH" = oldest ] && [ "${FIRST_LAUNCH_DONE:-}" != "$TAG" ]; then tries=300; fi; FIRST_LAUNCH_DONE="$TAG"
  # cloud_45 (E6 of cloud_44 - read the console first): the loader's refusal ends the wait at once (exit 2 - the runtime cannot start this
  # build; the oldest rung is then the next one), never 600 s of «nothing painted»
  for _ in $(seq 1 "$tries"); do n=$(grep -c 'home painted' "$OUT/${TAG}_console.txt" 2>/dev/null || true); [ "${n:-0}" -gt "$n0" ] && break
    if grep -aqE 'Library not loaded|Symbol not found' "$OUT/${TAG}_console.txt" 2>/dev/null; then
      echo "launch $TAG: the loader refused after $((SECONDS - t0)) s - $(grep -aE -m1 'Library not loaded|Symbol not found' "$OUT/${TAG}_console.txt" | cut -c1-200)" >> "$OUT/nav.txt"; return 2; fi
    sleep 2; done
  echo "launch $TAG: home painted after $((SECONDS - t0)) s (limit $((tries * 2)) s)" >> "$OUT/nav.txt"
  for _ in $(seq 1 30); do [ "$(curl -s localhost:8765/health | python3 -I -c 'import json,sys; a=json.load(sys.stdin)["ago"]; print(1 if a is not None and a < 20000 else 0)')" = 1 ] && return 0; sleep 2; done
  echo "the remote hand never asked the relay ($TAG)" | tee -a "$OUT/nav.txt"; return 1
}

# ios run 1 (D12): a WebGL map leaves the simulator's picture white / frozen (the DOM goes on) even across app restarts - the device itself
# is restarted after every screen with a map; the app's data stays on it
# A-127 (cloud_39): a WebGL map on screen since the last reboot = the simulator's PICTURE is not evidence (AFTER_GL=1) - a frame that fails
# ONLY by its pixels then is OUT (outside the A-124 lock, written, never FAIL); its DOM checks stay in the lock
AFTER_GL=0
reboot_sim() {
  AFTER_GL=0
  xcrun simctl shutdown "$U" > /dev/null 2>&1 || true
  xcrun simctl boot "$U"; xcrun simctl bootstatus "$U" -b > /dev/null
  xcrun simctl ui "$U" appearance light
  sb_override
  xcrun simctl location "$U" set 50.4344,30.5571 2>>"$OUT/nav.txt" || true
  launch
  xcrun simctl location "$U" set 50.4344,30.5571 2>>"$OUT/nav.txt" || true   # and once the app runs (cloud_46: a fix set before a client may be lost)
}

# an A2 offer still open (ion-alert.soft-ask: «Повідомляти …?», a modal over every screen until answered) is answered «Ні, дякую» - THE one
# copy of that tap (spot 14, the A8 frames, the live tap); the answer is the app's own (asked once, kept)
answer_offers() { ev "(() => { Array.from(document.querySelectorAll('ion-alert.soft-ask:not(.overlay-hidden)')).forEach((a) => Array.from(a.querySelectorAll('.alert-button')).pop()?.click()); return 'ok'; })()" > /dev/null; sleep 2; }

# a crash screen left by the step before (A-48's «Щось пішло не так») is written down with its code and the app restarted - one fault, one line
guard_crash() {
  # cloud_46 E8 (ios 45350214881 oldest iPhone: FAIL with an EMPTY answer, its frame = Home without any crash): no answer = asked again
  local c="" i; for i in 1 2 3; do c=$(ev "(() => { const e = document.querySelector('[data-testid=crash], [data-testid=crash-screen]'); return e ? ((e.innerText.match(/[REP]-[A-Za-z]+-[0-9a-f]+/) || ['crash'])[0] + ' ' + (e.innerText.split('\\n').pop() || '').slice(0, 120)) : 'ok'; })()"); [ -n "$c" ] && break; echo "guard $1: no answer ($i)" >> "$OUT/nav.txt"; sleep 5; done
  [ "$c" = ok ] && return 0
  [ -n "$c" ] || c="no answer from the page after 3 asks"
  shot "$OUT/a3-crash-before-$1__$TAG.png"; a3 "no crash before «${1}»" FAIL "$c"
  # «Спробувати ще раз» clears the kept crash and reloads (a plain restart shows the last launch's crash again - ios run 2)
  ev "(document.querySelector('#inok-crash button') || {}).click?.(), 'ok'" > /dev/null; sleep 12
  [ "$(ev "document.querySelector('[data-testid=crash]') ? 'crash' : 'ok'")" = ok ] || launch
}

# ---- the trouble spots Android paid for (ref/REF_gotchas*, reports/PHONE_TEST_BACKLOG.md), walked with taps (A-121)
a3_walk() {
  local v
  guard_crash spot1
  # 0 cloud_40 (A1, red on the 1.0.13 code): the app's LOCAL plugins (the App target's AppAttest + FcmTopics, registered by the app's own
  # bridge InokBridgeViewController) must ANSWER. A simulator's App Attest answers {"supported":false}; a rejection «UNIMPLEMENTED» = the
  # plugin is not in the bridge (the root view controller is not the app's own) - App Attest and the FCM topics are then dead on every iPhone
  v=$(ev "(async () => { const r = []; for (const [n, m] of [['AppAttest', 'isSupported'], ['FcmTopics', 'consumedArticles']]) {
    try { const x = await Capacitor.Plugins[n][m](); r.push(n + '=' + JSON.stringify(x === undefined ? 'resolved' : x)); }
    catch (e) { r.push(n + '=REJECT ' + ((e && e.code) || '') + ' ' + String((e && e.message) || e).slice(0, 60)); } } return r.join('; '); })()")
  # release ios run of cloud_40: the plugin's answer is a Swift dictionary - its KEY ORDER is random per launch ({"os":…,"supported":false}
  # failed a pattern that wanted «supported» first) -> the answer is read by its keys, never by their order
  case "$v" in *UNIMPLEMENTED*|*'not implemented'*|*REJECT*) a3 "local plugins answer (A1)" FAIL "$v";;
    'AppAttest={'*'"supported":'*'; FcmTopics='*) a3 "local plugins answer (A1)" PASS "$v";;
    *) a3 "local plugins answer (A1)" FAIL "${v:-no answer}";; esac
  # cloud_43 (T9, A-156 (3)): the widgets' REVIEW snapshots - the SAME WidgetBody the extension draws, from the App Group data the app wrote
  # (InokWidgets.set), rendered in the app (ImageRenderer, iOS 16+) and copied out of its container; informational (the REPORT's frames)
  # cloud_44: the simulator build weak-links SwiftUICore (Xcode 26; absent before iOS 18) - SwiftUI drawing cannot run on an older SIMULATOR
  # runtime; the release binary needs no SwiftUICore (ios.yml archive check) - iOS 16 / 17 widgets = the owner's phone
  if [ "${RTV%%.*}" -lt 17 ] 2>/dev/null; then v="skipped on iOS $RTV (the simulator build's weak SwiftUICore)"; else
  v=$(ev "Capacitor.Plugins.InokWidgets.snapshot().then((x) => JSON.stringify(x)).catch((e) => 'REJECT ' + String((e && e.message) || e))"); fi
  local wc wd; wc="$(xcrun simctl get_app_container "$U" "$BUNDLE" data 2>/dev/null || true)"; wd="$OUT/widgets-$TAG"; mkdir -p "$wd"
  [ -n "$wc" ] && cp "$wc"/Documents/widgets/*.png "$wd/" 2>/dev/null
  # 1.0.18: kind x small / medium / large x light / dark x (the app's data + the gallery sample uk / ru / en) = 72 (the kit's acceptance sheets)
  if [ "$(find "$wd" -name '*.png' | wc -l | tr -d ' ')" -ge 72 ]; then a3 "widgets snapshot (A-163)" PASS "$v"; else a3 "widgets snapshot (A-163)" NOT-PROVABLE "${v:-no answer}"; fi
  # cloud_44 A-166: the gallery links through THE router - the system's hand-over (Universal Links of the short forms need the site's AASA after
  # the release, A-166 (4)): the card, ITS gallery on top «1 / N»; the viewer closed -> the card
  local f; for f in 'https://inok.info/ru/242/g' 'https://inok.info/monasteries/242/?lang=ru&gallery=Y'; do
    nav go /home; sleep 2
    ev "(window.dispatchEvent(new CustomEvent('inok-url-open', { detail: '$f' })), 'ok')" > /dev/null
    v=no; for _ in 1 2 3 4 5 6 7 8 9 10; do v=$(ev "(() => { const c = document.querySelector('ion-modal.viewer:not(.overlay-hidden) [data-testid=viewer-count]'); return (location.pathname === '/monasteries/242' && c) ? c.textContent.trim() : 'no'; })()"); [ "$v" != no ] && break; sleep 2; done
    shot "$OUT/a3-link-gallery-$(echo "$f" | tr -c 'a-z0-9' '_' | cut -c1-40)__$TAG.png"
    ev "(document.querySelector('ion-modal.viewer [data-testid=viewer-close]') || {}).click?.(), 'ok'" > /dev/null; sleep 2
    local back; back=$(ev "(() => (document.querySelector('ion-modal.viewer:not(.overlay-hidden)') ? 'open' : 'closed') + ' ' + location.pathname)()")
    case "$v $back" in *' / '*' closed /monasteries/242') a3 "gallery link $f (A-166)" PASS "viewer $v; closed -> $back";; *) a3 "gallery link $f (A-166)" FAIL "viewer $v; after close $back";; esac
  done
  # cloud_45 (ring 45062829310: «Перевірка Apple» FAIL x4, its frame = «Головна»): the link router PUSHED the card (pushedByRoute /home) and the
  # remote hand's `go` is a popstate - Ionic's router reads a POP over a pushed route as BACK (-> /home, never /more/about). The person's way
  # out first: the card's own arrow (-> /home); every `go` after it is a plain one
  nav click '[data-testid="back"]'; sleep 3
  echo "after the gallery links, the card's arrow -> $(node "$NAVJS" url)" >> "$OUT/nav.txt"
  # 0b cloud_40 (A1 g): «Про застосунок» - «Перевірка Apple: …» on a simulator = «not supported by this device» (Apple's own answer), never
  # «the call failed» (= the plugin not in the bridge); «Скопіювати подробиці» shows the text (no key id / install id in it)
  nav go /more/about; sleep 3
  # release ios run 1 of cloud_40: one tap lost while the page entered («no details») - tapped again until the copied text shows (<= 3)
  local t; for t in 1 2 3; do nav click '[data-testid="attest-copy"]'; sleep 2
    [ "$(ev "document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=attest-details]') ? 'yes' : 'no'")" = yes ] && break; done
  v=$(ev "(() => { const c = document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=attest-check]'); const d = document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=attest-details]');
    return (c ? c.dataset.state : 'none') + ' | ' + (d ? d.textContent.replace(/\\n/g, ' / ') : 'no details'); })()")
  shot "$OUT/a3-attest-check__$TAG.png"
  case "$v" in 'unsupported | Inok '*'App Attest: isSupported = false'*) a3 "«Перевірка Apple» line (A1)" PASS "$v";; *) a3 "«Перевірка Apple» line (A1)" FAIL "${v:-no answer}";; esac
  # 1 the bars and the safe areas: the header under the status bar / Dynamic Island, the tab bar on the bottom edge, its buttons above the home indicator
  nav go /home; node "$NAVJS" wait '[data-testid="home-near"]' >> "$OUT/nav.txt" 2>&1
  v=$(ev "(() => { const p = document.createElement('div'); p.style.cssText = 'position:fixed;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)'; document.body.append(p);
    const cs = getComputedStyle(p); const st = parseFloat(cs.paddingTop), sb = parseFloat(cs.paddingBottom); p.remove();
    const tb = Array.from(document.querySelectorAll('ion-header [data-testid=page-title]')).find((e) => e.getClientRects().length > 0).getBoundingClientRect(); const bar = document.querySelector('ion-tab-bar').getBoundingClientRect();
    const btn = Math.max(...Array.from(document.querySelectorAll('ion-tab-button')).map((b) => b.getBoundingClientRect().bottom));
    const ok = tb.top >= st - 1 && bar.bottom >= innerHeight - 1 && btn <= innerHeight - sb + 1;
    return (ok ? 'PASS' : 'FAIL') + ' safe top ' + st + ' bottom ' + sb + '; the title top ' + Math.round(tb.top) + '; tab bar bottom ' + Math.round(bar.bottom) + ' / ' + innerHeight + '; buttons end ' + Math.round(btn); })()")
  a3 "bars + safe areas" "${v%% *}" "${v#* }"; shot "$OUT/a3-safe__$TAG.png"
  # cloud_54 (A-317 X2, capacitor#8723): one start = one bridge; the storyboard's own controller is only told of
  local bl bs; bl=$(grep -ac 'InokBridge: loaded [2-9]' "$OUT/${TAG}_console.txt" 2>/dev/null || true); bs=$(grep -ac 'InokBridge: made by the storyboard' "$OUT/${TAG}_console.txt" 2>/dev/null || true)
  a3 "one bridge at a start" "$([ "${bl:-0}" = 0 ] && echo PASS || echo FAIL)" "second loads: ${bl:-0}; starts: $(grep -ac 'InokBridge: loaded 1' "$OUT/${TAG}_console.txt" 2>/dev/null || true); made by the storyboard as well: ${bs:-0}"
  guard_crash spot2
  # 2 «назад»: list -> card -> the header arrow -> the list; eparchy -> its map -> arrow -> the eparchy (A-25 #1)
  # (each arrow tapped after the page's transition and its map are over - a tap during the transition is refused, D45)
  nav go /monasteries; node "$NAVJS" wait '[data-testid^="mrow-"]' >> "$OUT/nav.txt" 2>&1; sleep 2   # go-after-tap: the taps before (attest-copy, gallery viewer) open no page; same go green on 08f2391
  # cloud_48 E22 (release ios 47617483532, newest iPad): the row tap itself was lost to ONE relay timeout (connect 127.0.0.1:8765 ETIMEDOUT),
  # the card never opened and the arrow judged /home - the spot proves the way back, not the transport: the tap again until the card shows (<= 3)
  local c1 t; for t in 1 2 3; do nav click '[data-testid^="mrow-"]'; sleep 4; c1=$(node "$NAVJS" url)
    if [ "${c1#/monasteries/}" != "$c1" ] || [ "${c1#/monasteries?code=}" != "$c1" ]; then break; fi; done
  nav click '[data-testid="back"]'; sleep 3; local u1; u1=$(node "$NAVJS" url)
  # cloud_41 (NOTE 3 of REVIEW cloud_40): the verdict is read HERE, before the eparchy page - its embedded WebGL mini-map stops a GPU-less
  # simulator answering (relay 504 x N, ios 44075276669 / 44107648718 iOS 16.4 iPad, 44166204628 iOS 26.5 iPad) and the old spot read the
  # width AFTER it (empty = FAIL) although list -> card -> back had already returned to /monasteries. A tablet opens the card in its
  # second pane (`/monasteries?code=N`), a phone as its own page (`/monasteries/N`).
  local wide; wide=$(ev "innerWidth >= 600 ? 'wide' : 'phone'")
  if [ "$u1" = /monasteries ] && { [ "${c1#/monasteries/}" != "$c1" ] || [ "${c1#/monasteries?code=}" != "$c1" ]; }; then
    a3 "back (header arrow)" PASS "list->$c1->back=$u1 ($wide)"; else a3 "back (header arrow)" FAIL "list->$c1->back=$u1 ($wide)"; fi
  nav go /more/eparchies/1; node "$NAVJS" wait '[data-testid="eparchy-title"]' >> "$OUT/nav.txt" 2>&1; sleep 2; AFTER_GL=1; nav click '[data-testid="eparchy-map"]'; sleep 4
  node "$NAVJS" drawn >> "$OUT/nav.txt" 2>&1; sleep 2
  local m1; m1=$(node "$NAVJS" url); nav click '[data-testid="back"]'; sleep 3; local u2; u2=$(node "$NAVJS" url)
  # A-127: the eparchy's way back crosses its WebGL map - outside the lock (ios run 1 of cloud_39: the page stopped answering on the map)
  if [ "${m1#/map}" != "$m1" ] && [ "$u2" = /more/eparchies/1 ]; then a3 "back over the map (header arrow)" PASS "eparchy->$m1->back=$u2"
  else a3 "back over the map (header arrow)" OUT "eparchy->$m1->back=$u2 - the WebGL map on the way (A-127)"; fi
  a3 "back (edge swipe)" NOT-PROVABLE "a system gesture: no DOM tap reaches it - the owner's iPhone (PHONE_TEST_BACKLOG cloud_37)"
  reboot_sim   # the eparchy's mini-map (WebGL) of spot 2: the next frames from a fresh simulator (ios run 1, D12)
  guard_crash spot3
  # 3 the map online: drawn, clustered houses + the three lavras whole
  AFTER_GL=1; nav go /map; sleep 3; node "$NAVJS" drawn >> "$OUT/nav.txt" 2>&1
  node "$NAVJS" "do" fitLavras >> "$OUT/nav.txt" 2>&1; sleep 2; node "$NAVJS" drawn >> "$OUT/nav.txt" 2>&1
  v=$(ev "(() => { const m = window.__inokMap; if (!m) return 'none'; return m.queryRenderedFeatures({ layers: ['points', 'clusters', 'lavras'] }).length + ' marks drawn'; })()")
  local lv; lv=$(check lavras)
  # why a map may stay empty on a CI simulator (a VM without a GPU): the address, WebGL, the map's own «drawn»
  v="$v; at $(node "$NAVJS" url); $(ev "(() => { const c = document.createElement('canvas'); const g = c.getContext('webgl2') || c.getContext('webgl'); const m = Array.from(document.querySelectorAll('.maplibregl-map')).map((e) => e.dataset.drawn); const mp = window.__inokMap; const w = performance.getEntriesByType('resource').map((x) => x.name).filter((n) => /mapWorker|worker/i.test(n));
      return (g ? 'webgl ' + (g.getParameter(g.VERSION) || '?') : 'NO webgl') + ', maps drawn=' + (m.join('/') || 'none') + (mp ? ', style loaded ' + mp.isStyleLoaded() + ', loaded ' + mp.loaded()
        + ', houses source ' + (mp.getSource('monasteries') ? mp.isSourceLoaded('monasteries') : 'none') : '') + ', worker fetched ' + (w.join(' ').slice(-80) || 'no') + ', worker ' + JSON.stringify(window.__inokMapWorker || null) + ', map errors [' + (window.__inokMapErrors || []).join(' | ') + ']'; })()")"
  # A-127: the WebGL map is OUTSIDE the A-124 lock (a GPU-less runner cannot draw it): measured and written, never FAIL - proven by the Android
  # emulator, the browser set and the owner's iPhone
  [ "$lv" = ok ] && [ "${v%% *}" -gt 0 ] 2>/dev/null && a3 "map online" PASS "$v; lavras $lv" || a3 "map online" OUT "$v; lavras $lv"; shot "$OUT/a3-map__$TAG.png"
  reboot_sim   # D12: after a WebGL map the simulator's picture stays frozen / white - every later frame from a fresh simulator
  a3 "map offline" NOT-PROVABLE "the simulator shares the Mac's network (no airplane mode) - the browser ring proves the logic (map-offline, map-offline-weak x4 profiles); the owner's iPhone in airplane mode"
  guard_crash spot4
  # 4 the gallery in the app's viewer: card 242 -> «Фотогалерея» -> «1 / N» -> next -> «2 / N» -> close
  nav go /monasteries/242; node "$NAVJS" wait '[data-testid="card"]' >> "$OUT/nav.txt" 2>&1; sleep 2
  nav click '[data-testid="card"] [data-testid="photo-load"]'; sleep 3; node "$NAVJS" wait '[data-testid="card"] [data-testid="gallery"]' >> "$OUT/nav.txt" 2>&1
  nav click '[data-testid="card"] [data-testid="gallery"]'; sleep 5
  local g1 g2 g3 gs=ok; g1=$(ev "(document.querySelector('[data-testid=viewer-count]')||{}).textContent||'none'")
  sleep 2; shotof "$OUT/a3-gallery__$TAG.png" 'ion-modal.viewer [data-testid=viewer-count]' || gs=WRONG
  ev "document.querySelector('ion-modal.viewer [data-testid=viewer-next]').click(), 'ok'" > /dev/null; sleep 3
  g2=$(ev "(document.querySelector('[data-testid=viewer-count]')||{}).textContent||'none'")
  ev "document.querySelector('ion-modal.viewer [data-testid=viewer-close]').click(), 'ok'" > /dev/null; sleep 3
  g3=$(ev "document.querySelector('ion-modal.viewer:not(.overlay-hidden)') ? 'open' : 'closed'")
  case "$g1|$g2|$g3|$gs" in "1 / "*"|2 / "*"|closed|ok") a3 "gallery (app's viewer)" PASS "$g1 -> $g2 -> $g3; the frame = the viewer";; *) a3 "gallery (app's viewer)" FAIL "$g1 -> $g2 -> $g3; frame $gs";; esac
  guard_crash spot5
  # 5 «Автозавантаження фото» = «Вручну» (the select's dialog, tapped), then a card's cover waits with its button; back to Wi-Fi and mobile
  nav go /more/settings; nav wait '[data-testid="photos-mode"]'; nav click '[data-testid="photos-mode"]'; sleep 2 # go-after-tap: the gallery tap opens the viewer modal; the wait proves the page (ios cloud_48 green ×4)
  # the radio and «OK» in two taps (one script doing both: OK read the choice before the radio had taken it - measured in WebKit)
  ev "(() => { const b = Array.from(document.querySelectorAll('ion-alert .alert-radio-button')); b[b.length - 1].click(); return 'ok'; })()" > /dev/null; sleep 1
  ev "(() => { const ok = document.querySelectorAll('ion-alert .alert-button'); ok[ok.length - 1].click(); return 'ok'; })()" > /dev/null; sleep 2
  # cloud_48 E23 (ios 47628986359 newest iPhone): ONE relay timeout on this read = «setting=» with the card already waiting -> `ask` (retries empty)
  local pm; pm=$(ask "(async () => JSON.parse((await Capacitor.Plugins.Preferences.get({ key: 'settings' })).value || '{}').photos || 'unknown')()")
  nav go /monasteries/37; sleep 4; v=$(ev "document.querySelectorAll('.ion-page:not(.ion-page-hidden) [data-testid=photo-wait]').length")
  shot "$OUT/a3-photos-manual__$TAG.png"
  [ "$pm" = manual ] && [ "${v:-0}" -gt 0 ] 2>/dev/null && a3 "photo setting «Вручну»" PASS "setting=$pm; the card waits: $v placeholder(s)" || a3 "photo setting «Вручну»" FAIL "setting=$pm; placeholders $v"
  nav go /more/settings; nav wait '[data-testid="photos-mode"]'; nav click '[data-testid="photos-mode"]'; sleep 2   # back to «Wi-Fi і мобільний» (PHOTO_MODES[1]) by the same dialog - go-after-tap: photos-mode opens a dialog, no route; the wait proves the page
  ev "(() => { document.querySelectorAll('ion-alert .alert-radio-button')[1].click(); return 'ok'; })()" > /dev/null; sleep 1
  ev "(() => { const ok = document.querySelectorAll('ion-alert .alert-button'); ok[ok.length - 1].click(); return 'ok'; })()" > /dev/null; sleep 2
  guard_crash spot6
  # 6 «Очистити збережені фото»: the space read (the gallery above saved photos), the button, its confirmation, the toast, the space after
  nav go /more/settings; sleep 3; local before after # go-after-tap: photos-mode opens a dialog, no route
  before=$(ev "(document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=photos-used]')||{}).textContent||'none'")
  nav click '[data-testid="photos-clear"]'; sleep 2; toast_watch
  ev "(document.querySelector('ion-alert [data-testid=photos-confirm-do]')||{}).click?.(), 'ok'" > /dev/null; sleep 4; shot "$OUT/a3-photos-clear__$TAG.png"
  case "$(toasts)" in *photos-cleared\|*) v=toast;; *) v=none;; esac; sleep 2
  after=$(ev "(document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=photos-used]')||{}).textContent||'none'")
  [ "$v" = toast ] && a3 "clear saved photos" PASS "$before -> $after, the toast shown" || a3 "clear saved photos" FAIL "$before -> $after, toast: $v"
  guard_crash spot7
  # 7 search + sorts: the directory's search narrows the list; «Публікації»: search, then the sort sheet -> «за переглядами»
  nav go /monasteries; node "$NAVJS" wait '[data-testid^="mrow-"]' >> "$OUT/nav.txt" 2>&1; sleep 2
  local n0 n1; n0=$(ev "document.querySelectorAll('.ion-page:not(.ion-page-hidden) [data-testid^=mrow-]').length")
  ev "(() => { const s = document.querySelector('.ion-page:not(.ion-page-hidden) ion-searchbar[data-testid=search]'); s.value = 'Лавра'; s.dispatchEvent(new CustomEvent('ionInput', { detail: { value: 'Лавра' } })); return 'ok'; })()" > /dev/null; sleep 3
  n1=$(ev "document.querySelectorAll('.ion-page:not(.ion-page-hidden) [data-testid^=mrow-]').length"); shot "$OUT/a3-search__$TAG.png"
  nav go /articles; nav wait '[data-testid="sort-open"]'; nav click '[data-testid="sort-open"]'; sleep 2
  ev "(document.querySelector('ion-action-sheet [data-testid=sort-views_week]') || {}).click?.(), 'ok'" > /dev/null; sleep 4
  local so; so=$(ev "(document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=sort-open]')||{}).dataset?.sort||'none'"); shot "$OUT/a3-sort__$TAG.png"
  [ "${n1:-0}" -gt 0 ] 2>/dev/null && [ "${n1:-0}" -lt "${n0:-0}" ] && [ "$so" = views_week ] && a3 "search + sort" PASS "list $n0 -> «Лавра» $n1; articles sort=$so" || a3 "search + sort" FAIL "list $n0 -> «Лавра» $n1; articles sort=$so"
  guard_crash spot8
  # 8 favourites survive a restart
  nav go /monasteries/242; node "$NAVJS" wait '[data-testid="fav"]' >> "$OUT/nav.txt" 2>&1
  [ "$(ev "(document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=fav]')||{}).dataset?.on")" = 1 ] || nav click '[data-testid="fav"]'; sleep 2
  # cloud_41 (A-133 C3): «Я тут був» on the same card, read back after the SAME restart below (the mark lives in the app's own table)
  [ "$(ev "(document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=visited]')||{}).dataset?.on")" = 1 ] || nav click '[data-testid="visited"]'; sleep 2
  # cloud_41 (NOTE 2): rows of 242 on the TOP page (the last shown), read until the page has settled (<= 3 reads, 2 s apart)
  launch; nav go /more/favourites; sleep 3; local k; for k in 1 2 3; do
    v=$(ev "(() => { const ps = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)')).filter((e) => e.querySelector('[data-testid=fav-empty], [data-testid^=mrow-]')); const top = ps[ps.length - 1]; return top ? top.querySelectorAll('[data-testid=mrow-242]').length + (ps.length > 1 ? ' (' + ps.length + ' pages shown)' : '') : 'no page'; })()")
    case "$v" in 1|'1 ('*) break;; esac; sleep 2; done; shot "$OUT/a3-favourites__$TAG.png"
  # cloud_41 ios run 44243995446 (iOS 16.4 iPad): «1 (3 pages shown)» - the remote hand's `go` (pushState + popstate) leaves earlier pages in the
  # DOM without `ion-page-hidden` (Home's «near me» lists 242 too: the old «rows of 242: 2»); the TOP page decides, the page count is written
  case "$v" in 1|'1 ('*) a3 "favourites after a restart" PASS "card 242 listed once on the top page after terminate + launch: $v";; *) a3 "favourites after a restart" FAIL "rows of 242 on the top page: $v";; esac
  # cloud_41 (A-133 C3): «Я тут був» after the same restart - «Ще -> Я тут був»: the row of 242 and «Відвідано 1 з N»
  nav go /more/visited; sleep 3; for k in 1 2 3; do
    v=$(ev "(() => { const ps = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)')).filter((e) => e.querySelector('[data-testid=visited-count]')); const top = ps[ps.length - 1]; return top ? top.querySelectorAll('[data-testid=mrow-242]').length + ' | ' + top.querySelector('[data-testid=visited-count]').textContent : 'no page'; })()")
    case "$v" in '1 | Відвідано '*' з '*) break;; esac; sleep 2; done; shot "$OUT/a3-visited__$TAG.png"
  case "$v" in '1 | Відвідано '*' з '*) a3 "«Я тут був» after a restart" PASS "$v";; *) a3 "«Я тут був» after a restart" FAIL "${v:-no answer}";; esac
  a3 "quick actions on the icon" NOT-PROVABLE "a Home Screen gesture (long press) has no simctl command - the owner's iPhone (PHONE_TEST_BACKLOG cloud_41); the router = the browser ring (quick-cold-* / quick-warm-*)"
  a3 "the store's rating window" NOT-PROVABLE "StoreKit decides alone whether it shows - the rule = unit reviewAsk, the moment = the browser ring (review-moment)"
  guard_crash spot9
  # 9 a link inside an article opens the linked article in the app (R-39: 1832 -> 1833)
  nav go "/articles?id=1832"; node "$NAVJS" wait '[data-testid="article"] .card__title' >> "$OUT/nav.txt" 2>&1; sleep 2
  nav click '[data-testid="article"] .aview__body a[href*="1833"]'; sleep 4; v=$(node "$NAVJS" url)
  [ "${v#*id=1833}" != "$v" ] && a3 "link inside an article" PASS "1832 -> $v" || a3 "link inside an article" FAIL "1832 -> $v"
  guard_crash spot10
  # 10 the dark theme by the system (the app on «system»)
  nav go /more/settings; nav wait '[data-testid="theme-system"]'; nav click '[data-testid="theme-system"]'; sleep 1 # go-after-tap: after the in-text link the wait proves the page drew (ios cloud_48 green ×4)
  xcrun simctl ui "$U" appearance dark; sleep 3; nav go /home; sleep 3; v=$(check theme); shot "$OUT/a3-dark__$TAG.png"
  xcrun simctl ui "$U" appearance light; sleep 2
  [ "$v" = dark ] && a3 "dark theme (system)" PASS "the system dark -> the app $v" || a3 "dark theme (system)" FAIL "the system dark -> the app $v"
  guard_crash spot11
  # 11 the largest text (Dynamic Type, accessibility XXXL): what the WebView's text does; the home must not overflow sideways
  xcrun simctl ui "$U" content_size accessibility-extra-extra-extra-large; sleep 2; launch
  nav go /home; sleep 3
  v=$(ev "(() => { const fs = getComputedStyle(document.documentElement).fontSize; const ov = document.documentElement.scrollWidth > innerWidth + 1; return (ov ? 'FAIL' : 'PASS') + ' root font ' + fs + ', sideways overflow ' + ov + ', text-large ' + (document.documentElement.dataset.textLarge || '0'); })()")
  shot "$OUT/a3-font-largest__$TAG.png"; a3 "largest system text" "${v%% *}" "${v#* } (Dynamic Type accessibility-XXXL)"
  xcrun simctl ui "$U" content_size large; launch
  guard_crash spot12
  # 12 «Перевірити оновлення»: the App Store's answer under the row
  nav go /more/about; nav wait '[data-testid="about-update"]'; nav click '[data-testid="about-update"]'; sleep 6
  v=$(ev "(document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=about-update-note]')||{}).textContent||'none'"); shot "$OUT/a3-update__$TAG.png"
  [ "$v" != none ] && a3 "update check" PASS "«${v}»" || a3 "update check" FAIL "no answer under the row"
  guard_crash spot13
  # 13 the social block (A-120 (1)) and an outside link: «Про застосунок» -> Telegram -> the system's Safari view over the app
  nav go /more/about; sleep 2; nav scroll '[data-testid="social"]'; sleep 1; shot "$OUT/a3-social__$TAG.png"
  v=$(ev "Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden) [data-testid=social] a')).map((a) => a.textContent + '=' + a.getAttribute('href')).join(' ')")
  nav click '[data-testid="social-telegram"]'; sleep 6; shot "$OUT/a3-external__$TAG.png"
  case "$v" in *Telegram=https://t.me/inokinfo*Facebook=*Instagram=*) a3 "social block + outside link" PASS "$v; the Safari view = a3-external__$TAG.png";; *) a3 "social block + outside link" FAIL "$v";; esac
  launch
  guard_crash spot14
  # 14 A1 (A-124: «оцінки й лайки не ставляться» on iOS): a star and a like on article 1833 (it has comments) - the server's own answer read back
  nav go "/articles?id=1833"; node "$NAVJS" wait '[data-testid="article"] [data-testid="rating"]' >> "$OUT/nav.txt" 2>&1; sleep 4
  # ios run 1: the A2 offer («Повідомляти про нові публікації?») comes over the first opened article (as on Android) - read (the A2 evidence)
  # and answered «Ні, дякую» before the star
  OFFER14=$(ev "(() => { const a = Array.from(document.querySelectorAll('ion-alert.soft-ask--articles')).find((e) => !e.classList.contains('overlay-hidden')); return a ? 'offer: ' + a.querySelector('.alert-title')?.textContent + ' / ' + Array.from(a.querySelectorAll('.alert-button')).map((b) => b.textContent.trim()).join(' | ') : 'no offer'; })()")
  shotof "$OUT/a3-push-offer__$TAG.png" 'ion-alert.soft-ask--articles' > /dev/null
  answer_offers
  local r0 r1 rt v0 v1 vs
  r0=$(ev "(document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=star-5]')||{}).disabled ? 'cast before' : 'open'")
  ev "window.__inokLastCast = null, 'ok'" > /dev/null; toast_watch
  nav click '[data-testid="article"] [data-testid="star-5"]'; sleep 3
  rt=$(toasts)
  r1=$(ev "(() => { const s = document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=star-5]'); return (s && s.dataset.lit === '1' ? 'lit' : 'not lit') + '; server ' + (window.__inokLastCast || 'ok'); })()")
  shot "$OUT/a3-rating__$TAG.png"
  # A-127: a simulator has no App Attest (isSupported = false) - the ring checks the HONEST line there (`cast.ios`, never «try again»); the
  # live cast with an assertion is the owner's iPhone (PHONE_TEST_BACKLOG cloud_39), outside the lock
  case "$r1|$(honest "$rt")" in "not lit; server 403 integrity_required|yes") a3 "rating cast (A1)" PASS "$r0 -> $r1; the honest line «${rt}»";;
    *) a3 "rating cast (A1)" FAIL "$r0 -> $r1; toast «${rt}»";; esac
  nav scroll '[data-testid^="vote-up-"]'; sleep 2
  ev "window.__inokLastCast = null, 'ok'" > /dev/null
  v0=$(ev "(document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid^=vote-up-]')||{}).dataset?.mine || 'none'")
  nav click '[data-testid^="vote-up-"]'
  # cloud_43 (T14; ios 44907976664 newest iPhone: the status read EMPTY at a fixed +3 s): the status line (it lives 6 s) is WAITED for
  local _; vs=''; for _ in 1 2 3 4 5 6 7 8 9 10; do sleep 0.5
    vs=$(ev "(document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=vote-status]')||{}).textContent || ''"); [ -n "$vs" ] && break; done
  v1=$(ev "((document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid^=vote-up-]')||{}).dataset?.mine || 'none') + '; server ' + (window.__inokLastCast || 'ok')")
  shot "$OUT/a3-like__$TAG.png"
  case "$v0|$v1|$(honest "$vs")" in "n|n; server 403 integrity_required|yes") a3 "comment like (A1)" PASS "mine $v0 -> $v1; the honest line «${vs}»";;
    *) a3 "comment like (A1)" FAIL "mine $v0 -> $v1; «${vs}»";; esac
  a3 "App Attest cast (A1)" NOT-PROVABLE "no App Attest on a simulator (isSupported false) - the stars / like with an assertion: the owner's iPhone from TestFlight (A-127; unit appAttest.test.ts proves the client)"
  guard_crash spot15
  # 15 A2: the soft offer (read in spot 14) and «Ще → Сповіщення»
  v="$OFFER14"   # spot 14 met the offer over the first opened article - THE moment Android asks (a re-ask after a reset is not the rule)
  case "$v" in offer:*) a3 "notifications offer (A2)" PASS "$v (over the first opened article, as on Android)";; *) a3 "notifications offer (A2)" FAIL "$v";; esac
  ev "(() => { const b = Array.from(document.querySelectorAll('ion-alert.soft-ask--articles .alert-button')).pop(); b && b.click(); return 'ok'; })()" > /dev/null; sleep 2   # «Ні, дякую»
  nav go /more/notifications; sleep 3
  v=$(ev "(document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=push-status]')||{}).textContent || 'none'")
  shotof "$OUT/a3-notifications__$TAG.png" '[data-testid=push-list]' > /dev/null
  [ "$v" != none ] && a3 "«Сповіщення» screen (A2)" PASS "«${v}»" || a3 "«Сповіщення» screen (A2)" FAIL "no status line"
  a3 "system permission prompt + delivery (A2)" NOT-PROVABLE "a simulator shows no APNs prompt result / no FCM delivery - the owner's iPhone (PHONE_TEST_BACKLOG cloud_38)"
  # 16 A8 (A-124 «все, що забаговано»): EVERY screen of the app - the frame, its pixels (never blank), no crash, the page's title on top
  local sc path name
  for sc in home:/home monasteries:/monasteries card:/monasteries/242 map:/map streams:/streams articles:/articles article:/articles?id=1832 \
    more:/more settings:/more/settings sections:/more/sections tags:/more/tags 'tags_list:/more/tags/list?t=2927,2922' \
    favourites:/more/favourites language:/more/language notifications:/more/notifications commission:/more/commission \
    contacts:/more/commission?at=contacts eparchies:/more/eparchies eparchy:/more/eparchies/1 about:/more/about; do
    name="${sc%%:*}"; path="${sc#*:}"; guard_crash "a8-$name"
    # cloud_47 (ios 47228751803, T13): «Про Комісію» carries «Контакти» WITH its mini-map since 1.0.20 - a WebGL screen as «Контакти» itself
    case "$name" in map|eparchy|commission|contacts) AFTER_GL=1;; esac   # a WebGL map (or mini-map) on this screen
    nav go "$path"; sleep 5; [ "$name" = map ] && node "$NAVJS" drawn >> "$OUT/nav.txt" 2>&1
    answer_offers   # an A2 offer left open (a modal over every screen until answered - ios run 2's sheet): «Ні, дякую» before the frame
    v=$(ev "(() => { const pg = Array.from(document.querySelectorAll('ion-tabs ion-router-outlet > .ion-page')).filter((x) => !x.classList.contains('ion-page-hidden')).pop(); if (!pg) return 'no page';
      const t = Array.from(pg.querySelectorAll('[data-testid=page-title], ion-title')).find((e) => e.getClientRects().length > 0); const ov = document.documentElement.scrollWidth > innerWidth + 1;
      return (document.querySelector('[data-testid=crash]') ? 'CRASH' : 'ok') + ' title «' + ((t && t.textContent) || '').trim().slice(0, 40) + '» ' + (ov ? 'SIDEWAYS' : 'fits') + ' ' + location.pathname + location.search; })()")
    shot "$OUT/a8-${name}__$TAG.png"; local p; p=$("${PY:-python3}" -I "$ROOT/scripts/store_png.py" --paint "$OUT/a8-${name}__$TAG.png" 2>/dev/null || echo '?')
    # ios run 1 (cloud_39): «Мова» on an iPad is a white page with 3 rows - 99 % one colour is a sparse page, not a blank one; only 100 % is
    case "$p" in "BLANK (100%"*) ;; BLANK*) p="ok (sparse: ${p#BLANK })";; esac
    local ok8=no; case "$v|$p" in "ok title «"*"» fits "*"|ok"*) ok8=yes;; esac
    # A-127: a screen WITH a WebGL map (the map; the eparchy's and «Контакти»'s mini-maps) whose page stopped answering or painting is outside
    # the lock (ios run 2 of cloud_39: «Контакти» on the iPad 26.5 - no answer, white); its DOM checks count whenever the page answers
    # ios run 2 of cloud_40 (iOS 16.4 iPhone, the eparchy): «no page» with a 100 % white picture = the same GPU-less stop (the page in its
    # transition never painted); any other answer of these screens still counts
    local gl8=no; case "$name" in map) gl8=yes;; eparchy|commission|contacts) case "$v|$p" in "|"*|"no page|BLANK (100%"*) gl8=yes;; esac;; esac
    if [ "$gl8" = yes ] && [ "$ok8" = no ]; then
      a3 "screen $name (A8)" OUT "${v:-no answer from the page}; pixels $p - a WebGL map on this screen (A-127: outside the lock)"; else
    case "$v|$p|$AFTER_GL" in "ok title «"*"» fits "*"|ok"*) a3 "screen $name (A8)" PASS "$v; pixels $p";;
      "ok title «"*"» fits "*"|1") a3 "screen $name (A8)" OUT "$v; pixels $p - the picture after a WebGL map (A-127: outside the lock; the DOM checks passed)";;
      *) a3 "screen $name (A8)" FAIL "$v; pixels $p";; esac
    fi
    case "$name" in map|eparchy|commission|contacts) reboot_sim;; esac   # a WebGL map on screen: the next frame from a fresh simulator (D12)
  done
  # cloud_45 (E8 of cloud_44, release ring 45052241324): the LAST spot - after the walk's own «Трансляції» (A8) met and answered the A2 offer
  # «Повідомляти, коли починається трансляція?»; opened earlier, that offer covered «Перевірка Apple» and «rating cast» (FAIL)
  # cloud_44 A-161 (3): the widget's live row - the address inokapp://tab/streams?play=<id> handed to the app's ONE link path (as the gallery links
  # above). Not `simctl openurl`: it raises the system's «Open in “inok.info”?» alert (no DOM; ios 45031613354 - the alert then blocked the next
  # spot); a widget's own Link opens with no alert (the owner's iPhone). «Трансляції», the stream's sheet on top (no DOM: the frame), closed
  nav go /home; sleep 2; answer_offers
  ev "(window.dispatchEvent(new CustomEvent('inok-url-open', { detail: 'inokapp://tab/streams?play=DWCj8tI47q4' })), 'ok')" > /dev/null; sleep 8
  v=$(ask "location.pathname"); shot "$OUT/a3-live-tap-sheet__$TAG.png"
  ev "Capacitor.Plugins.Browser.close().then(() => 'closed').catch(() => 'none')" > /dev/null; sleep 3
  local after; after=$(ask "location.pathname"); shot "$OUT/a3-live-tap-back__$TAG.png"
  if [ "$v" = /streams ] && [ "$after" = /streams ]; then a3 "live tap -> «Трансляції» + the stream (A-161 (3))" PASS "the address -> $v; sheet closed -> $after"; else a3 "live tap -> «Трансляції» + the stream (A-161 (3))" FAIL "the address -> $v; after $after"; fi
  a3 "VoiceOver" NOT-PROVABLE "the simulator has no VoiceOver - names / roles / order are the a11y tree of the same DOM (axe 0); the owner's iPhone"
  a3 "share sheet / call / directions (Apple Maps)" NOT-PROVABLE "system sheets and other apps - the owner's iPhone"
  a3_cloud46   # 1.0.19's own spots - after every older one (E8: a new spot goes last)
  a3_cloud47   # 1.0.20's own spots - last again
  a3_cloud48   # 1.0.21's own spots - last again
  a3_cloud49   # 1.0.22 part 1's own spots - last again
  a3_cloud50   # 1.0.23's own spots - last again
  a3_cloud54   # 1.0.26's own spots - last again
}

# ---- cloud_47 (1.0.20, A-138: every item re-checked on the iPhone's engine): the computed «back» light (A-187), the collapsed tag block
# (T5), the native comment sheet (R-71; its send needs App Attest = the owner's iPhone), «Літопис випробувань» newest first (R-72), «Ще» (599)
a3_cloud47() {
  local v
  guard_crash spot47
  launch; answer_offers
  nav go /articles; node "$NAVJS" wait '[data-testid^="arow-"]' >> "$OUT/nav.txt" 2>&1; sleep 2
  v=$(ask "(() => { const e = Array.from(document.querySelectorAll('[data-testid^=arow-]')).find((x) => x.getClientRects().length > 0); if (!e) return 'no row';
    const n = e.shadowRoot && e.shadowRoot.querySelector('.item-native') || e; const bg0 = getComputedStyle(n).backgroundColor; e.classList.add('row--back');
    const s = getComputedStyle(n); const r = s.backgroundColor + ' | ' + s.boxShadow; e.classList.remove('row--back'); return bg0 + ' -> ' + r; })()")
  case "$v" in *' -> '*'inset'*) a3 "back light: tint + 4 px bar (A-187)" PASS "$v";; *) a3 "back light: tint + 4 px bar (A-187)" FAIL "${v:-no answer}";; esac
  nav go "/articles?id=2869"; node "$NAVJS" wait '[data-testid="article-tags-head"]' >> "$OUT/nav.txt" 2>&1; sleep 2
  local t0 t1
  t0=$(ask "(() => { const h = Array.from(document.querySelectorAll('[data-testid=article-tags-head]')).find((x) => x.getClientRects().length > 0); return h ? h.getAttribute('aria-expanded') + ' ' + h.closest('section').querySelectorAll('.tagfold__chip').length : 'no block'; })()")
  t1=$(ask "(() => { const h = Array.from(document.querySelectorAll('[data-testid=article-tags-head]')).find((x) => x.getClientRects().length > 0); if (!h) return 'no block'; h.click();
    return new Promise((ok) => setTimeout(() => ok(h.getAttribute('aria-expanded') + ' ' + h.closest('section').querySelectorAll('.tagfold__chip').length), 600)); })()")
  shot "$OUT/a3-tags-open__$TAG.png"
  case "$t0|$t1" in 'false 0|true '[1-9]*) a3 "tag block collapsed, opens in place (T5)" PASS "$t0 -> $t1";; *) a3 "tag block collapsed, opens in place (T5)" FAIL "${t0:-no answer} -> ${t1:-no answer}";; esac
  local c1
  c1=$(ask "(() => { const b = Array.from(document.querySelectorAll('[data-testid=comment-add]')).find((x) => x.getClientRects().length > 0); if (!b) return 'no button'; b.click();
    return new Promise((ok) => setTimeout(() => { const m = document.querySelector('ion-modal[data-testid=comment-sheet]'); const open = !!m && !m.classList.contains('overlay-hidden') && !!m.querySelector('[data-testid=comment-name]');
      ok(open ? 'sheet ' + (m.querySelector('[data-testid=comment-rules-ok]') ? 'rules asked' : 'rules known') : 'no sheet'); }, 1500)); })()")
  shot "$OUT/a3-comment-sheet__$TAG.png"
  ev "(() => { const c = document.querySelector('ion-modal[data-testid=comment-sheet] [data-testid=comment-cancel]'); if (c) c.click(); return 'ok'; })()" > /dev/null; sleep 2
  case "$c1" in 'sheet '*) a3 "native comment sheet (R-71)" PASS "$c1 - sending needs App Attest (the owner's iPhone)";; *) a3 "native comment sheet (R-71)" FAIL "${c1:-no answer}";; esac
  nav go /articles/chronicle; node "$NAVJS" wait '[data-testid="chron-stats"]' >> "$OUT/nav.txt" 2>&1; sleep 2
  v=$(ask "(() => { const ds = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden) .chron__date')).slice(0, 4).map((e) => e.textContent.split('.').reverse().join('-'));
    const s = document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=chron-stats]'); return (s ? s.textContent : 'no stats') + ' | ' + ds.join(' ') + ' | ' + (ds.join() === ds.slice().sort().reverse().join() && ds.length ? 'desc' : 'NOT desc'); })()")
  shot "$OUT/a3-chronicle__$TAG.png"
  case "$v" in *'| desc') a3 "«Літопис випробувань» newest first (R-72)" PASS "$v";; *) a3 "«Літопис випробувань» newest first (R-72)" FAIL "${v:-no answer}";; esac
  nav go /more; node "$NAVJS" wait '[data-testid="more-list"]' >> "$OUT/nav.txt" 2>&1; sleep 2
  v=$(ask "Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden) [data-testid=more-list] ion-item[data-testid^=more-]')).map((e) => e.dataset.testid.replace('more-', '')).join(' ')")
  # cloud_48 (A-196, frame 28): «Інші розділи» first, «Особисте», ONE «Налаштування» row, «Про нас»; «Підтримати» when the config names it
  # cloud_49 T20 (A-233): «Мої цитати» third in «Особисте»; cloud_51 T10: «Мої закладки» after «Переглянуте» (screens more-order; RUN 2 FAIL here)
  case "$v" in 'sections favourites visited bookmarks quotes settings commission about'|'sections favourites visited bookmarks quotes settings commission about donate') a3 "«Ще» order (A-196 + A-233)" PASS "$v";;
    *) a3 "«Ще» order (A-196 + A-233)" FAIL "${v:-no answer}";; esac
}

# ---- cloud_48 (1.0.21, A-138): the web code's new screens in WKWebView, read on the LIVE export (R-77 live since 05.12.2026)
a3_cloud48() {
  local v
  guard_crash spot48
  launch; answer_offers
  # «Налаштування» (A-196 (3)): the moved controls in their order, the theme switch read back from there
  nav go /more/settings; node "$NAVJS" wait '[data-testid="settings-list"]' >> "$OUT/nav.txt" 2>&1; sleep 2
  v=$(ask "Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden) [data-testid=settings-list] > ion-item')).map((e) => e.dataset.testid.replace('more-', '')).join(' ')")
  shot "$OUT/a3-settings__$TAG.png"
  case "$v" in 'language theme awake notifications photos photos-clear incognito update') a3 "«Налаштування» (A-196)" PASS "$v";; *) a3 "«Налаштування» (A-196)" FAIL "${v:-no answer}";; esac
  # «Інші розділи» (A-196 (2) + A-282): five cards (calendar, map, eparchies, chronicle, tags), live numbers only for eparchies and tags, no chronicle count, no «НОВЕ»
  nav go /more/sections; node "$NAVJS" wait '[data-testid="section-tags-n"]' >> "$OUT/nav.txt" 2>&1; sleep 2
  v=$(ask "(() => { const pg = document.querySelector('.ion-page:not(.ion-page-hidden)'); const n = (k) => ((pg && pg.querySelector('[data-testid=section-' + k + '-n]')) || {}).textContent || '-';
    return (pg ? pg.querySelectorAll('.section-card').length : 0) + ' cards | ' + n('eparchies') + ' | ' + n('chronicle') + ' | ' + n('tags') + ' | badges ' + (pg ? pg.querySelectorAll('.section-card__badge').length : 0); })()")
  shot "$OUT/a3-sections__$TAG.png"
  case "$v" in '5 cards | '[0-9]*' | - | '[0-9]*' | badges 0') a3 "«Інші розділи» live numbers (A-196)" PASS "$v";; *) a3 "«Інші розділи» live numbers (A-196)" FAIL "${v:-no answer}";; esac
  # «Теги» (A-193, A-201): 2927 chosen -> the other sections grey, the bar's number; + 2922 -> the result's count line in ONE kind
  nav go /more/tags; node "$NAVJS" wait '[data-testid="tagchip-2927"]' >> "$OUT/nav.txt" 2>&1; sleep 2
  ev "(Array.from(document.querySelectorAll('[data-testid=tagchip-2927]')).find((x) => x.getClientRects().length > 0) || {}).click?.(), 'ok'" > /dev/null; sleep 4
  # cloud_48 E23 (ios 47628986359 oldest iPhone, iOS 18): the bar read 4 s after the tap said «Показати» without its number yet -> read again (<= 3)
  local _t; for _t in 1 2 3; do
  v=$(ask "(() => { const pg = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)')).pop(); if (!pg) return 'no page'; const st = Array.from(pg.querySelectorAll('[data-testid=tags-group-news] [data-state]')).map((e) => e.dataset.state);
    return location.search + ' | news ' + Array.from(new Set(st)).join(',') + ' | ' + ((pg.querySelector('[data-testid=tags-show]') || {}).textContent || 'no bar'); })()")
  case "$v" in *'| '*[0-9]*) break;; esac; sleep 3; done
  shot "$OUT/a3-tags-picker__$TAG.png"
  case "$v" in *'2927 | news other | '*[0-9]*) a3 "«Теги» picker: the section fixed (A-193)" PASS "$v";; *) a3 "«Теги» picker: the section fixed (A-193)" FAIL "${v:-no answer}";; esac
  nav go '/more/tags/list?t=2927,2922'; node "$NAVJS" wait '[data-testid="tags-result"] [data-testid^="arow-"]' >> "$OUT/nav.txt" 2>&1; sleep 3
  v=$(ask "(() => { const pg = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)')).pop(); if (!pg) return 'no page';
    return ((pg.querySelector('[data-testid=tagres-count]') || {}).textContent || 'no count') + ' | rows ' + pg.querySelectorAll('[data-testid^=arow-]').length + ' | share ' + pg.querySelectorAll('[data-testid=tagres-share]').length + ' ' + ((pg.querySelector('[data-testid=share-footer]') || { dataset: {} }).dataset.url || '-'); })()")
  shot "$OUT/a3-tags-result__$TAG.png"
  # A-201 (2): two tags share ONLY the selection's own site page (R-78 `site_url`, live since 05.12: ios 47531292535 «share 1») - none without it
  case "$v" in [1-9]*' | rows '[1-9]*' | share 0 '*|[1-9]*' | rows '[1-9]*' | share 1 https://inok.info/'*/tags/*) a3 "«Теги» result: count, rows, share = the selection's page (A-201)" PASS "$v";; *) a3 "«Теги» result: count, rows, share = the selection's page (A-201)" FAIL "${v:-no answer}";; esac
  # T8 (A-197 (2)): card 140's SHOWN cover = the export's `cover_large.sha256` (THE check coverSha, as the emulator run)
  nav go /monasteries/140; node "$NAVJS" wait '[data-testid="card"] .card__cover[data-photo="shown"]' >> "$OUT/nav.txt" 2>&1; sleep 3
  v=$(node "$NAVJS" check coverSha 2>/dev/null || true); shot "$OUT/a3-card140__$TAG.png"
  case "$v" in match*) a3 "card 140 cover = the export's sha256 (A-197)" PASS "$v";; MISMATCH*) a3 "card 140 cover = the export's sha256 (A-197)" FAIL "$v";; *) a3 "card 140 cover = the export's sha256 (A-197)" NOT-PROVABLE "${v:-no answer}";; esac
  # «Про Комісію» (A-195): the site's page button before «Контакти» (it opens Safari: the button's place and words are read, never tapped)
  # ios 47595614757 (oldest iPhone, iOS 18): «missing» 2 s after the go - the contacts block not drawn yet: BOTH waited, a «missing» asked once more
  nav go /more/commission; node "$NAVJS" wait '[data-testid="commission-about"]' >> "$OUT/nav.txt" 2>&1
  node "$NAVJS" wait '[data-testid="contacts-section"]' >> "$OUT/nav.txt" 2>&1; sleep 2
  local _ k
  # cloud_48 E23 (ios 47628986359 oldest iPhone): the page's contacts mini-map (WebGL, A-127) stopped the app answering (relay 504 x 3) ->
  # «no answer» = the app started afresh and the page read once more; a «missing» is asked once more as before
  for k in 1 2; do
  for _ in 1 2; do
  v=$(ask "(() => { const b = Array.from(document.querySelectorAll('[data-testid=commission-about]')).find((x) => x.getClientRects().length > 0); const c = Array.from(document.querySelectorAll('[data-testid=contacts-section]')).find((x) => x.getClientRects().length > 0);
    if (!b || !c) return 'missing'; return (b.compareDocumentPosition(c) & 4 ? 'before' : 'after') + ' | ' + b.textContent.trim(); })()")
  if [ "$v" != missing ]; then break; fi; sleep 4
  done
  if [ -n "$v" ] || [ "$k" = 2 ]; then break; fi
  launch; nav go /more/commission; node "$NAVJS" wait '[data-testid="commission-about"]' >> "$OUT/nav.txt" 2>&1
  node "$NAVJS" wait '[data-testid="contacts-section"]' >> "$OUT/nav.txt" 2>&1; sleep 2
  done
  case "$v" in 'before | '*'inok.info/about/'*) a3 "«Про Комісію» site button (A-195)" PASS "$v";; *) a3 "«Про Комісію» site button (A-195)" FAIL "${v:-no answer}";; esac
  # cloud_50 A-254: NO simulator reboot here - the mini-map keeps no GL context after its first frame, so this spot must pass as it is
  a3 "card social block (A-198)" NOT-PROVABLE "the live export sends social [] for every card on 05.12.2026 - the browser screens prove it on the fixture (card-social)"
}

# ---- cloud_49 (1.0.22 part 1, A-138): T1 the iCloud backup flag read back by the native side (getResourceValues)
a3_cloud49() {
  local v
  guard_crash spot49
  launch; answer_offers
  v=$(ask "(() => { const r = window.__inokNoBackup; return r ? 'set ' + r.set.join(' ') + ' | absent ' + r.absent.join(' ') : 'none'; })()")
  case "$v" in *'inokSQLite.db=true'*) a3 "T1 «inok» + photos out of the iCloud backup (A-232 (1))" PASS "$v";;
    *) a3 "T1 «inok» + photos out of the iCloud backup (A-232 (1))" FAIL "${v:-no answer}";; esac
  a3_cloud49_ra
}

# ---- cloud_49 part 3 (T14 / T15 / T16, A-222 / A-225 (2) / A-231 (1)): read aloud through the app's OWN engine (buffers -> AVAudioEngine):
# a publication -> «Слухати» -> the native `state` event says playing (the player's data-state) -> «Пауза» = paused -> ✕; the locked screen,
# Now Playing and the remote are the system's (NOT-PROVABLE here - the owner's iPhone, PHONE_TEST_BACKLOG). The newest iPhone also makes the
# T16 TEST recordings (scripts/tts_1022_inputs.json) -> tts_research-<device>/ (an artifact for CD; nothing published).
a3_cloud49_ra() {
  local uk en v p s
  uk=$(ask "Capacitor.Plugins.InokSpeech.hasVoice({ lang: 'uk' }).then((r) => String(r.ok))"); en=$(ask "Capacitor.Plugins.InokSpeech.hasVoice({ lang: 'en' }).then((r) => String(r.ok))")
  if [ "$uk" != true ]; then a3 "read aloud: «Слухати» plays (T14 / T15)" NOT-PROVABLE "no Ukrainian voice in this simulator (uk=$uk en=$en) - the app's message path is proven by Playwright ra-novoice"
  else
    node "$NAVJS" go "/articles?id=$ART" >> "$OUT/nav.txt" 2>&1; node "$NAVJS" wait '[data-testid="ra-listen"]' >> "$OUT/nav.txt" 2>&1
    node "$NAVJS" click '[data-testid="ra-listen"]' >> "$OUT/nav.txt" 2>&1; sleep 6
    v=$(ask "(() => { const b = document.querySelector('[data-testid=ra-bar]'); return b ? b.dataset.state + '#' + b.dataset.index : 'no bar'; })()")
    shot "$OUT/a3-readaloud__$TAG.png"
    p=$(ask "$(cat "$ROOT/scripts/ra_back.js")"); shot "$OUT/a3-ra-back__$TAG.png"
    case "$p" in ok*) a3 "read aloud: the way back from another screen (A-283)" PASS "$p";; *) a3 "read aloud: the way back from another screen (A-283)" FAIL "${p:-no answer}";; esac
    node "$NAVJS" click '[data-testid="ra-toggle"]' >> "$OUT/nav.txt" 2>&1; sleep 2
    p=$(ask "(document.querySelector('[data-testid=ra-bar]') || { dataset: {} }).dataset.state || 'no bar'")
    node "$NAVJS" click '[data-testid="ra-stop"]' >> "$OUT/nav.txt" 2>&1; sleep 2
    s=$(ask "document.querySelector('[data-testid=ra-bar]') ? 'bar' : 'gone'")
    case "$v|$p|$s" in playing#*'|paused|gone') a3 "read aloud: «Слухати» plays (T14 / T15)" PASS "after «Слухати» $v; «Пауза» $p; ✕ $s";;
      *) a3 "read aloud: «Слухати» plays (T14 / T15)" FAIL "after «Слухати» $v; «Пауза» $p; ✕ $s";; esac
  fi
  a3 "read aloud with the screen locked / Now Playing / a call / headphones out" NOT-PROVABLE "the simulator cannot lock or ring - the owner's iPhone (TestFlight)"
  if [ "$WHICH" = newest ] && [ "$TAG" = iphone ]; then
    local n js r wc
    for n in csg_marks csg_plain grc_mono; do
      js=$(python3 -I -c "import json,sys; d=json.load(open(sys.argv[1])); i=[x for x in d['items'] if x['name']==sys.argv[2]][0]; print('Capacitor.Plugins.InokSpeech.record(' + json.dumps({'text': i['text'], 'tag': i['tag'], 'name': 'ios_' + i['name']}, ensure_ascii=False) + ').then((r) => JSON.stringify(r))')" "$ROOT/scripts/tts_1022_inputs.json" "$n")
      r=$(ev "$js"); echo "t16 $n: $r" | tee -a "$OUT/tts_research.txt"
    done
    wc="$(xcrun simctl get_app_container "$U" "$BUNDLE" data 2>/dev/null || true)"
    if [ -n "$wc" ] && [ -d "$wc/Library/Caches/tts_research" ]; then mkdir -p "$OUT/tts_research-$TAG"; cp "$wc"/Library/Caches/tts_research/* "$OUT/tts_research-$TAG/" 2>/dev/null || true; fi
    echo "t16 files: $(ls "$OUT/tts_research-$TAG" 2>/dev/null | tr '\n' ' ')" | tee -a "$OUT/tts_research.txt"
  fi
}

# ---- cloud_50 (1.0.23, A-245 lesson: a native path is proven ON the device, never only in the browser). T1: a Scripture chapter OPENS
# with «Екран не гасне» ON (default), 10 s with no error view and no «InokBoot: error / rejection» console line, the idle timer really off
# (the plugin's own isKeptAwake = UIApplication.isIdleTimerDisabled); a planted render failure twice -> the next launch = Home + the card,
# usable in <= 2 taps (never a state only a reinstall clears).
errs50() { grep -a "InokBoot: error\|InokBoot: rejection" "$OUT/${TAG}_console.txt" 2>/dev/null | sed 's/.*InokBoot: //' | tail -n "+$((${1:-0} + 1))" | head -3 || true; }
a3_cloud50() {
  local v k e0 e s1 s2 u c u2
  guard_crash spot50
  launch; answer_offers
  e0=$(grep -ac "InokBoot: error\|InokBoot: rejection" "$OUT/${TAG}_console.txt" 2>/dev/null || true)
  node "$NAVJS" go /bible/mt/5 >> "$OUT/nav.txt" 2>&1 # the first navigation after the launch (E17 safe)
  node "$NAVJS" wait '[data-testid="bible-chapter"] [data-v]' >> "$OUT/nav.txt" 2>&1; sleep 10
  v=$(ask "(() => { const x = document.querySelector('[data-testid=crash], [data-testid=crash-screen], [data-testid=crash-note]'); return x ? 'ERROR ' + x.dataset.testid + ' ' + (x.dataset.code || '') : document.querySelectorAll('.ion-page:not(.ion-page-hidden) [data-testid=bible-chapter] [data-v]').length + ' verses'; })()")
  k=$(ask "Capacitor.Plugins.KeepAwake.isKeptAwake().then((r) => String(r.isKeptAwake)).catch((x) => 'error ' + x.message)")
  e=$(errs50 "${e0:-0}"); shot "$OUT/a3-chapter__$TAG.png"
  case "$v|$e" in [1-9]*' verses|') a3 "T1 a Scripture chapter opens, 10 s, no error (A-245)" PASS "$v; console clean";;
    *) a3 "T1 a Scripture chapter opens, 10 s, no error (A-245)" FAIL "${v:-no answer}; console [$e]";; esac
  [ "$k" = true ] && a3 "T1 keep-awake held in the chapter (isIdleTimerDisabled)" PASS "isKeptAwake=$k" || a3 "T1 keep-awake held in the chapter (isIdleTimerDisabled)" FAIL "isKeptAwake=${k:-no answer}"
  # WKWebView writes localStorage to disk LATER: a terminate right after setItem lost it on iOS 18 (mirror run 49236224678, none/none) -
  # wait, then prove the plant survived the relaunch (set again once if not)
  ev "(localStorage.setItem('inok.plant', 'render:/more/about'), 'planted')" > /dev/null; sleep 4
  launch; [ "$(ask "localStorage.getItem('inok.plant')")" = render:/more/about ] || { ev "(localStorage.setItem('inok.plant', 'render:/more/about'), 'planted')" > /dev/null; sleep 4; launch; }
  node "$NAVJS" go /more/about >> "$OUT/nav.txt" 2>&1; node "$NAVJS" wait '[data-testid="crash-screen"]' >> "$OUT/nav.txt" 2>&1 && s1=screen || s1=none; sleep 4 # the crash record reaches the disk (see above)
  launch; node "$NAVJS" go /more/about >> "$OUT/nav.txt" 2>&1; node "$NAVJS" wait '[data-testid="crash-screen"]' >> "$OUT/nav.txt" 2>&1 && s2=screen || s2=none; sleep 4
  shot "$OUT/a3-crash-screen__$TAG.png"
  ev "(localStorage.removeItem('inok.plant'), 'unplanted')" > /dev/null; sleep 4
  launch; u=$(ask "location.pathname"); node "$NAVJS" wait '[data-testid="crash-card"]' >> "$OUT/nav.txt" 2>&1 && c=card || c=none
  shot "$OUT/a3-safe-start__$TAG.png"
  ev "((document.querySelector('[data-testid=crash-card-close]') || {}).click?.(), 'closed')" > /dev/null; sleep 1
  ev "((document.querySelector('ion-tab-button[tab=more]') || {}).click?.(), 'more')" > /dev/null; sleep 3; u2=$(ask "location.pathname")
  if [ "$s1$s2" = screenscreen ] && [ "$u" = /home ] && [ "$c" = card ] && [ "$u2" = /more ]; then a3 "T1 crash -> relaunch -> Home usable in 2 taps (A-245 (3)(4))" PASS "$s1/$s2 -> $u + $c -> $u2"
  else a3 "T1 crash -> relaunch -> Home usable in 2 taps (A-245 (3)(4))" FAIL "$s1/$s2 -> ${u:-?} + $c -> ${u2:-?}"; fi
  # T2 (A-249 (1)): the phone dark + the app light -> the page's ink is the app's (black), color-scheme light
  xcrun simctl ui "$U" appearance dark 2>>"$OUT/nav.txt" || true
  launch; node "$NAVJS" go /more/settings >> "$OUT/nav.txt" 2>&1; node "$NAVJS" wait '[data-testid="theme-light"]' >> "$OUT/nav.txt" 2>&1
  ev "(document.querySelector('[data-testid=theme-light]').click(), 'light')" > /dev/null; sleep 2
  v=$(ask "(() => document.documentElement.style.colorScheme + '|' + getComputedStyle(document.body).color)()"); shot "$OUT/a3-theme-dark-phone-light-app__$TAG.png"
  ev "((document.querySelector('[data-testid=theme-system]') || {}).click?.(), 'system')" > /dev/null; sleep 1
  xcrun simctl ui "$U" appearance light 2>>"$OUT/nav.txt" || true
  case "$v" in 'light|rgb(0, 0, 0)') a3 "T2 the phone dark + the app light = the app's colours (A-249 (1))" PASS "$v";;
    *) a3 "T2 the phone dark + the app light = the app's colours (A-249 (1))" FAIL "${v:-no answer}";; esac
  # T7 (A-250): one-frame swap - Home's calendar 7 › + 7 ‹, a chapter 3 › + system Back (scripts/swap_walk.js, the same walk as Android)
  local walk w1 w2; walk="$(cat "$ROOT/scripts/swap_walk.js")"
  launch; node "$NAVJS" wait '[data-testid="calendar"] [data-testid="cal-heading"]' >> "$OUT/nav.txt" 2>&1
  w1=$(ask "($walk)('calendar', '[data-testid=cal-heading]', 'cal-day-next', 'cal-day-prev', 7, 'date')")
  shot "$OUT/a3-swap-home__$TAG.png"
  nav go /bible/mt/5; node "$NAVJS" wait '[data-testid="bible-chapter"] [data-v]' >> "$OUT/nav.txt" 2>&1; sleep 2
  w2=$(ask "($walk)('bible-chapter', '[data-v]', 'rd-next', '', 3, 'path')")
  case "$w1" in 'steps=14 stuck=0 '*'blank=0 off=0 iso=0 moved=0 '*) a3 "T7 calendar 7 days ›/‹ in one frame (A-250)" PASS "$w1";; *) a3 "T7 calendar 7 days ›/‹ in one frame (A-250)" FAIL "${w1:-no answer}";; esac
  case "$w2" in 'steps=3 stuck=0 '*'blank=0 off=0 iso=0 moved=0 '*'back=/bible/mt/7 '*) a3 "T7 chapter › in place, Back = previous (A-250)" PASS "$w2";; *) a3 "T7 chapter › in place, Back = previous (A-250)" FAIL "${w2:-no answer}";; esac
  # T5 (A-248): a quoted verse on this WKWebView - the 3 px underline, ❝ first, no ground; the toast with a button at 5 s; VoiceOver answer
  local q; nav go /bible/mt/5; node "$NAVJS" wait '[data-testid="bible-chapter"] [data-v]' >> "$OUT/nav.txt" 2>&1; sleep 2
  q=$(ask "$(cat "$ROOT/scripts/quote_check.js")"); shot "$OUT/a3-quote-underline__$TAG.png"
  case "$q" in 'n='[1-9]*' line=underline thick=3px mark=first bg=rgba(0,0,0,0) toast5s=shown reader=o'*) a3 "T5 quote underline + toast 5.5 s (A-248)" PASS "$q";; *) a3 "T5 quote underline + toast 5.5 s (A-248)" FAIL "${q:-no answer}";; esac
  # T3 (A-246) - cloud_50 R1 (CD acceptance of run 7): the step returns the selection FACTS (scripts/sel_facts.js, the same probe as the
  # browser test): (1) a Range planted by script, (2) the same with the native menu calls held back (the sim bundle's seam) - which side
  # loses it, (3) a REAL long press on a word of verse 5 (idb ui tap --duration, the action's idb step) - the gesture of the owner's iPhone.
  # The bar must show in (1) and (3); translators = 1 on iOS 17.4+ (the app started with Translation weak-linked)
  local sf f1 f2 f3 tr xy
  sf="$(cat "$ROOT/scripts/sel_facts.js")"
  f1=$(ask "${sf//__MODE__/plant}"); shot "$OUT/a3-selbar__$TAG.png"
  ev "(window.__inokSelNoNative = true, 'off')" > /dev/null
  f2=$(ask "${sf//__MODE__/plant}")
  ev "(window.__inokSelNoNative = false, getSelection().removeAllRanges(), 'on')" > /dev/null; sleep 1
  tr=$(ask "Capacitor.Plugins.InokQuote.translators().then((r) => String(r.n)).catch((x) => 'error ' + x.message)")
  f3="NOT-PROVABLE: no idb"
  if [ -n "${IDB:-}" ]; then
    xy=$(ask "${sf//__MODE__/arm}")
    if [[ "$xy" =~ ^[0-9]+,[0-9]+$ ]]; then
      (idb_companion --udid "$U" > "$OUT/idb_companion.txt" 2>&1 &) ; sleep 6
      "$IDB" connect localhost 10882 >> "$OUT/nav.txt" 2>&1
      "$IDB" ui tap --udid "$U" --duration 1.5 "${xy%,*}" "${xy#*,}" >> "$OUT/nav.txt" 2>&1 && { sleep 2; f3=$(ask "${sf//__MODE__/read}"); } || f3="NOT-PROVABLE: idb tap refused (nav.txt)"
      shot "$OUT/a3-selbar-press__$TAG.png"; pkill -f "idb_companion --udid $U" 2>/dev/null
    else f3="NOT-PROVABLE: no word at ${xy:-?}"; fi
  fi
  ev "(getSelection().removeAllRanges(), 'ok')" > /dev/null
  case "$f1|$tr" in 'bar=5 '*'|'[01]) a3 "T3 our selection bar - a planted range + translators (A-246)" PASS "$f1; translators=$tr";;
    *) a3 "T3 our selection bar - a planted range + translators (A-246)" FAIL "${f1:-no answer}; translators=${tr:-?}";; esac
  case "$f2" in 'bar=5 '*) a3 "T3 facts - the same without the native menu calls (R1)" PASS "$f2";; *) a3 "T3 facts - the same without the native menu calls (R1)" FAIL "${f2:-no answer}";; esac
  case "$f3" in 'bar=5 '*) a3 "T3 our selection bar - a REAL long press (R1)" PASS "$f3";; NOT-PROVABLE*) a3 "T3 our selection bar - a REAL long press (R1)" NOT-PROVABLE "${f3#NOT-PROVABLE: }";;
    *) a3 "T3 our selection bar - a REAL long press (R1)" FAIL "${f3:-no answer}";; esac
  # cloud_51 T9 (A-264 (2)): a plain TAP on the WORDS of verse 2 opens the verse menu, nothing selected (A-138: the same as the emulator's
  # t9-tap). A real finger = idb ui tap (no duration); without idb the page's own pointerdown + click at the same point (NOT a gesture proof)
  local t9xy t9 t9how="script click" t9js
  ev "(getSelection().removeAllRanges(), document.querySelector('[data-testid=qpick-close]')?.click(), 'ok')" > /dev/null; sleep 1
  # RUN 2 lesson (emulator API 31): the point read while the reader's header was coming back -> read until two reads 1 s apart agree
  t9js="(() => { const e = document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=rv-2]'); if (!e) return 'none'; e.scrollIntoView({ block: 'center' }); const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.data.trim().length > 12 && !n.parentElement.closest('button')) break; if (!n) return 'none'; const r = document.createRange(); r.selectNodeContents(n); const q = r.getClientRects()[0]; return Math.round(q.left + Math.min(40, q.width / 2)) + ',' + Math.round(q.top + q.height / 2); })()"
  t9xy=$(ask "$t9js"); local t9b="";  for _ in 1 2 3 4 5; do sleep 1; t9b=$(ask "$t9js"); [ "$t9b" = "$t9xy" ] && break; t9xy="$t9b"; done
  sleep 1
  if [ -n "${IDB:-}" ] && [[ "$t9xy" =~ ^[0-9]+,[0-9]+$ ]]; then
    (idb_companion --udid "$U" > "$OUT/idb_companion_t9.txt" 2>&1 &) ; sleep 6
    "$IDB" connect localhost 10882 >> "$OUT/nav.txt" 2>&1
    "$IDB" ui tap --udid "$U" "${t9xy%,*}" "${t9xy#*,}" >> "$OUT/nav.txt" 2>&1 && t9how="idb tap"; sleep 2; pkill -f "idb_companion --udid $U" 2>/dev/null
  fi
  if [ "$t9how" = "script click" ] && [[ "$t9xy" =~ ^[0-9]+,[0-9]+$ ]]; then
    ev "(() => { const x = ${t9xy%,*}, y = ${t9xy#*,}; const el = document.elementFromPoint(x, y); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x, clientY: y })); el.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y, detail: 1 })); return 'clicked'; })()" > /dev/null; sleep 2
  fi
  t9=$(ask "(() => { const h = document.querySelector('[data-testid=qpick-head]'); return (h ? h.textContent : 'no menu') + ' sel=' + getSelection().toString().trim().length + ' lit=' + Array.from(document.querySelectorAll('.rv--pick')).map((e) => e.dataset.v).join(','); })()")
  shot "$OUT/a3-verse-tap__$TAG.png"
  case "$t9" in *':2 '*'sel=0 lit=2') a3 "T9 a tap on a verse's words = the verse menu (A-264 (2))" PASS "$t9how: $t9";; *) a3 "T9 a tap on a verse's words = the verse menu (A-264 (2))" FAIL "$t9how at ${t9xy:-?}: ${t9:-no answer}";; esac
  ev "(document.querySelector('[data-testid=qpick-close]')?.click(), 'ok')" > /dev/null
  # cloud_51 T10 (A-264): a bookmark made through the verse menu is in «inok_user» after a relaunch (the same step as the emulator's t10-kept)
  local b1 b2
  b1=$(ask "(() => { const t = document.querySelector('.ion-page:not(.ion-page-hidden) [data-testid=rv-2]'); if (!t) return 'no verse'; t.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: 1, clientY: 1 })); return new Promise((ok) => setTimeout(() => { const b = document.querySelector('[data-testid=qpick-mark]'); if (!b) return ok('no Закладка'); b.click(); let k = 0; const w = () => { const d = document.querySelector('[data-testid=bm-new-top-done]'); if (!d) return ++k > 24 ? ok('no sheet') : setTimeout(w, 250); d.click(); setTimeout(() => ok(document.querySelectorAll('.ion-page:not(.ion-page-hidden) [data-testid=bm-mark-2]').length + ' ribbon'), 1500); }; setTimeout(w, 250); }, 800)); })()")
  shot "$OUT/a3-bookmark-made__$TAG.png"
  launch; nav go /bible/mt/5; node "$NAVJS" wait '[data-testid="bible-chapter"] [data-v]' >> "$OUT/nav.txt" 2>&1; sleep 3
  b2=$(ask "document.querySelectorAll('.ion-page:not(.ion-page-hidden) [data-testid=bm-mark-2]').length + ' ribbon after the relaunch'")
  shot "$OUT/a3-bookmark-kept__$TAG.png"
  case "$b1|$b2" in '1 ribbon|1 ribbon after the relaunch') a3 "T10 a bookmark kept over a relaunch (A-264)" PASS "$b1; $b2";; *) a3 "T10 a bookmark kept over a relaunch (A-264)" FAIL "${b1:-no answer}; ${b2:-no answer}";; esac
  local bs; launch; nav go /bible; node "$NAVJS" wait '[data-testid="bs-field"]' >> "$OUT/nav.txt" 2>&1; sleep 2
  bs=$(ask "$(cat "$ROOT/scripts/bsearch_check.js")"); shot "$OUT/a3-bsearch__$TAG.png"
  if [ "${bs%% *}" = ok ]; then a3 "T4 Scripture search first <= 1.5 s, next <= 300 ms (A-247)" PASS "$bs"; else a3 "T4 Scripture search first <= 1.5 s, next <= 300 ms (A-247)" FAIL "${bs:-no answer}"; fi
  # T6 (A-249): Apple's voices per language; a reading with the chosen voice (console «InokSpeech start ... now=<id>»); a gone voice -> missing
  local vc vid
  vc=$(ask "$(cat "$ROOT/scripts/voice_check.js")"); vid=${vc##*id=}; sleep 1
  if echo "$vc" | grep -q 'en=[1-9][0-9]* .*pick=ok gone=missing' && grep -aq "now=$vid" "$OUT/${TAG}_console.txt" 2>/dev/null; then a3 "T6 voices + the chosen voice used (A-249)" PASS "$vc"
  else a3 "T6 voices + the chosen voice used (A-249)" FAIL "${vc:-no answer}; console now=${vid:-?} $(grep -ac "InokSpeech start" "$OUT/${TAG}_console.txt" 2>/dev/null || echo 0) lines"; fi
}

# ---- cloud_54 (1.0.26). A-309: the screen is held in a publication too, not on a list, and not with the switch of «Налаштування» off. A-306 / A-307:
# an address without its app = the native «false» and the in-app window (the way «true» = the owner's phones; maps.apple.com = a fact, no gate).
# A-316 (2): the place of the simulator is exact - one decimal, as before. T7: the three pictures of /app/versions/ (the newest iPhone).
a3_cloud54() {
  local v k1 k2 k3 _
  guard_crash spot54
  launch; answer_offers
  nav go /articles; node "$NAVJS" wait '[data-testid^="arow-"]' >> "$OUT/nav.txt" 2>&1; sleep 2; k1=$(ask "Capacitor.Plugins.KeepAwake.isKeptAwake().then((r) => String(r.isKeptAwake))")
  nav go "/articles?id=$ART"; node "$NAVJS" wait '[data-testid="article"] .card__title' >> "$OUT/nav.txt" 2>&1; sleep 4; answer_offers; k2=$(ask "Capacitor.Plugins.KeepAwake.isKeptAwake().then((r) => String(r.isKeptAwake))")
  nav go /more/settings; node "$NAVJS" wait '[data-testid="awake-toggle"]' >> "$OUT/nav.txt" 2>&1; sleep 2
  ev "(Array.from(document.querySelectorAll('[data-testid=awake-toggle]')).find((e) => e.getClientRects().length > 0).click(), 'off')" > /dev/null; sleep 2
  nav go "/articles?id=$ART"; node "$NAVJS" wait '[data-testid="article"] .card__title' >> "$OUT/nav.txt" 2>&1; sleep 4; k3=$(ask "Capacitor.Plugins.KeepAwake.isKeptAwake().then((r) => String(r.isKeptAwake))")
  nav go /more/settings; node "$NAVJS" wait '[data-testid="awake-toggle"]' >> "$OUT/nav.txt" 2>&1; sleep 2
  ev "(Array.from(document.querySelectorAll('[data-testid=awake-toggle]')).find((e) => e.getClientRects().length > 0).click(), 'on')" > /dev/null; sleep 2
  if [ "$k1$k2$k3" = falsetruefalse ]; then a3 "«Екран не гасне» in a publication (A-309)" PASS "list=$k1, publication=$k2, the switch off=$k3"; else a3 "«Екран не гасне» in a publication (A-309)" FAIL "list=${k1:-?}, publication=${k2:-?}, the switch off=${k3:-?}"; fi
  v=$(ask "Promise.all(['https://waze.com/ul?ll=50.4,30.5&navigate=yes', 'https://www.google.com/maps/dir/?api=1&destination=50.4,30.5'].map((url) => Capacitor.Plugins.InokOpen.open({ url }).then((r) => String(r.ok)))).then((r) => r.join(' ')).catch((e) => 'error ' + e.message)")
  if [ "$v" = 'false false' ]; then a3 "a route without its app = the in-app window (A-306)" PASS "Waze, Google Maps: $v"; else a3 "a route without its app = the in-app window (A-306)" FAIL "${v:-no answer}"; fi
  if [ "$TAG $WHICH" = 'iphone newest' ]; then
    ev "(async () => { const P = Capacitor.Plugins.Preferences; const v = (await P.get({ key: 'settings' })).value; await P.set({ key: 'settings', value: JSON.stringify(Object.assign(v ? JSON.parse(v) : {}, { theme: 'light', photos: 'any', awake: true, asked: ['articles', 'streams', 'hint_monastery', 'hint_article'], ownDevice: true })) }); return 'ok'; })()" > /dev/null; sleep 3
    launch; set_lang uk
    if v=$(versions_1026 "$OUT/history"); then a3 "the three pictures of /app/versions/ (T7)" PASS "cancel, awake, letters"; else a3 "the three pictures of /app/versions/ (T7)" FAIL "$v"; fi
  fi
  # last: Apple's own map may leave the app (a fact for the REPORT)
  v=$(ask "Capacitor.Plugins.InokOpen.open({ url: 'https://maps.apple.com/?daddr=50.4,30.5' }).then((r) => String(r.ok)).catch((e) => 'error ' + e.message)"); a3 "an address with its app (maps.apple.com)" NOT-PROVABLE "a fact, no gate: $v"
}

# ---- cloud_49 T7 (InokSite 773 (4), A-220 (6)) - PROOF ONLY, run on the v1.0.21 BUILD (ios.yml job `t7`): once the site's AASA lists
# /bible/ and /calendar/, every installed iPhone version receives those links. The system's hand-over is played through the bundle's own
# `inok-url-open` (the SAME deliver() as `appUrlOpen`, src/native/appLinks.ts of v1.0.21) - (a) the app running on Home, (b) a COLD start:
# the expression is queued at the relay BEFORE the launch, so the first poll of the new process hands the address over before any screen
# listens (the early path). Judged: one hand-over, NO further `appUrlOpen` from the system while the in-app browser shows the site (no
# loop), the in-app browser loaded the page (`browserPageLoaded`), no crash, the app on its screen after the browser closes.
T7_SET="(() => { const w = window, P = Capacitor.Plugins; w.__t7 = { handed: 0, system: 0, loaded: 0, closed: 0, t0: Date.now() };
  P.App.addListener('appUrlOpen', () => { w.__t7.system++; }); P.Browser.addListener('browserPageLoaded', () => { w.__t7.loaded++; });
  P.Browser.addListener('browserFinished', () => { w.__t7.closed++; });
  w.__t7.handed++; w.dispatchEvent(new CustomEvent('inok-url-open', { detail: 'T7URL' }));"
T7_STATE="(() => { const t = window.__t7 || {}; return 'handed=' + t.handed + ' system=' + t.system + ' loaded=' + t.loaded + ' closed=' + t.closed + ' | ' + location.pathname + ' | crash ' + (document.querySelector('[data-testid=crash]') ? 'YES' : 'no'); })()"
t7_judge() { # spot answer-during after-close
  case "$2" in 'handed=1 system=0 loaded='[1-9]*' | '*' | crash no') ;; *) a3 "$1" FAIL "during: ${2:-no answer} | after: ${3:-no answer}"; return;; esac
  case "$3" in *' | crash no') a3 "$1" PASS "during: $2 | after close: $3";; *) a3 "$1" FAIL "during: $2 | after: ${3:-no answer}";; esac
}
t7_proof() {
  local url k d a vid
  mkdir -p "$OUT/T7"
  echo "build under test: $(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$APP/Info.plist") ($(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$APP/Info.plist")) on iOS $RTV $TAG" | tee -a "$OUT/T7/t7.txt"
  for url in https://inok.info/bible/mt/5/ https://inok.info/calendar/2027-01-07/; do
    k=$(echo "$url" | cut -d/ -f4)
    # (a) the running app, on Home
    launch; answer_offers; nav go /; sleep 3
    vid="$OUT/T7/$k-running__$TAG.mp4"; xcrun simctl io "$U" recordVideo --codec=h264 --force "$vid" > /dev/null 2>&1 & local rec=$!
    sleep 2; ev "${T7_SET/T7URL/$url} return 'sent'; })()" >> "$OUT/T7/t7.txt"
    sleep 4; shot "$OUT/T7/$k-running-4s__$TAG.png"; sleep 8; shot "$OUT/T7/$k-running-12s__$TAG.png"
    d=$(ask "$T7_STATE")
    ev "Capacitor.Plugins.Browser.close().then(() => 'closed').catch(() => 'none')" > /dev/null; sleep 4
    a=$(ask "$T7_STATE"); shot "$OUT/T7/$k-running-closed__$TAG.png"
    kill -INT "$rec" 2>/dev/null; wait "$rec" 2>/dev/null
    echo "running $url | during: $d | after close: $a" >> "$OUT/T7/t7.txt"
    t7_judge "T7 $k link, app running (v1.0.21)" "$d" "$a"
    # (b) the cold start: the hand-over queued before the process exists
    xcrun simctl terminate "$U" "$BUNDLE" > /dev/null 2>&1 || true; sleep 2
    vid="$OUT/T7/$k-cold__$TAG.mp4"; xcrun simctl io "$U" recordVideo --codec=h264 --force "$vid" > /dev/null 2>&1 & rec=$!
    node "$NAVJS" eval "${T7_SET/T7URL/$url} return new Promise((ok) => setTimeout(() => ok('cold sent'), 50)); })()" >> "$OUT/T7/t7.txt" 2>&1 &
    local q=$!; sleep 1
    launch; wait "$q" 2>/dev/null
    sleep 10; shot "$OUT/T7/$k-cold-12s__$TAG.png"
    d=$(ask "$T7_STATE")
    ev "Capacitor.Plugins.Browser.close().then(() => 'closed').catch(() => 'none')" > /dev/null; sleep 4
    a=$(ask "$T7_STATE"); shot "$OUT/T7/$k-cold-closed__$TAG.png"
    kill -INT "$rec" 2>/dev/null; wait "$rec" 2>/dev/null
    echo "cold $url | during: $d | after close: $a" >> "$OUT/T7/t7.txt"
    t7_judge "T7 $k link, cold start (v1.0.21)" "$d" "$a"
  done
  grep -a 'InokBoot\|Browser\|appUrlOpen' "$OUT/${TAG}_console.txt" | tail -60 > "$OUT/T7/console_tail.txt" || true
}

# ---- cloud_46 (1.0.19): A-170 selection styles in WKWebView; A-183 Apple's map where our WebGL map cannot draw (the flag set by the ring)
a3_cloud46() {
  local v
  guard_crash spot46
  # A-170: the reading texts take the system's selection (computed in WebKit itself); a list row keeps A-142's held finger (no selection)
  # (cloud_46 E2, ring 45328638031: the card's route is a two-pane list on an iPad - the article's page is one page on every device; E6: the
  # live tap before PUSHED a route - `go` after it is read as Back (cloud_45 E2) - so a fresh start first)
  launch; answer_offers
  nav go "/articles?id=$ART"; node "$NAVJS" wait '[data-testid="article"] .aview__body' >> "$OUT/nav.txt" 2>&1; sleep 2
  v=$(ev "(() => { const u = (s) => { const e = Array.from(document.querySelectorAll(s)).find((x) => x.getClientRects().length > 0); return e ? getComputedStyle(e).webkitUserSelect || getComputedStyle(e).userSelect : 'missing'; };
    return [u('[data-testid=article] h1.card__title'), u('[data-testid=article] .aview__body'), document.documentElement.classList.contains('plt-mobile') ? 'plt-mobile' : 'no plt-mobile'].join(' / '); })()")
  nav go /monasteries; node "$NAVJS" wait '[data-testid^="mrow-"]' >> "$OUT/nav.txt" 2>&1; sleep 2
  local r; r=$(ev "(() => { const e = document.querySelector('.mrow'); return e ? getComputedStyle(e).webkitUserSelect || getComputedStyle(e).userSelect : 'missing'; })()")
  case "$v|$r" in 'text / text / plt-mobile|none') a3 "text selection styles (A-170)" PASS "article title / body / platform: $v; list row: $r";;
    *) a3 "text selection styles (A-170)" FAIL "article title / body / platform: $v; list row: $r";; esac
  # A-183: the A-182 flag of THIS app + OS version (what a real GL failure writes) -> the «Карта» tab = Apple's map with our houses
  local ver; ver=$(node -p "require('$ROOT/package.json').version")
  v=$(ev "(async () => { const i = await Capacitor.Plugins.Device.getInfo(); await Capacitor.Plugins.Preferences.set({ key: 'map_gl_failed', value: JSON.stringify({ app_version: '$ver', os_version: String(i.osVersion) }) }); return 'set ' + i.osVersion; })()")
  echo "A-183 flag: $v" >> "$OUT/nav.txt"
  launch; answer_offers
  nav go /map; sleep 6
  local st n; st=$(ev "Capacitor.Plugins.InokAppleMap.state().then((x) => JSON.stringify(x)).catch((e) => 'REJECT ' + String((e && e.message) || e))")
  n=$(ev "(document.querySelector('[data-testid=apple-map]') || { dataset: {} }).dataset.houses || 'none'")
  shot "$OUT/a3-apple-map__$TAG.png"
  xcrun simctl ui "$U" appearance dark; sleep 3; shot "$OUT/a3-apple-map-dark__$TAG.png"; xcrun simctl ui "$U" appearance light; sleep 2
  local nh hid; nh=$(printf '%s' "$st" | sed -n 's/.*"houses":\([0-9]*\).*/\1/p'); case "$st" in *'"hidden":false'*) hid=no;; *) hid=yes;; esac
  if [ -n "$nh" ] && [ "$nh" = "$n" ] && [ "$hid" = no ]; then a3 "Apple map when our map cannot draw (A-183)" PASS "native $st = the page's houses $n"
  else a3 "Apple map when our map cannot draw (A-183)" FAIL "native ${st:-no answer}; the page's houses $n"; fi
  # a web overlay over the map -> the native view hidden; closed -> shown
  local h1 h2; h1=$(ev "(async () => { const a = document.createElement('ion-alert'); a.header = 'ring'; a.buttons = ['OK']; a.id = 'ring-alert'; document.body.append(a); await a.present(); await new Promise((r) => setTimeout(r, 1500)); return JSON.stringify(await Capacitor.Plugins.InokAppleMap.state()); })()")
  h2=$(ev "(async () => { await document.getElementById('ring-alert').dismiss(); await new Promise((r) => setTimeout(r, 1500)); return JSON.stringify(await Capacitor.Plugins.InokAppleMap.state()); })()")
  case "$h1|$h2" in *'"hidden":true'*'|'*'"hidden":false'*) a3 "Apple map hides under a sheet (A-183 (3))" PASS "open: $h1; closed: $h2";;
    *) a3 "Apple map hides under a sheet (A-183 (3))" FAIL "open: $h1; closed: $h2";; esac
  # a pin's «›» -> the house card (the callout's own path, the pin selected on the map)
  v=$(ev "Capacitor.Plugins.InokAppleMap.selectForRing({ code: 242 }).then((x) => JSON.stringify(x))"); sleep 4
  local at; at=$(ev "location.pathname"); local gone; gone=$(ev "Capacitor.Plugins.InokAppleMap.state().then((x) => JSON.stringify(x))")
  shot "$OUT/a3-apple-map-card__$TAG.png"
  case "$v|$at|$gone" in '{"found":true}|/monasteries/242|'*'"hidden":true'*|'{"found":true}|/monasteries/242|{"exists":false}') a3 "Apple map pin -> the card (A-183 (2))" PASS "$v -> $at; the map then $gone";;
    *) a3 "Apple map pin -> the card (A-183 (2))" FAIL "$v -> $at; the map then $gone";; esac
  # A-186 (4), cloud_47: the card's «Показати на карті» (the person's own path: the button on the card the pin opened) -> Apple's map centred
  # on that pin with its callout open; asked again after the map moved away -> again
  local f1 f2
  v=$(ev "(() => { const b = Array.from(document.querySelectorAll('[data-testid=show-on-map]')).find((e) => e.offsetParent); if (!b) return 'no button'; b.click(); return 'clicked'; })()"); sleep 5
  f1=$(ev "Capacitor.Plugins.InokAppleMap.state().then((x) => JSON.stringify(x))")
  shot "$OUT/a3-apple-map-focus__$TAG.png"
  f2=$(ev "(async () => { await Capacitor.Plugins.InokAppleMap.selectForRing({ code: 111 }); await new Promise((r) => setTimeout(r, 3000));
    const b = Array.from(document.querySelectorAll('[data-testid=show-on-map]')).find((e) => e.offsetParent); if (!b) return 'no button'; b.click();
    await new Promise((r) => setTimeout(r, 4000)); return JSON.stringify(await Capacitor.Plugins.InokAppleMap.state()); })()")
  apple_near() { printf '%s' "$1" | python3 -c "import json,sys; d=json.loads(sys.stdin.read() or '{}'); print('yes' if d.get('selected')==$2 and abs(d.get('lat',0)-$3)<0.01 and abs(d.get('lon',0)-$4)<0.01 and d.get('hidden') is False else 'no')" 2>/dev/null || echo no; }
  if [ "$v" = clicked ] && [ "$(apple_near "$f1" 242 50.433 30.556)" = yes ] && [ "$(apple_near "$f2" 111 50.005 25.509)" = yes ]; then a3 "Apple map «Показати на карті» -> the pin, callout open (A-186 (4))" PASS "242: $f1; then 111: $f2"
  else a3 "Apple map «Показати на карті» -> the pin, callout open (A-186 (4))" FAIL "$v; 242: $f1; then 111: $f2"; fi
  ev "Capacitor.Plugins.Preferences.remove({ key: 'map_gl_failed' }).then(() => 'cleared')" >> "$OUT/nav.txt"
  launch; answer_offers   # the app as a person opens it (the map flag gone)
  # A-173 (C): the reminder's Live Activity - started by the app in the foreground (a reminder 2 h ahead), then ended (Activity.activities 1 -> 0)
  local la1 la2
  la1=$(ev "(async () => { const P = Capacitor.Plugins.InokCountdown; const w = { label: 'НАГАДУВАННЯ · inok.info', in: 'Трансляція почнеться через', started: 'Трансляція почалася — відкрити', open: 'Відкрити', cancel: 'Скасувати', channel: 'Відлік' };
    await P.sync({ items: [{ id: '3|ringcount1', channel_id: 3, video_id: 'ringcount1', at: Date.now() + 7200000, title: 'Божественна літургія', monastery: 'Свято-Успенська Почаївська Лавра' }], words: w, now: Date.now() });
    return JSON.stringify(await P.state()); })().catch((e) => 'REJECT ' + String((e && e.message) || e))")
  shot "$OUT/a3-live-activity__$TAG.png"
  la2=$(ev "(async () => { const P = Capacitor.Plugins.InokCountdown; await P.sync({ items: [], words: {}, now: Date.now() }); return JSON.stringify(await P.state()); })().catch((e) => 'REJECT ' + String((e && e.message) || e))")
  case "$la1|$la2" in *'"active":1'*'|'*'"active":0'*) a3 "reminder Live Activity 1 -> 0 (A-173 (C))" PASS "started: $la1; ended: $la2";;
    *'"enabled":false'*) a3 "reminder Live Activity 1 -> 0 (A-173 (C))" NOT-PROVABLE "Live Activities off on this simulator: $la1 / $la2 - the owner's iPhone";;
    *) a3 "reminder Live Activity 1 -> 0 (A-173 (C))" FAIL "started: $la1; ended: $la2";; esac
  a3_tray
}

# ---- cloud_46 (A-171 Part A, FUTURE_notifications_ios.md §5): the iPhone tray rules with `simctl push` (the app in the background, as a phone)
apns() { # file type extra-json-fields [category]
  local cat=""; [ -n "${4:-}" ] && cat=", \"category\": \"$4\""
  printf '{"Simulator Target Bundle":"%s","aps":{"alert":{"title":"inok.info","body":"ring %s"},"mutable-content":1%s},"type":"%s"%s}\n' "$BUNDLE" "$2" "$cat" "$2" "$3" > "$1"
}
a3_tray() {
  local v d st
  v=$(ev "Capacitor.Plugins.FcmTopics.trayState().then((x) => JSON.stringify(x)).catch((e) => 'REJECT ' + String((e && e.message) || e))")
  # (E8: a Swift dictionary's key order is random per launch - cloud_40's lesson: each word read on its own)
  case "$v" in *'"INOK_ARTICLE"'*) case "$v" in *'"INOK_MARK_READ"'*) a3 "category INOK_ARTICLE + «Позначити прочитаним» registered (A6)" PASS "$v";;
      *) a3 "category INOK_ARTICLE + «Позначити прочитаним» registered (A6)" FAIL "$v";; esac;;
    *) a3 "category INOK_ARTICLE + «Позначити прочитаним» registered (A6)" FAIL "${v:-no answer}";; esac
  d="$OUT/apns-$TAG"; mkdir -p "$d"
  apns "$d/live3.apns" stream_live ', "channel_id": "3", "video_id": "ring3"'
  apns "$d/live5.apns" stream_live ', "channel_id": "5", "video_id": "ring5"'
  apns "$d/art1.apns" article ', "id": "2869", "kind": "publication"' INOK_ARTICLE
  apns "$d/art2.apns" article ', "id": "2868", "kind": "publication"' INOK_ARTICLE
  xcrun simctl launch "$U" com.apple.Preferences > /dev/null 2>&1; sleep 3   # our app to the background (a notification shows in the tray)
  local f; for f in live3 live5 art1 art2; do xcrun simctl push "$U" "$BUNDLE" "$d/$f.apns" >> "$OUT/nav.txt" 2>&1; sleep 2; done
  shot "$OUT/a3-tray-pushed__$TAG.png"
  xcrun simctl launch "$U" "$BUNDLE" > /dev/null 2>&1; sleep 4   # back to the app (the same process: no restart)
  st=$(ev "Capacitor.Plugins.FcmTopics.trayState().then((x) => JSON.stringify(x.delivered))")
  echo "tray after simctl push: $st" >> "$OUT/nav.txt"
  case "$st" in *'"article":2'*'"stream_live":2'*|*'"stream_live":2'*'"article":2'*) ;;
    *) a3 "tray rules on iPhone (A2 / A3 / A5)" NOT-PROVABLE "delivered after 4 simctl pushes: ${st:-no answer} (the simulator shows pushes only with the notification permission granted - the A2 offer answered «no» in this walk; the owner's iPhone)"; return;; esac
  local s1 s2 s3
  s1=$(ev "Capacitor.Plugins.FcmTopics.liveChannels({ ids: ['3'] }).then(() => Capacitor.Plugins.FcmTopics.trayState()).then((x) => JSON.stringify(x.delivered))")
  s2=$(ev "Capacitor.Plugins.FcmTopics.consumedArticles({ ids: ['2869'] }).then(() => Capacitor.Plugins.FcmTopics.trayState()).then((x) => JSON.stringify(x.delivered))")
  s3=$(ev "Capacitor.Plugins.FcmTopics.consumedArticles({}).then(() => Capacitor.Plugins.FcmTopics.trayState()).then((x) => JSON.stringify(x.delivered))")
  case "$s1|$s2|$s3" in *'"stream_live":1'*'|'*'"article":1'*'|'*) case "$s3" in *'"article"'*) a3 "tray rules on iPhone (A2 / A3 / A5)" FAIL "live [3] -> $s1; opened 2869 -> $s2; Home seen -> $s3";;
      *'"stream_live":1'*) a3 "tray rules on iPhone (A2 / A3 / A5)" PASS "2 «ефір» + 2 articles; live [3] -> $s1; opened 2869 -> $s2; Home seen -> $s3";;
      *) a3 "tray rules on iPhone (A2 / A3 / A5)" FAIL "Home seen removed «ефір» too: $s3";; esac;;
    *) a3 "tray rules on iPhone (A2 / A3 / A5)" FAIL "live [3] -> $s1; opened 2869 -> $s2; Home seen -> $s3";; esac
  a3 "apns-collapse-id / apns-expiration / stream_ended background (A4 a, S1-S3)" NOT-PROVABLE "simctl push carries no APNs headers and wakes no background push reliably - the owner's iPhone (PHONE_TEST_BACKLOG cloud_46)"
}

# ---- the App Store set (newest runtime only): the frames of store_frames.txt, uk / ru / en, the LIVE export
appstore() { # set (iphone | iphone63 | ipad)
  local lang
  ev "(async () => { const P = Capacitor.Plugins.Preferences; const v = (await P.get({ key: 'settings' })).value;
    const s = Object.assign(v ? JSON.parse(v) : {}, { theme: 'light', photos: 'any', asked: ['articles', 'streams', 'hint_monastery', 'hint_article'], ownDevice: true });
    await P.set({ key: 'settings', value: JSON.stringify(s) }); return 'ok'; })()" > /dev/null
  sleep 3   # CD S402: the write reaches the store before the relaunch; photos_any (store_lib) reads the mode back per language
  launch
  # cloud_40 (A-129, C1): THE device's own layout numbers for the browser frames 04 / 05 - the safe-area insets (env), the root text size
  # (WKWebView follows -apple-system-body), the CSS viewport and the scale; the join (scripts/appstore_join.py) cuts the marks at THESE edges
  mkdir -p "$OUT/appstore"
  ev "(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.append(d); const c = getComputedStyle(d); const r = { top: parseFloat(c.paddingTop), right: parseFloat(c.paddingRight), bottom: parseFloat(c.paddingBottom), left: parseFloat(c.paddingLeft),
    rootPx: parseFloat(getComputedStyle(document.documentElement).fontSize), w: innerWidth, h: innerHeight, dpr: devicePixelRatio }; d.remove(); return JSON.stringify(r); })()" > "$OUT/appstore/insets-$1.json"
  for lang in uk ru en; do
    sim_lang "$lang"   # cloud_41 (NOTE 7): the simulator's OWN language = the status bar in the frame's language (a fresh boot)
    set_lang "$lang"; units_ok "$lang" || return 1
    # A-127: without the `join` frames of store_frames.txt - cloud_41 MEASURED it again natively from a FRESH simulator (ios 44251885403,
    # appstore ipad: all six files BLANK, «MAP NOT PAINTED»): a GPU-less runner cannot draw WebGL; the action's next step makes them (FRAMES §3a)
    STORE_NOJOIN=1 shoot_frames "$1" "$OUT/appstore/$lang/$1" "$lang" || return 1
    # cloud_52 T13a (FRAMES §5): the frames for the site only, on the 6.9" iPhone (<set>_extra, never uploaded)
    if [ "$1" = iphone ]; then STORE_NOJOIN=1 shoot_frames iphone_extra "$OUT/appstore/$lang/iphone_extra" "$lang" || return 1; fi
  done
}
# cloud_41 (NOTE 7 of REVIEW cloud_40): the status bar is the SYSTEM's, not the app's - the simulator's own language and region, then a boot
sim_lang() {
  local loc; case "$1" in uk) loc=uk_UA;; ru) loc=ru_RU;; *) loc=en_US;; esac
  xcrun simctl spawn "$U" defaults write -g AppleLanguages -array "$1" 2>>"$OUT/nav.txt" || true
  xcrun simctl spawn "$U" defaults write -g AppleLocale -string "$loc" 2>>"$OUT/nav.txt" || true
  reboot_sim
}

# one device of $1 (iPhone | iPhone63 | iPad) on RTID, booted, the app installed and started: 0 = started; 1 = no «home painted» / no remote
# hand; 2 = the loader refused the build (this runtime cannot start it); 4 = no device type
start_on() {
  DT="$(devtype "$1")"; [ -n "$DT" ] || { echo "::error::no $1 for $RTID"; return 4; }
  U="$(xcrun simctl create "inok-$TAG-$WHICH" "${DT%%|*}" "$RTID")"
  echo "== $TAG: ${DT#*|} on iOS $RTV ($U)" | tee -a "$OUT/runtimes.txt"
  xcrun simctl boot "$U"; xcrun simctl bootstatus "$U" -b > /dev/null
  xcrun simctl ui "$U" appearance light
  sb_override
  xcrun simctl location "$U" set 50.4344,30.5571 2>>"$OUT/nav.txt" || true   # the Lavra: «Поруч»
  xcrun simctl install "$U" "$APP"
  xcrun simctl privacy "$U" grant location "$BUNDLE" 2>>"$OUT/nav.txt" || true
  # cloud_46 (T9, CD S335 on artifact 45087016904: the 6.3" frames said «Місцезнаходження недоступне»): the place set AGAIN once the app's
  # permission exists - a simulator that had no location client yet may keep no fix from the first `set`
  xcrun simctl location "$U" set 50.4344,30.5571 2>>"$OUT/nav.txt" || true
  # cloud_44: a cold simulator's FIRST start may never paint (its caches build meanwhile) - ONE more launch, written down; never after a refusal
  local r; launch; r=$?
  if [ "$r" = 1 ]; then echo "launch $TAG: once more after a cold first start" >> "$OUT/nav.txt"; launch; r=$?; fi
  return "$r"
}

node "$ROOT/scripts/ios_relay.mjs" > "$OUT/relay.log" 2>&1 &
RELAY=$!
trap 'kill $RELAY 2>/dev/null' EXIT
RC=0
KINDS="iPhone iPad"; case "$DEV" in iphone) KINDS=iPhone;; iphone63) KINDS=iPhone63;; ipad) KINDS=iPad;; esac
for kind in $KINDS; do
  TAG="$(echo "$kind" | tr 'A-Z' 'a-z')"
  if [ "$WHICH" != oldest ]; then start_on "$kind"; LRC=$?
  else # A-169: the rungs from the lowest; the first whose simulator starts the build is «oldest» (written with every refusal before it)
    LRC=3; for v in $OLDEST_LADDER; do
      rung "$v" || continue
      FIRST_LAUNCH_DONE=""; start_on "$kind"; LRC=$?
      [ "$LRC" = 2 ] || break
      echo "== iOS $RTV: cannot start this Xcode's simulator build - $(grep -aE -m1 'Library not loaded|Symbol not found' "$OUT/${TAG}_console.txt" | cut -c1-200)" | tee -a "$OUT/runtimes.txt"
      mv "$OUT/${TAG}_console.txt" "$OUT/${TAG}_console-$RTV.txt"; xcrun simctl shutdown "$U" > /dev/null 2>&1; xcrun simctl delete "$U" > /dev/null 2>&1 || true
    done
    [ "$LRC" = 0 ] && echo "== chosen (oldest): $RTID ($RTV) - the lowest rung of «${OLDEST_LADDER}» that starts this Xcode's simulator build (A-169)" | tee -a "$OUT/runtimes.txt"
  fi
  case "$LRC" in
    0) ;;
    2|3) if [ "$WHICH" = oldest ]; then a3 "start" FAIL "no rung of ${OLDEST_LADDER} started the app (runtimes.txt: each rung's download / loader line)"
      else a3 "start" FAIL "the loader refused the build on iOS $RTV - ${TAG}_console.txt"; xcrun simctl shutdown "$U"; fi; RC=1; continue;;
    4) RC=1; continue;;
    *) a3 "start" FAIL "no «home painted» / no remote hand - ${TAG}_console.txt"; RC=1; xcrun simctl shutdown "$U"; continue;;
  esac
  a3 "start + live import" PASS "$(grep -a 'InokBoot' "$OUT/${TAG}_console.txt" | tail -2 | sed 's/.*InokBoot: //' | tr '\n' ';' | cut -c1-200)"
  # A-144 (cloud_43): a fresh simulator = an empty database -> the directory built into the app is imported first (no network wait)
  if grep -aq 'InokBoot: bundled export .* imported' "$OUT/${TAG}_console.txt"; then a3 "bundled directory (A-144)" PASS "$(grep -a 'InokBoot: bundled export' "$OUT/${TAG}_console.txt" | head -1 | sed 's/.*InokBoot: //')"
  else a3 "bundled directory (A-144)" FAIL "no «bundled export … imported» in ${TAG}_console.txt"; RC=1; fi
  case "$MODE" in walk|both) a3_walk;; t7) t7_proof;; esac
  case "$MODE" in appstore|both)
    appstore "$TAG" || { echo "App Store set STOPPED ($TAG): $(grep -E 'FAIL' "$OUT/nav.txt" | tail -1)" | tee -a "$OUT/demo.txt"; RC=1; };;
  esac
  xcrun simctl shutdown "$U" || true
done
if [ "$MODE" = appstore ] || [ "$MODE" = both ]; then
  "${PY:-python3}" -I "$ROOT/scripts/store_png.py" --appstore "$OUT/appstore" "$(echo "$KINDS" | tr 'A-Z' 'a-z')" | tee "$OUT/sizes.txt"
  store_summary | tee -a "$OUT/sizes.txt"
  # A-124 / E11: the set counts only when whole and every read-back clean (every summary line «…: 0»)
  grep -q 'store screenshots: PASS' "$OUT/sizes.txt" || RC=1
  grep -E ': [1-9][0-9]*$' "$OUT/sizes.txt" | grep -v '^on air' && RC=1
fi
# A-124: a walk with ANY FAIL spot is red - the TestFlight upload of this run waits for every simulator job to be green
if grep -q '| FAIL |' "$A3" 2>/dev/null; then echo "::error::A3: $(grep -c '| FAIL |' "$A3") spot(s) FAIL - $A3"; RC=1; fi
exit $RC
