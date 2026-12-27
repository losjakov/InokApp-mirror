import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error - a plain .mjs of scripts/ (no types; the screens import it the same way, outside tsconfig)
import { ACTIONS, CHECKS } from '../../scripts/store_checks.mjs';

// cloud_38 (E11, D16, REVIEW cloud_37 NOTE 7): a store frame is REFUSED when it shows the crash screen, when it is blank (one colour over the
// body - the white WebView paint of iOS 26.5) or when its map canvas is painted only in part (the nine Play `05-map` frames of 1.0.11).
// The frames here are the 1.0.11 emulator's own files, reduced (tests/unit/fixtures/frames): the map one is the defective uk/phone frame.
const PY = new URL('../../scripts/store_png.py', import.meta.url).pathname;
const FR = (f: string) => new URL(`./fixtures/frames/${f}`, import.meta.url).pathname;
const hasPil = spawnSync('python3', ['-c', 'import PIL'], { encoding: 'utf8' }).status === 0;
const paint = (f: string) => execFileSync('python3', ['-I', PY, '--paint', f], { encoding: 'utf8' }).trim();

describe.skipIf(!hasPil)('store frame paint (scripts/store_png.py)', () => {
  it('refuses the 1.0.11 map frame drawn in part (D16)', () => {
    expect(paint(FR('d16-map-phone.png'))).toMatch(/^MAP NOT PAINTED \(2\d% of the box rows/);
  });
  it('passes a whole map and real frames of the set (no false «blank» on a white list or a dark home)', () => {
    expect(paint(FR('good-map-phone.png'))).toBe('ok');
    // the release emulator's uk phone map of 1.0.12: whole, its land light (>= 250 in every channel) - refused by the first rule (37 % «white»)
    expect(paint(FR('good-map-light-land-phone.png'))).toBe('ok');
    expect(paint(FR('good-monasteries-phone.png'))).toBe('ok');
    expect(paint(FR('good-home-dark-phone.png'))).toBe('ok');
  });
  it('refuses a white frame (E11) and passes the self-test', () => {
    expect(execFileSync('python3', ['-I', PY, '--selftest'], { encoding: 'utf8' })).toContain('store_png self-test: ok');
  });
});

/** the committed sets and git's history: the home repository only (the mirror's snapshot has no store/) */
const HAS_SETS = existsSync('store/screenshots/uk/phone/01-home-dark.png') && existsSync('.git');
describe('store frame read-backs (scripts/store_checks.mjs, scripts/store_lib.sh)', () => {
  it('the crash screen, the map box / view and the list top are read on every frame', () => {
    expect(Object.keys(CHECKS as object)).toEqual(expect.arrayContaining(['crash', 'mapbox', 'mapview', 'listTop']));
    const lib = readFileSync(new URL('../../scripts/store_lib.sh', import.meta.url), 'utf8');
    expect(lib).toMatch(/crash=\$\(check crash\); \[ "\$crash" = none \] \|\| echo "CRASH FAIL/);
    expect(lib).toContain('> "$f.maprect"');
    expect(lib).toContain('MAP VIEW FAIL');
    expect(lib).toContain('LIST TOP FAIL');
  });
  it('the crash check names the crash screen and says none without it', () => {
    const g = globalThis as { document?: unknown };
    const keep = g.document;
    g.document = { querySelector: (s: string) => (s === '[data-testid="crash"]' ? { innerText: 'Щось пішло не так\nR-TypeError-f05a' } : null) };
    expect((0, eval)((CHECKS as Record<string, string>).crash)).toBe('crash R-TypeError-f05a');
    g.document = { querySelector: () => null };
    expect((0, eval)((CHECKS as Record<string, string>).crash)).toBe('none');
    g.document = keep;
  });
  it('the Play run starts every set from a fresh app at its final size (D16)', () => {
    const emu = readFileSync(new URL('../../scripts/emu_store.sh', import.meta.url), 'utf8');
    const set = emu.slice(emu.indexOf('shoot_set() {'), emu.indexOf('for lang in uk ru en'));
    expect(set).toMatch(/wm size[\s\S]*am force-stop \$PKG[\s\S]*am start -n \$PKG\/\.MainActivity/);
  });
});

// cloud_40 (NOTE 3 of REVIEW cloud_39, E14): the Android WebView's tablet home frames failed `do wholeRows` with a bare 'none', asked ONCE
// CD S402 review of 2dbb11b2: `v=$(check cleanTop)` overwrote the crash verdict and the E11 `rm` deleted EVERY frame - a regex over the script
// cannot see that; shot_frame is RUN in bash with nav / check / capture stubbed (node answers from CHECK_<name>), per frame verdicts
const runShot = (answers: Record<string, string>) => {
  const env = Object.fromEntries(Object.entries(answers).map(([k, v]) => [`CHECK_${k}`, v]));
  const script = `set -u; ROOT="$PWD"; S=$(mktemp -d); ART=1
    demo_all() { :; }; capture() { echo png > "$1"; }
    source scripts/store_lib.sh
    sleep() { :; }
    node() { if [ "$2" = check ]; then local n="CHECK_\${3//[!a-zA-Z0-9_]/_}"; echo "\${!n:-ok}"; elif [ "$2" = eval ]; then echo "eval: none"; fi; return 0; }
    shot_frame "$S/01-home-dark.png" 01-home-dark /home ready -
    [ -e "$S/01-home-dark.png" ] && echo KEPT || echo GONE; cat "$S/nav.txt" 2>/dev/null | grep FAIL || true`;
  return execFileSync('bash', ['-c', script], { encoding: 'utf8', env: { ...process.env, CHECK_photos: 'ok', CHECK_overlays: 'clear', CHECK_crash: 'none', ...env } });
};
describe('store shot_frame RUN in bash (scripts/store_lib.sh)', () => {
  it('a clean frame stays', () => { expect(runShot({}).trim()).toBe('KEPT'); });
  it('a crash frame is removed (E11) and named', () => { const o = runShot({ crash: 'crash E-Boot-1' }); expect(o).toMatch(/^GONE/); expect(o).toMatch(/CRASH FAIL/); });
  it('a cleanTop fault keeps the frame and writes CLEAN FAIL', () => { const o = runShot({ cleanTop: 'CONTINUE x' }); expect(o).toMatch(/^KEPT/); expect(o).toMatch(/CLEAN FAIL .*CONTINUE x/); });
});

// CD S402 (emulator 49491576017): the photo mode read back before each language, the card dismissed RIGHT before the shot, every fault line
// red in the verdict and a refused set in the assembly - the shell RUN with stubs (node answers CHECK_<name>; every node call logged)
const runLib = (body: string, answers: Record<string, string> = {}) => {
  const env = Object.fromEntries(Object.entries(answers).map(([k, v]) => [`CHECK_${k}`, v]));
  const script = `set -u; ROOT="$PWD"; S=$(mktemp -d); ART=1; LOG="$S/calls"
    demo_all() { :; }; capture() { echo "capture $1" >> "$LOG"; echo png > "$1"; }
    source scripts/store_lib.sh
    sleep() { :; }
    node() { echo "$2 \${3:-}" >> "$LOG"; if [ "$2" = check ]; then local n="CHECK_\${3//[!a-zA-Z0-9_]/_}"; echo "\${!n:-ok}"; elif [ "$2" = eval ]; then echo "eval: none"; fi; return 0; }
    ${body}`;
  return execFileSync('bash', ['-c', script], { encoding: 'utf8', env: { ...process.env, CHECK_photos: 'ok', CHECK_overlays: 'clear', CHECK_crash: 'none', CHECK_photoMode: 'stored any app any', CHECK_lang: 'uk', CHECK_theme: 'dark', ...env } });
};
describe('store shoot RUN in bash: photo mode, the card before the shot (scripts/store_lib.sh)', () => {
  const shoot = 'shoot_frames tablet7 "$S/uk/tablet7" uk; echo "rc=$?"; ls "$S/uk/tablet7" 2>/dev/null | wc -l; grep -h "FAIL" "$S/nav.txt" || true';
  it('photos not «any» after the restart: the language stops before ANY frame, PHOTOS MODE FAIL', () => {
    const o = runLib(shoot, { photoMode: 'stored wifi app wifi' });
    expect(o).toMatch(/^rc=1\n0\n/); expect(o).toMatch(/PHOTOS MODE FAIL tablet7\/uk: stored wifi app wifi/);
  });
  it('the stored mode right but the app holding another (or the reverse) stops it too', () => {
    expect(runLib(shoot, { photoMode: 'stored any app wifi' })).toMatch(/^rc=1\n0\n/);
    expect(runLib(shoot, { photoMode: 'stored wifi app any' })).toMatch(/^rc=1\n0\n/);
  });
  it('photos «any» in both: the frames are shot', () => { expect(runLib(shoot)).toMatch(/^rc=0\n[1-9]/); });
  it('the continue card is dismissed again AFTER the long read-backs, right before cleanTop and the capture', () => {
    const calls = runLib('shot_frame "$S/07.png" 07-publications-article /articles ready -; cat "$LOG"').split('\n');
    const i = (x: string) => calls.lastIndexOf(x);
    expect(i('do clearReading')).toBeGreaterThan(i('check photos'));
    expect(i('do clearReading')).toBeGreaterThan(i('check crash'));
    expect(i('check cleanTop')).toBe(i('do clearReading') + 1);
    expect(calls.findIndex((c) => c.startsWith('capture'))).toBe(i('check cleanTop') + 1);
  });
});
describe('store verdict and assembly refuse a shoot with fault lines (store_png.py, store_assemble.py)', () => {
  const tmp = () => execFileSync('mktemp', ['-d'], { encoding: 'utf8' }).trim();
  const nav = (d: string, lines: string[]) => execFileSync('bash', ['-c', `mkdir -p "${d}/uk/phone" && printf '%s\\n' "$@" > "${d}/nav.txt"`, '_', ...lines]);
  it('a FAIL line of nav.txt is in the verdict', () => {
    const d = tmp(); nav(d, ['go /home: ok', `PHOTOS FAIL ${d}/uk/phone/08-article-listen.png: WAIT 1`]);
    const o = execFileSync('python3', ['-I', 'scripts/store_png.py', d], { encoding: 'utf8' });
    expect(o).toContain('shoot: PHOTOS FAIL'); expect(o).toMatch(/store screenshots: FAIL/);
  });
  // the public mirror snapshot carries no upload sets and no .git (scripts/mirror_snapshot.py): the assembly is proven in the repository
  it.skipIf(!HAS_SETS)('the assembly refuses the set with a fault line (exit 1, nothing written), keeps a set without', () => {
    const d = tmp(); nav(d, [`CLEAN FAIL ${d}/uk/phone/01-home-dark.png: CONTINUE x`]);
    const r = spawnSync('python3', ['-I', 'scripts/store_assemble.py', '--play', d], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/^phone: REFUSED - 1 fault line/m);
    expect(r.stdout).toMatch(/^uk\/tablet7: SKIPPED/m); // no fault for tablet7: not refused (its shots are simply not given here)
    expect(execFileSync('git', ['status', '--short', 'store'], { encoding: 'utf8' })).toBe('');
  });
  it.skipIf(!HAS_SETS)('--keep excuses ONE named frame with a reason and its committed file - never another line, never without a reason', () => {
    const run = (lines: string[], keep: string) => { const d = tmp(); nav(d, lines.map((l) => l.replace('$D', d)));
      return spawnSync('python3', ['-I', 'scripts/store_assemble.py', '--play', d, '--keep', keep], { encoding: 'utf8' }).stdout; };
    const card = 'CLEAN FAIL $D/uk/phone/01-home-dark.png: CONTINUE x';
    expect(run([card], 'uk/phone/01-home-dark:the committed RUN 11 frame is clean')).not.toMatch(/phone: REFUSED/);
    expect(run([card, 'PHOTOS FAIL $D/uk/phone/08-article-listen.png: WAIT 1'], 'uk/phone/01-home-dark:clean')).toMatch(/^phone: REFUSED - 1 fault line.*PHOTOS FAIL/m);
    expect(run([card], 'uk/phone/01-home-dark:')).toMatch(/phone: REFUSED .*KEEP REFUSED uk\/phone\/01-home-dark: no reason/);
    expect(run(['CLEAN FAIL $D/ru/phone/01-home-dark.png: CONTINUE x'], 'uk/phone/01-home-dark:clean')).toMatch(/KEEP REFUSED .*no fault line names this frame|REFUSED - 2/);
    expect(run([card], 'uk/phone/99-none:clean')).toMatch(/phone: REFUSED/);
    expect(execFileSync('git', ['status', '--short', 'store'], { encoding: 'utf8' })).toBe('');
  });
  it.skipIf(!HAS_SETS)('a fault line naming no set (LANG FAIL ru) refuses every set of that shoot', () => {
    const d = tmp(); nav(d, ['LANG FAIL ru']);
    const r = spawnSync('python3', ['-I', 'scripts/store_assemble.py', '--play', d], { encoding: 'utf8' });
    expect(r.stdout.match(/: REFUSED/g)?.length).toBe(3);
  });
});

describe('store frame actions on a device: asked again like the browser ring, and every refusal says why', () => {
  it('emu_nav `do` asks up to 6 times (3 s apart) while the action answers none; the browser ring polls the same action', () => {
    const nav = readFileSync(new URL('../../scripts/emu_nav.mjs', import.meta.url), 'utf8');
    expect(nav).toMatch(/for \(let i = 0; i < 6; i\+\+\) \{\s*r = String\(await evaluate\(ACTIONS\[arg\]\)\);/);
    expect(nav).toMatch(/if \(r === 'ok' \|\| !r\.startsWith\('none'\)\) break;/);
    expect(readFileSync(new URL('../../screens/store.spec.ts', import.meta.url), 'utf8')).toMatch(/expect\.poll\(\(\) => act\(step\.slice\(3\)/);
  });
  it('cloud_50 R3 (Q16): a frame waits for the app\'s own ready flag up to 120 s (emu_nav wait [s]), not the 15 s default', () => {
    const nav = readFileSync(new URL('../../scripts/emu_nav.mjs', import.meta.url), 'utf8');
    expect(nav).toMatch(/const tries = Math\.max\(30, Math\.round\(Number\(process\.argv\[4\] \?\? 15\) \* 2\)\);/);
    expect(readFileSync(new URL('../../scripts/store_lib.sh', import.meta.url), 'utf8')).toMatch(/node "\$NAVJS" wait "\$ready" 120 >>/);
  });
  it('cloud_50 R2: every frame starts with the reading stopped; a frame without raPara2 never shows the bar; the scripture quote in view', () => {
    const lib = readFileSync(new URL('../../scripts/store_lib.sh', import.meta.url), 'utf8');
    const body = lib.slice(lib.indexOf('shot_frame() {'));
    expect(body.indexOf("data-testid=ra-stop")).toBeGreaterThan(0);
    expect(body.indexOf("data-testid=ra-stop")).toBeLessThan(body.indexOf('nav go "$path"'));
    expect(lib).toMatch(/READER FAIL \$f: the read-aloud bar over a frame that does not read/);
    expect(lib).toMatch(/SCRIPTURE FAIL \$f: the quoted verse 3/);
    expect(lib).toMatch(/:READER FAIL' 'the scripture frame without its quote in view \(cloud_50 R2\):SCRIPTURE FAIL' \\/);
  });
  it('RUN 10 (every phone 02-scripture: verse 3 and its ❝ under the reader\'s fixed line): the place and the check use the line\'s bottom', async () => {
    // @ts-expect-error - plain .mjs
    const { ACTIONS } = await import('../../scripts/store_checks.mjs');
    expect(ACTIONS.readerFrame).toMatch(/\[data-testid="rd-line"\]/);
    expect(ACTIONS.readerFrame).toMatch(/const edge = \(\) =>/);
    const lib = readFileSync(new URL('../../scripts/store_lib.sh', import.meta.url), 'utf8');
    expect(lib).toMatch(/data-testid=rd-line/);
    expect(lib).toMatch(/v3\.getBoundingClientRect\(\)\.top >= line/);
  });
  it('cloud_50 S402 (B, CLOUD_RULES 8b): every frame dismisses the leftover continue cards and puts home at its top, then FAILs on a card / a scroll / location-off words', async () => {
    const lib = readFileSync(new URL('../../scripts/store_lib.sh', import.meta.url), 'utf8');
    expect(lib).toMatch(/node "\$NAVJS" "do" clearReading >> "\$S\/nav\.txt" 2>&1 \|\| echo "STEP FAIL \$f: do:clearReading"/);
    expect(lib).toMatch(/clean=\$\(check cleanTop\); \[ "\$clean" = ok \] \|\| echo "CLEAN FAIL \$f: \$clean"/);
    expect(lib).toMatch(/\(CLOUD_RULES 8b\):CLEAN FAIL' \\/);
    expect(lib.indexOf('do" clearReading')).toBeLessThan(lib.indexOf('check cleanTop'));
    // the tablet home is shot at its top (no wholeRows scroll that cut the four buttons)
    expect(readFileSync(new URL('../../scripts/store_frames.txt', import.meta.url), 'utf8')).toMatch(/^phone,[^|]*tablet10[^|]*\|01-home-dark\|[^\n]*\|-$/m);
    // @ts-expect-error - plain .mjs
    const { ACTIONS, CHECKS } = await import('../../scripts/store_checks.mjs');
    expect(CHECKS.cleanTop).toContain('Місцезнаходження недоступне');
    for (const id of ['continue', 'home-continue']) { expect(CHECKS.cleanTop).toContain(`[data-testid="${id}"]`); expect(ACTIONS.clearReading).toContain(`[data-testid="${id}-dismiss"]`); }
  });
  it('wholeRows: the page measured = the one rowsWhole reads (the LAST shown), each none carries its reason', async () => {
    // @ts-expect-error - plain .mjs
    const { ACTIONS } = await import('../../scripts/store_checks.mjs');
    const src: string = ACTIONS.wholeRows;
    expect(src).toMatch(/const pg = shown\(\)\.pop\(\);/);
    expect(CHECKS.rowsWhole).toMatch(/filter\(\(x\) => !x\.classList\.contains\('ion-page-hidden'\)\)\.pop\(\)/);
    expect(src.match(/'none: /g)?.length).toBe(3);
    expect(src).not.toMatch(/return 'none';/);
  });
});

// cloud_40 (A-129, C1): the App Store frames 04 / 05 = the browser frame + the device's marks cut from a real simulator frame; a join that is
// not clean (a seam, app content under a band, a wrong size) is REFUSED - the frame then stays out of the set and is named
describe.skipIf(!hasPil)('App Store join (scripts/appstore_join.py)', () => {
  it('joins a clean pair and refuses a seam, covered content and a wrong size', () => {
    const PYJ = new URL('../../scripts/appstore_join.py', import.meta.url).pathname;
    expect(execFileSync('python3', ['-I', PYJ, '--self-test'], { encoding: 'utf8' }).trim()).toMatch(/^appstore_join self-test: PASS/);
  });
});

// cloud_52 T13a (A-291, FRAMES §3): the line-up of 1.0.25, every frame of every set shot anew
describe('store line-up 1.0.25 (scripts/store_frames.txt, scripts/store_assemble.py)', () => {
  const FRAMES = readFileSync(new URL('../../scripts/store_frames.txt', import.meta.url), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('|'));
  const set = (s: string) => FRAMES.filter((l) => l[0].split(',').includes(s)).map((l) => l[1]);
  const FIRST = ['01-home-dark', '02-monasteries', '03-scripture', '04-calendar'];
  it('the table of FRAMES §3: each set, its order; nothing copied, 10-visited gone from the iPhone', () => {
    expect(set('phone')).toEqual([...FIRST, '05-bookmarks', '06-streams', '07-map', '08-article-listen']);
    for (const s of ['tablet7', 'tablet10']) expect(set(s)).toEqual([...FIRST, '05-bookmarks', '06-streams', '07-map', '08-publications-article']);
    for (const s of ['iphone', 'iphone63']) expect(set(s)).toEqual([...FIRST, '05-bookmarks', '06-streams', '07-map', '08-article-listen', '09-quotes', '10-parallels']);
    expect(set('ipad')).toEqual([...FIRST, '05-bible-bookmarks', '06-streams', '07-map', '08-publications-article', '09-quotes', '10-chronicle']);
    const site = ['13-search', '14-card', '15-eparchy', '16-publications', '17-tags', '18-chronicle', '19-visited'];
    expect(set('phone_extra')).toEqual(['11-quotes', '12-parallels', ...site]); expect(set('iphone_extra')).toEqual(site);
    expect(FRAMES.flat().join('|')).not.toMatch(/copy:|shot:|1-0-24/);
    expect(FRAMES.filter((l) => l[4]?.includes('mapWest')).map((l) => `${l[0]} ${l[1]}`), 'the drag of the map: the Play phone alone (CD S521)').toEqual(['phone 07-map']);
    expect(FRAMES.filter((l) => l[5] === 'join').map((l) => l[1])).toEqual(['07-map', '07-map', '15-eparchy']); // the maps a simulator cannot draw
  });
  it('the assembly reads the same table: no gap in the numbers, every /app/versions/ frame a frame of its set', () => {
    expect(execFileSync('python3', ['-I', 'scripts/store_assemble.py', '--check'], { encoding: 'utf8' })).toMatch(/store line-up: PASS \(phone 8, tablet7 8, tablet10 8, iphone 10, iphone63 10, ipad 10, phone_extra 9, iphone_extra 7\)/);
    expect(FRAMES.filter((l) => l[0] === 'history').map((l) => l[1])).toEqual(['scripture', 'search', 'parallels', 'calendar', 'bookmarks', 'quotes', 'listen'].flatMap((k) => ['android', 'iphone'].map((d) => `1-0-25-${k}-${d}`)));
  });
  it('the simulator passes the joined frames by, the emulator shoots them (store_lib `frames`)', () => {
    const o = (e: string) => runLib(`${e} frames iphone | cut -d'|' -f1 | tr '\\n' ' '`);
    expect(o('')).toContain('07-map'); expect(o('STORE_NOJOIN=1')).not.toContain('07-map'); expect(o('STORE_NOJOIN=1')).toContain('10-parallels');
  });
  it('a frame whose state is wrong (FRAMES §4) is a fault line; a screen with no state of its own is not asked', () => {
    const bad = { state_monasteries: 'FAIL count 1 / export 2' };
    const run = (name: string) => runLib(`shot_frame "$S/${name}.png" ${name} /x ready -; cat "$LOG"; grep FAIL "$S/nav.txt" || true`, bad);
    expect(run('02-monasteries')).toMatch(/check state:monasteries[\s\S]*STATE FAIL .*02-monasteries\.png: FAIL count 1 \/ export 2/); expect(run('17-tags')).not.toContain('check state:');
    for (const n of new Set(FRAMES.filter((l) => l.length > 4).map((l) => l[1].slice(3)))) if (!['card', 'eparchy', 'publications', 'tags', 'chronicle'].includes(n)) expect(Object.keys(CHECKS as object), n).toContain(`state:${n}`);
  });
  it('the parallels frame wants its sheet, closes it after the shot; the marks «Я тут був» are taken off after theirs', () => {
    const calls = (steps: string) => runLib(`shot_frame "$S/10-x.png" 10-x /x ready ${steps}; cat "$LOG"`, { overlays: 'dialog' }).split('\n');
    const p = calls('do:parallels'), v = calls('do:visitLavras');
    expect(p.indexOf('do closeSheet')).toBeGreaterThan(p.findIndex((c) => c.startsWith('capture'))); expect(v.indexOf('do unvisitLavras')).toBeGreaterThan(v.findIndex((c) => c.startsWith('capture')));
  });
  it('the shoot has jobs of its own (tags store / extra); the ring of API 34 shoots nothing', () => {
    expect(readFileSync('scripts/emulator_smoke.sh', 'utf8')).not.toMatch(/emu_store/);
    expect(readFileSync('.github/workflows/emulator.yml', 'utf8')).toMatch(/\(matrix\.tag == 'store' \|\| matrix\.tag == 'extra'\) && 'emu_frames\.sh'/);
  });
  it('the article frames use raLead with its fault line; «Трансляції» has its own', async () => {
    // @ts-expect-error - plain .mjs
    const { ACTIONS, CHECKS } = await import('../../scripts/store_checks.mjs');
    expect(ACTIONS.raLead).toContain('.aview__lead [data-ra]');
    expect(ACTIONS.raLead).not.toContain('WheelEvent'); // the follow is never stopped: «↓ До місця читання» cannot show
    expect(CHECKS.raLeadFrame).toContain('[data-testid="ra-back"]');
    const lib = readFileSync(new URL('../../scripts/store_lib.sh', import.meta.url), 'utf8');
    expect(lib).toMatch(/\*do:raLead\*\) v=\$\(check raLeadFrame\)/);
    expect(lib).toMatch(/\*streams\*\) v=\$\(check streamsTop\)/);
  });
});

describe('CD S406 Q1: the «Слухати» frame with the voice going', () => {
  const lib = readFileSync('scripts/store_lib.sh', 'utf8');
  it('raPlay resumes right before the shot, the RA LEAD read-backs run again after it', () => {
    const shot = lib.slice(lib.indexOf('shot_frame() {'), lib.indexOf('\n}\n', lib.indexOf('shot_frame() {')));
    const play = shot.indexOf('check raPlay'), cap = shot.indexOf('capture "$f"');
    expect(play).toBeGreaterThan(0);
    expect(cap).toBeGreaterThan(play);
    expect(shot.slice(play, cap).split('\n').length).toBeLessThanOrEqual(3); // nothing slow between the resume and the shot
    expect(shot.slice(cap)).toMatch(/check raLeadFrame[\s\S]*ok\|playing/);
  });
});

describe('every read-back and action is valid script (a template literal eats a regex backslash - CD S406 PHOTOS facts, caught here)', () => {
  it.each(Object.entries({ ...CHECKS, ...ACTIONS }) as [string, string][])('%s parses', (_k, v) => {
    expect(() => new Function(`return ${v}`)).not.toThrow();
  });
});

describe('CD S406 Q9: the assembly with no frames never imports PIL (the release build has no Pillow and no network)', () => {
  // cloud_52: the sets AND .git, as beside (`HAS_SETS`) - the mirror has a .git and no store/: exit 1 there was the test's fault (build 52105237574)
  it.skipIf(!HAS_SETS)('history / sets / site all SKIPPED with PIL made unimportable - exit 0', () => {
    const empty = mkdtempSync(join(tmpdir(), 'noframes-'));
    const r = spawnSync('python3', ['-I', '-c', `import sys, runpy; sys.modules['PIL'] = None; sys.argv = ['store_assemble.py', '--play', ${JSON.stringify(empty)}]; runpy.run_path('scripts/store_assemble.py', run_name='__main__')`], { encoding: 'utf8' });
    expect(r.stderr).not.toMatch(/PIL/);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/history 1-0-25-scripture-android: SKIPPED/);
  });
});
