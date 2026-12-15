import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
// @ts-expect-error - a plain .mjs of scripts/ (no types; the screens import it the same way, outside tsconfig)
import { CHECKS } from '../../scripts/store_checks.mjs';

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
    node() { if [ "$2" = check ]; then local n="CHECK_$3"; echo "\${!n:-ok}"; elif [ "$2" = eval ]; then echo "eval: none"; fi; return 0; }
    shot_frame "$S/01-home-dark.png" 01-home-dark /home ready -
    [ -e "$S/01-home-dark.png" ] && echo KEPT || echo GONE; cat "$S/nav.txt" 2>/dev/null | grep FAIL || true`;
  return execFileSync('bash', ['-c', script], { encoding: 'utf8', env: { ...process.env, CHECK_photos: 'ok', CHECK_overlays: 'clear', CHECK_crash: 'none', ...env } });
};
describe('store shot_frame RUN in bash (scripts/store_lib.sh)', () => {
  it('a clean frame stays', () => { expect(runShot({}).trim()).toBe('KEPT'); });
  it('a crash frame is removed (E11) and named', () => { const o = runShot({ crash: 'crash E-Boot-1' }); expect(o).toMatch(/^GONE/); expect(o).toMatch(/CRASH FAIL/); });
  it('a cleanTop fault keeps the frame and writes CLEAN FAIL', () => { const o = runShot({ cleanTop: 'CONTINUE x' }); expect(o).toMatch(/^KEPT/); expect(o).toMatch(/CLEAN FAIL .*CONTINUE x/); });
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
    expect(lib).toMatch(/\(CLOUD_RULES 8b\):CLEAN FAIL'; do/);
    expect(lib.indexOf('do" clearReading')).toBeLessThan(lib.indexOf('check cleanTop'));
    // the tablet home is shot at its top (no wholeRows scroll that cut the four buttons)
    expect(readFileSync(new URL('../../scripts/store_frames.txt', import.meta.url), 'utf8')).toMatch(/^tablet\|01-home-dark\|[^\n]*\|-$/m);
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
