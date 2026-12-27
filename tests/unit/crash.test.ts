import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { crashOf, whereOf } from '@/app/crash';

// A-48 (a): the code + line a tester photographs must tell the source, the error and the place apart
describe('crashOf', () => {
  it('render / error / promise prefixes, the error name, a 4-hex tag', () => {
    expect(crashOf(new TypeError('x is not a function'), 'render').code).toMatch(/^R-TypeError-[0-9a-f]{4}$/);
    expect(crashOf(new RangeError('bad'), 'error').code).toMatch(/^E-RangeError-[0-9a-f]{4}$/);
    expect(crashOf('just a string', 'promise').code).toMatch(/^P-Value-[0-9a-f]{4}$/);
    expect(crashOf(undefined, 'promise').code).toMatch(/^P-Empty-/);
    expect(crashOf({ status: 500 }, 'promise').line).toBe('{"status":500}');
  });
  it('the first line only, at most 160 chars; two different messages get different tags', () => {
    const c = crashOf(new Error(`first line ${'x'.repeat(300)}\nsecond`), 'error');
    expect(c.line.startsWith('first line')).toBe(true);
    expect(c.line.length).toBe(160);
    expect(crashOf(new Error('a'), 'error').code).not.toBe(crashOf(new Error('b'), 'error').code);
  });
});

describe('whereOf', () => {
  it('Chrome stack -> the chunk basename:line:col', () => {
    expect(whereOf('TypeError: x\n    at Ab (https://localhost/assets/index-pA33e6JP.js:40:1234)\n    at y (…)')).toBe('index-pA33e6JP.js:40:1234');
    expect(whereOf('TypeError: x\n    at https://localhost/assets/index-pA33e6JP.js:1:99')).toBe('index-pA33e6JP.js:1:99');
    expect(whereOf(undefined)).toBe('');
  });
});

// A-245 (3): the same kept code twice within 30 s of a start -> the NEXT start is safe (Home, no restored screen); healthy 60 s resets
describe('safe start (A-245)', () => {
  const mem = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  it('crash, relaunch, the same crash -> safe start once; then normal', async () => {
    const { beginStart, noteFatal } = await import('@/app/crash');
    const never = () => undefined;
    mem.clear();
    expect(beginStart(0, never)).toBe(false);
    noteFatal('R-TypeError-aaaa', 5_000);
    expect(beginStart(10_000, never)).toBe(false);
    noteFatal('R-TypeError-aaaa', 15_000);
    expect(beginStart(20_000, never)).toBe(true); // the third start opens Home
    expect(beginStart(30_000, never)).toBe(false); // used once
  });
  it('a crash later than 30 s after the start or another code does not count; 60 s healthy clears the count', async () => {
    const { beginStart, noteFatal, HEALTHY_MS } = await import('@/app/crash');
    mem.clear();
    let tick: (() => void) | null = null;
    beginStart(0, (f, ms) => { expect(ms).toBe(HEALTHY_MS); tick = f; });
    noteFatal('E-X-1', 40_000); // late: no count
    expect(mem.get('inok.crashloop')).toBeUndefined();
    beginStart(50_000, (f) => { tick = f; });
    noteFatal('E-X-1', 51_000);
    beginStart(60_000, (f) => { tick = f; });
    noteFatal('E-X-2', 61_000); // another code restarts the count
    expect(JSON.parse(mem.get('inok.crashloop')!)).toEqual({ code: 'E-X-2', n: 1 });
    beginStart(70_000, (f) => { tick = f; });
    (tick as unknown as () => void)(); // 60 s with no crash
    expect(mem.get('inok.crashloop')).toBeUndefined();
  });
  // A-254 (3): a WebView process death counts - the same route twice within 60 s = this (iOS reload) start opens Home; RED on b44af92 (none)
  it('WebView deaths: the same route twice in 60 s -> safe; another route or 60 s apart -> not; a native deep start = a death unless self', async () => {
    const crash = await import('@/app/crash');
    const { beginStart, noteWebDeath, deathReload } = crash as typeof crash & { noteWebDeath: (p: string, n?: number) => boolean; deathReload: (n: boolean, p: string) => boolean };
    const never = () => undefined;
    const sess = new Map<string, string>();
    (globalThis as { sessionStorage?: unknown }).sessionStorage = { getItem: (k: string) => sess.get(k) ?? null, setItem: (k: string, v: string) => void sess.set(k, v), removeItem: (k: string) => void sess.delete(k) };
    mem.clear();
    expect(noteWebDeath('/more/commission', 1_000)).toBe(false);
    expect(noteWebDeath('/more/commission', 20_000)).toBe(true);
    expect(beginStart(21_000, never)).toBe(true); // Home, not the screen that killed the WebView
    expect(beginStart(30_000, never)).toBe(false);
    mem.clear();
    noteWebDeath('/more/commission', 0);
    expect(noteWebDeath('/map', 10_000)).toBe(false); // another screen restarts the count
    expect(noteWebDeath('/map', 75_000)).toBe(false); // 65 s apart
    expect(deathReload(true, '/more/commission')).toBe(true);
    expect(deathReload(true, '/')).toBe(false);
    expect(deathReload(false, '/more/commission')).toBe(false); // the browser
    sess.set('inok.selfreload', '1');
    expect(deathReload(true, '/more/settings')).toBe(false); // the app's own reload (Door)
    expect(sess.has('inok.selfreload')).toBe(false);
  });
});

// cloud_52 S4 (A-292 (3)): the page killed by the system for memory is no fault. RED on v1.0.24 (kept + the note + «Головна»)
describe('the renderer KILLED by the system', () => {
  const java = readFileSync('android/app/src/main/java/info/inok/app/MainActivity.java', 'utf8');
  it('Java: the address (path + query) and the priority kept only for a kill, used only in the same process, the start link not followed twice', () => {
    expect(java).toContain('putString(KEY_ADDRESS, crashed ? "" : addressOf(view))');
    expect(java).toContain('p.getInt(KEY_PID, 0) == android.os.Process.myPid() ? p.getString(KEY_ADDRESS, "") : ""');
    expect(java).toMatch(/if \(!crashed\) setIntent\(new Intent\(Intent\.ACTION_MAIN\)/);
    for (const k of ['KEY_CODE', 'KEY_PATH', 'KEY_ADDRESS', 'KEY_PRIORITY', 'KEY_PID']) expect(java, k).toContain(`.remove(${k})`);
  });
  // RUN 3 (emulators 31, 34, 36): «render process gone» twice in one millisecond after a recreate -> `finish()` on the SECOND death
  it('Java: one death is counted once - a second report, or one to a destroyed activity, changes nothing', () => {
    const body = java.slice(java.indexOf('public boolean onRenderProcessGone'));
    expect(body.replace(/\s+/g, ' ')).toMatch(/^[^{]*\{ if \(told \|\| isDestroyed\(\)\) return true; told = true;/);
    expect(body.indexOf('told = true')).toBeLessThan(body.indexOf('KEY_TIMES'));
  });
  it('Java: every address the app opens passes the address filter; nothing that ends a JS string does', () => {
    const src = /a\.matches\("([^"]+)"\)/.exec(java)?.[1]; expect(src).toBeTruthy();
    const re = new RegExp(`^${src}$`);
    for (const a of ['/home', '/bible/mt/10', '/bible/lk/21?r=37-22:8', '/bible/mt/10?r=32-33,37-38,19:27-30', '/articles?id=2869', '/monasteries?q=%D0%BA&page=2', '/more/quotes?id=3']) expect(re.test(a), a).toBe(true);
    for (const a of ["/x'+alert(1)+'", '/x\\', '/x"', '/x\n', '/x(1)', 'https://a.b/', '']) expect(re.test(a), a).toBe(false);
  });
});
