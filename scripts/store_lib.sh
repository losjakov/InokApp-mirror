# shellcheck shell=bash
# store_lib.sh - THE shooting of a store frame (A-15): sourced by scripts/emu_store.sh (Google Play, the Android emulator) and
# scripts/ios_sim_tour.sh (the App Store, the iOS simulator). The frames = scripts/store_frames.txt; the read-backs = scripts/store_checks.mjs
# (through scripts/emu_nav.mjs: DevTools on Android, scripts/ios_relay.mjs on iOS). The caller defines before sourcing:
#   ROOT, S (log dir), ART (the article), capture <file> (the screen as a PNG), demo_all (the status bar in demo mode; may do nothing)
# Every rule of A-122 (B3) is read back per frame and a fault is written to $S/nav.txt with its own word (summed by store_summary).
NAVJS="$ROOT/scripts/emu_nav.mjs"
nav() { node "$NAVJS" "$@" >> "$S/nav.txt" 2>&1 || echo "nav $* failed" >> "$S/nav.txt"; }
# (RUN 3 of cloud_52: one empty answer, its cause thrown away - an empty one names it in the job's log now)
check() { local v e rc=0; e=$(mktemp); v=$(node "$NAVJS" check "$1" 2>"$e") || rc=$?; [ -n "$v" ] || echo "check $1: NO ANSWER (rc $rc): $(tail -n 1 "$e")" >&2; rm -f "$e"; [ -z "$v" ] || printf '%s\n' "$v"; return "$rc"; }
# a read-back polled until it says $2 (pictures arrive, a toast fades) - prints the last value; 1 = never
waitcheck() { local v="" _; for _ in $(seq 1 "${3:-20}"); do v=$(check "$1"); [ "$v" = "$2" ] && { echo "$v"; return 0; }; sleep 1.5; done; echo "$v"; return 1; }
# cloud_38 (the iOS simulator: after a WebGL map its picture stays white): STORE_SKIP / STORE_ONLY = a regex of frame names left out / kept
# cloud_52 T13a: the first field of a line = the comma list of its sets; STORE_NOJOIN=1 (the iOS simulator, no WebGL) = without the `join` frames
frames() { awk -F'|' -v s="$1" -v nj="${STORE_NOJOIN:-}" '!/^#/ && index("," $1 ",", "," s ",") && !(nj != "" && $6 == "join")' "$ROOT/scripts/store_frames.txt" | cut -d'|' -f2-5 | sed "s/\\\$ART/$ART/g" \
  | { if [ -n "${STORE_SKIP:-}" ]; then grep -vE "^[^|]*(${STORE_SKIP})"; else cat; fi; } | { if [ -n "${STORE_ONLY:-}" ]; then grep -E "^[^|]*(${STORE_ONLY})"; else cat; fi; }; }

set_lang() {
  # cloud_43 (T14; ios 44907976664 iphone63: «LANG FAIL ru» after a fixed 3 s): the switch is WAITED for (polled), the tap asked once more
  local _
  for _ in 1 2; do
    nav go /more/language; nav wait "[data-testid=\"lang-$1\"]"; nav click "[data-testid=\"lang-$1\"]"
    waitcheck lang "$1" 8 > /dev/null && return 0
  done
  echo "LANG FAIL $1" >> "$S/nav.txt"
}
set_theme() { # light | dark
  # cloud_40 (ios run 2, App Store iPhone): ONE tap lost to the remote hand's relay (connect ETIMEDOUT) left the theme dark - asked once more
  local d _
  for _ in 1 2; do
    nav go /more/settings; nav wait "[data-testid=\"theme-$1\"]"; nav click "[data-testid=\"theme-$1\"]"; sleep 2 # go-after-tap: the clicks before are the language / theme buttons, no route; the theme is read back
    d=$(check theme); [ "$d" = "$1" ] && return 0
  done
  echo "THEME FAIL $1 ($d)" >> "$S/nav.txt"
}
# A-75 (1): BEFORE a language is shot, the export's unit words of card 242 and the list are read back in it
units_ok() {
  # cloud_47 (ios 47228751803, App Store iPhone): ONE read-back lost to the relay = an EMPTY answer (card waited ok) - asked once more;
  # a WRONG answer is never asked again
  local r1 r2; nav go /monasteries/242; sleep 3; node "$NAVJS" wait '[data-testid="card"] .card__sub' >> "$S/nav.txt" 2>&1; r1=$(check units)
  [ -n "$r1" ] || { sleep 3; r1=$(check units); }
  nav go /monasteries; sleep 3; node "$NAVJS" wait '[data-testid^="mrow-"]' >> "$S/nav.txt" 2>&1; r2=$(check units)
  [ -n "$r2" ] || { sleep 3; r2=$(check units); }
  echo "units $1: card=$r1 list=$r2" >> "$S/demo.txt"
  [ "$r1" = ok ] && [ "$r2" = ok ] || { echo "UNITS FAIL $1: card=$r1 list=$r2" >> "$S/nav.txt"; return 1; }
}

shot_frame() { # file name path ready steps
  local f=$1 name=$2 path=$3 ready=$4 steps=${5:--} v crash clean want=clear
  # cloud_50 R2 (emulator 49399279578, the first image WITH a voice): the reading started by a raPara2 frame went on - its bar and «До місця
  # читання» lay over every later frame and language. Every frame starts with the reading stopped; only a raLead frame (cloud_51; raPara2 before) shows the bar
  node "$NAVJS" eval "((document.querySelector('[data-testid=ra-stop]') || {}).click?.(), 'stopped')" >> "$S/nav.txt" 2>&1; sleep 1
  nav go "$path"; sleep 3
  # cloud_50 R3 (Q16, ios run 7 iPad uk 01-home-dark: the first sync after a WebView death outlasted 15 s): a frame waits for the app's OWN
  # ready flag (the home blocks' `data-fetched` = their request answered) up to 120 s - the flag, not a clock, decides; MISSING after that
  node "$NAVJS" wait "$ready" 120 >> "$S/nav.txt" 2>&1 || echo "MISSING $f: $ready" >> "$S/nav.txt"
  if [ "$steps" != "-" ]; then node "$NAVJS" drawn >> "$S/nav.txt" 2>&1   # a map: the step AFTER the app's own fit
    local step; IFS=';' read -ra st <<< "$steps"
    for step in "${st[@]}"; do
      case "$step" in do:*) node "$NAVJS" "do" "${step#do:}" >> "$S/nav.txt" 2>&1 || echo "STEP FAIL $f: $step" >> "$S/nav.txt";; *) nav click "$step";; esac; sleep 2
    done
  fi
  # cloud_50 S402 (B, CLOUD_RULES 8b): a frame's reading left an unfinished place - its «Продовжити читання» card (the title in the language
  # of that pass) stood on the next passes' 01 / 07 (Play tablets ru / en); every frame: the cards dismissed, «Головна» at its top
  node "$NAVJS" "do" clearReading >> "$S/nav.txt" 2>&1 || echo "STEP FAIL $f: do:clearReading" >> "$S/nav.txt"
  demo_all; sleep 2
  node "$NAVJS" drawn >> "$S/nav.txt" 2>&1 || echo "NOT DRAWN $f" >> "$S/nav.txt"   # D61: MapLibre `idle`, never a timer
  v=$(waitcheck photos ok 30) || echo "PHOTOS FAIL $f: $v" >> "$S/nav.txt"         # A-122: every picture in view loaded
  case "$steps" in *do:parallels*|*do:newBookmark55*) want=dialog;; esac   # cloud_52: that frame IS its sheet, open - and nothing beside it
  v=$(waitcheck overlays "$want" 20) || echo "OVERLAY FAIL $f: $v" >> "$S/nav.txt"    # A-68 / A-122: nothing over the frame
  # cloud_52 T13a (FRAMES §4): the frame's own state (the button of the bar marked, what the screen must show); a screen with no `state:` = no line
  if grep -qE "^  '?${name#*-}'?: state\(|[ ,]'?${name#*-}'?: state\(" "$ROOT/scripts/store_checks.mjs"; then v=$(waitcheck "state:${name#*-}" ok 8) || echo "STATE FAIL $f: $v" >> "$S/nav.txt"; echo "state $f: $v" >> "$S/demo.txt"; fi
  # cloud_50 R2 (emulator 49399279578 ru phone 02: readerFrame answered on its 2nd ask and the chapter stood at verse 1 - no quote in view)
  case "$steps" in *do:readerFrame*) v=$(node "$NAVJS" eval "(() => { const pg = Array.from(document.querySelectorAll('.ion-page:not(.ion-page-hidden)')).filter((p) => p.querySelector('[data-testid=bible-chapter]')).pop(); const v = pg && pg.querySelector('[data-v=\"3\"] .q-u'); if (!v) return 'no mark'; const v3 = pg.querySelector('[data-v=\"3\"]'); const l = pg.querySelector('[data-testid=rd-line]'); const line = l ? l.getBoundingClientRect().bottom : 0; const r = v.getBoundingClientRect(); return v3.getBoundingClientRect().top >= line && r.bottom <= innerHeight - 80 ? 'in view' : 'out ' + Math.round(v3.getBoundingClientRect().top) + ' line ' + Math.round(line); })()" 2>>"$S/nav.txt"); v="${v#eval: }"
    echo "scripture quote $f: $v" >> "$S/demo.txt"; [ "$v" = "in view" ] || echo "SCRIPTURE FAIL $f: the quoted verse 3 $v" >> "$S/nav.txt";; esac
  case "$steps" in *do:raLead*) ;; *) v=$(node "$NAVJS" eval "document.querySelector('[data-testid=ra-bar]') ? 'bar' : 'none'" 2>>"$S/nav.txt"); v="${v#eval: }"
    [ "$v" = none ] || echo "READER FAIL $f: the read-aloud bar over a frame that does not read" >> "$S/nav.txt";; esac
  # cloud_51 T12 (SPEC §3): the lead's first paragraph lit under the title, «↓ До місця читання» never in view; «Трансляції» >= 1 live, nothing over it
  case "$steps" in *do:raLead*) v=$(check raLeadFrame); echo "raLead $f: $v" >> "$S/demo.txt"; [ "$v" = ok ] || echo "RA LEAD FAIL $f: $v" >> "$S/nav.txt";; esac
  case "$name" in *streams*) v=$(check streamsTop); echo "streams $f: $v" >> "$S/demo.txt"; case "$v" in ok*) ;; *) echo "STREAMS FAIL $f: $v" >> "$S/nav.txt";; esac;; esac
  case "$steps" in *do:fitLavras*) v=$(check lavras); echo "lavras $f: $v" >> "$S/demo.txt"; [ "$v" = ok ] || echo "LAVRAS FAIL $f: $v" >> "$S/nav.txt";; esac
  case "$steps" in *do:showSelected*) v=$(check articleTop); echo "articleTop $f: $v" >> "$S/demo.txt"; [ "$v" = ok ] || echo "ARTICLE TOP FAIL $f: $v" >> "$S/nav.txt";; esac
  case "$name" in *card*) v=$(check gallery); echo "gallery $f: $v" >> "$S/demo.txt"; [ "$v" = in-app ] || echo "GALLERY FAIL $f: $v" >> "$S/nav.txt";; esac
  case "$name" in *publications*) v=$(check kind); echo "kind $f: $v" >> "$S/demo.txt"; [ "$v" = publication ] || echo "KIND FAIL $f: $v" >> "$S/nav.txt";; esac
  case "$name" in 01-home-dark) v=$(check live); echo "live on air $f: $v" >> "$S/demo.txt";; esac
  case "$steps" in *do:wholeRows*) v=$(check rowsWhole); echo "rowsWhole $f: $v" >> "$S/demo.txt"; [ "$v" = ok ] || echo "ROWS CUT FAIL $f: $v" >> "$S/nav.txt";; esac
  case "$steps" in *do:showSelected*) v=$(check listTop); echo "listTop $f: $v" >> "$S/demo.txt"; [ "$v" = ok ] || echo "LIST TOP FAIL $f: $v" >> "$S/nav.txt";; esac
  case "$name" in *map*) v=$(check mapview); echo "mapview $f: $v" >> "$S/demo.txt"; [ "$v" = ok ] || echo "MAP VIEW FAIL $f: $v" >> "$S/nav.txt"
    v=$(check mapbox); [ "$v" = none ] || echo "$v" > "$f.maprect";; esac   # D16: store_png.py reads the box and refuses a canvas painted in part
  crash=$(check crash); [ "$crash" = none ] || echo "CRASH FAIL $f: $crash" >> "$S/nav.txt"   # E11: the crash screen is never a frame
  # CD S402 (emulator 49491576017 uk tablet7 07: the card came back while the reading went on) - dismissed again RIGHT before the check + shot
  node "$NAVJS" "do" clearReading >> "$S/nav.txt" 2>&1 || echo "STEP FAIL $f: do:clearReading" >> "$S/nav.txt"
  clean=$(check cleanTop); [ "$clean" = ok ] || echo "CLEAN FAIL $f: $clean" >> "$S/nav.txt"   # CLOUD_RULES 8b: no leftover card, home at its top, no location-off words
  # CD S406 Q1: the «Слухати» frame is shot with the voice GOING - resumed on the lead's first paragraph <= 1 s before the shot, then the same
  # RA LEAD read-backs once more (the voice must still be on that paragraph, the follow must not have moved the title)
  case "$steps" in *do:raLead*) v=$(check raPlay); echo "raPlay $f: $v" >> "$S/demo.txt"; case "$v" in playing*) ;; *) echo "RA LEAD FAIL $f: $v" >> "$S/nav.txt";; esac;; esac
  capture "$f"
  case "$steps" in *do:raLead*) v=$(check raLeadFrame); s2=$(node "$NAVJS" eval "document.querySelector('[data-testid=ra-bar]')?.getAttribute('data-state')" 2>>"$S/nav.txt"); s2="${s2#eval: }"
    echo "raLead after the shot $f: $v, $s2" >> "$S/demo.txt"; [ "$v|$s2" = "ok|playing" ] || echo "RA LEAD FAIL $f: after the shot $v, $s2" >> "$S/nav.txt";; esac
  # each verdict its own variable (CD S402: the crash verdict overwritten by cleanTop deleted every frame)
  # what the frame changed is put back before the next one: the sheet closed, the marks «Я тут був» taken off
  case "$steps" in *do:parallels*|*do:newBookmark55*) node "$NAVJS" "do" closeSheet >> "$S/nav.txt" 2>&1 || echo "STEP FAIL $f: do:closeSheet" >> "$S/nav.txt";; *do:visitLavras*) node "$NAVJS" "do" unvisitLavras >> "$S/nav.txt" 2>&1 || echo "STEP FAIL $f: do:unvisitLavras" >> "$S/nav.txt";; esac
  [ "$crash" = none ] || rm -f "$f"   # E11: a crash frame is not kept (the set is then short: store_png.py says FAIL)
}

# one set in one language: every frame of store_frames.txt for `set`, in its order; the «-dark» frames in the dark theme
# CD S402 (emulator 49491576017: every article frame «Фото завантажиться через Wi-Fi» - photos:'any' written into Preferences did not hold
# on a METERED network): the mode READ BACK, as stored AND as the app holds it, before each language's frames - not 'any' = the shoot stops
photos_any() { # label
  local p; nav go /more/settings; node "$NAVJS" wait '[data-testid="photos-mode"]' >> "$S/nav.txt" 2>&1; p=$(check photoMode)   # go-after-tap: the click before is set_lang's language button (units_ok goes on by routes), no route change
  echo "photos $1: $p" >> "$S/demo.txt"
  [ "$p" = "stored any app any" ] || { echo "PHOTOS MODE FAIL $1: $p" >> "$S/nav.txt"; return 1; }
}

shoot_frames() { # set dir lang
  local set=$1 d=$2 lang=$3 line name path ready steps
  mkdir -p "$d"
  # read first (adb / simctl inside the loop must not eat the list from stdin); a read loop, not mapfile - macOS bash 3.2 has none (ios run 2)
  photos_any "$set/$lang" || return 1
  FR=(); while IFS= read -r line; do FR+=("$line"); done < <(frames "$set")
  for line in "${FR[@]}"; do
    IFS='|' read -r name path ready steps <<< "$line"
    # cloud_41 (E): STORE_NOSCROLL=1 (the App Store set) = the frame as it opens - the home not scrolled to whole rows
    if [ -n "${STORE_NOSCROLL:-}" ]; then steps="${steps//;do:wholeRows/}"; steps="${steps//do:wholeRows;/}"; [ "$steps" = do:wholeRows ] && steps=-; fi
    case "$name" in *-dark) set_theme dark;; esac
    shot_frame "$d/$name.png" "$name" "$path" "$ready" "$steps"
    if [ "$name" = "${FR[0]%%|*}" ]; then # A-74 (4) fail fast: the FIRST frame of each language read back before the others are shot
      local l t want=light; l=$(check lang); t=$(check theme); case "$name" in *-dark) want=dark;; esac
      echo "first frame $set/$lang: lang=$l theme=$t" >> "$S/demo.txt"
      if [ "$l" != "$lang" ] || [ "$t" != "$want" ]; then echo "FIRST FRAME FAIL $set/$lang: lang=$l theme=$t (want $want)" >> "$S/nav.txt"; return 1; fi
    fi
    case "$name" in *-dark) set_theme light;; esac
    # A-78 4: the gold eye on the card and the stars' token on the article - read on the first of each
    if { [ "$name" != "${name/card/}" ] || [ "$name" != "${name/article/}" ]; } ; then
      local k; [ "$name" != "${name/card/}" ] && k=eye || k=stars
      if [ ! -e "$S/colours-$k.txt" ]; then local c; c=$(check "$k"); echo "first $name frame $set/$lang: $k=$c" | tee "$S/colours-$k.txt" >> "$S/demo.txt"
        [ "$c" = ok ] || { echo "COLOUR FAIL $set/$lang $name: $k=$c" >> "$S/nav.txt"; return 1; }; fi
    fi
  done
}

# the verdict lines of a store run (sizes.txt), each a count of one fault word of $S/nav.txt
store_summary() {
  local w
  for w in 'missing elements:MISSING' 'maps not drawn:NOT DRAWN' 'pictures not loaded / placeholders (A-122):PHOTOS FAIL' \
    'anything over a frame - dialog, toast, banner (A-122):OVERLAY FAIL' 'gallery not in the app on the card (A-122):GALLERY FAIL' \
    '«Публікації» not on «Статті» (A-122):KIND FAIL' 'language / theme switches not taken:LANG FAIL|THEME FAIL' \
    'unit words / first frames wrong:UNITS FAIL|FIRST FRAME FAIL' 'lavras cut / steps failed:LAVRAS FAIL|STEP FAIL' 'article top cut:ARTICLE TOP FAIL' \
    'colours wrong:COLOUR FAIL' 'crash screen in a frame (E11):CRASH FAIL' 'map view not on Ukraine / canvas not sized (D16):MAP VIEW FAIL' \
    'list beside the article starts on a cut row (NOTE 7):LIST TOP FAIL' 'a home frame ends on a cut row (NOTE 9):ROWS CUT FAIL' \
    'the state of a frame - the bar, the title, what must stand on it (cloud_52, FRAMES §4):STATE FAIL' 'an App Store map / eparchy frame not made or not joined (cloud_52, FRAMES §3a):JOIN FAIL' 'the read-aloud bar over a frame that does not read (cloud_50 R2):READER FAIL' 'the scripture frame without its quote in view (cloud_50 R2):SCRIPTURE FAIL' \
    'a leftover continue card / home not at its top / location-off words (CLOUD_RULES 8b):CLEAN FAIL' \
    'the photo mode not «any» after the restart (CD S402):PHOTOS MODE FAIL' \
    'the article frame without the lead lit under its title / «До місця читання» in view (cloud_51 T12):RA LEAD FAIL' \
    '«Трансляції» with no live channel or a question / toast / error (cloud_51 T12):STREAMS FAIL'; do
    echo "${w%%:*}: $(grep -cE "^(${w#*:})" "$S/nav.txt" 2>/dev/null || true)"
  done
  echo "on air at the minute of the frames: $(grep '^live on air' "$S/demo.txt" | sed 's/.*: //' | tr '\n' ' ')"
}

# cloud_54 T7 (SPEC §7.3): the three pictures of 1.0.26 for /app/versions/ (uk, light), shot by the walk itself (emu_1026.sh, ios_sim_tour.sh);
# the caller has set the language, the theme and the soft questions. <dir>/<key>.png; prints what is wrong, 1 = some frame is not clean
versions_1026() { # dir
  local line key path ready steps n0 bad="" k
  mkdir -p "$1"
  for line in 'letters|/bible/mt/5|[data-testid="bible-chapter"] [data-v="3"]|do:seedQuotes;do:seedBookmarks55;do:readerFrame' \
    'cancel|/bible/mt/5|[data-testid="bible-chapter"] [data-v="5"]|do:newBookmark55' 'awake|/more/settings|[data-testid="more-awake"]|do:awakeRow'; do
    IFS='|' read -r key path ready steps <<< "$line"
    for k in 1 2; do # a fault of the machine = the frame once more; twice = said
      n0=$(wc -l < "$S/nav.txt" 2>/dev/null || echo 0)
      shot_frame "$1/$key.png" "$key" "$path" ".ion-page:not(.ion-page-hidden) $ready" "$steps"
      bad=$(tail -n "+$((n0 + 1))" "$S/nav.txt" | grep -E '^(MISSING|NOT DRAWN|[A-Z ]*FAIL)' | head -2 | tr '\n' ';'); [ -n "$bad" ] || break
    done
    if [ -n "$bad" ] || [ ! -s "$1/$key.png" ]; then echo "$key: ${bad:-no picture}"; return 1; fi
  done
}
