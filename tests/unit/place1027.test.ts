import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * A-317 (cloud_54, 1.0.27): the owner of the place under a fake clock and a system that gives a coarse place once in 10 minutes. On 1.0.26 the
 * screens showed «недоступне» in every cell marked RED (screens/v1027.spec.ts is the same through the app's own face).
 */
const MIN = 60_000;
const sys = vi.hoisted(() => ({ android: true, granted: true, off: false, grantsOnAsk: true, last: null as null | { at: number }, next: [] as ({ lat: number } | null)[], waits: 0, asks: 0, prompts: 0, km: 0, answer: null as null | ((lat?: number) => void), hear: null as null | ((f: () => void) => () => void) }));
vi.mock('react', async (orig) => ({ ...(await orig<object>()), useSyncExternalStore: (hear: (f: () => void) => () => void, get: () => unknown) => { sys.hear = hear; return get(); } }));
const mono = () => performance.now();
vi.mock('@/native/platform', () => ({ isAndroid: () => sys.android, isIos: () => !sys.android, isNative: () => true }));
const wait = (ms: number) => new Promise<number>((ok, no) => { sys.asks++; const t = setTimeout(() => no(new Error('no place')), ms); sys.answer = (lat = 50) => { clearTimeout(t); ok(lat); }; });
vi.mock('@capacitor/core', async (orig) => ({ ...(await orig<object>()), registerPlugin: () => ({
  last: async () => (sys.last ? { lat: 50, lon: 30, accuracy: 2000, age: mono() - sys.last.at } : {}),
  fresh: async ({ ms }: { ms: number }) => { const lat = await wait(ms); sys.last = { at: mono() }; return { lat, lon: 30, accuracy: 2000, age: 0 }; } }) }));
vi.mock('@capacitor/geolocation', () => ({ Geolocation: {
  getCurrentPosition: async ({ timeout }: { timeout: number }) => { const lat = await wait(timeout); return { timestamp: Date.now(), coords: { latitude: lat, longitude: 30, accuracy: sys.android ? 2000 : 20 } }; },
  checkPermissions: async () => { if (sys.off) throw new Error('location is off'); return { location: 'denied', coarseLocation: sys.granted ? 'granted' : 'denied' }; },
  requestPermissions: async () => { sys.prompts++; if (sys.off) throw new Error('location is off'); sys.granted = sys.grantsOnAsk; return {}; } } }));

type M = typeof import('@/native/geolocation');
let m: M; let seen: string[]; let state: () => ReturnType<M['usePlace']>; let end: () => void;
/** a new process: the module's memory is gone, the system's stays */
const boot = async () => {
  end?.(); vi.resetModules(); m = await import('@/native/geolocation');
  state = m.usePlace as typeof state; m.usePlace(); // react is mocked: the hook hands its two functions over
  seen = [state().s]; end = sys.hear!(() => { if (seen.at(-1) !== state().s) seen.push(state().s); });
};
const run = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const give = async (lat?: number) => { sys.answer!(lat); await run(20); };
const back = async () => { document.dispatchEvent(new Event('visibilitychange')); await run(20); };
const ask = async (tap = false) => { void m.askPlace(tap); await run(20); };

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] }); vi.stubGlobal('window', globalThis); vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' })); Object.assign(sys, { android: true, granted: true, off: false, grantsOnAsk: true, last: null, asks: 0, prompts: 0, answer: null }); });
afterEach(() => { end?.(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('A-317 the place on Android: once in 10 minutes', () => {
  beforeEach(boot);
  it('T-a (RED on 1.0.26): given, asked after 20 s, 2, 9 minutes - the place stays the whole time', async () => {
    await ask(); expect(state().s).toBe('finding'); await give(); expect(state().s).toBe('known');
    for (const s of [20, 120, 540]) { await run(s * 1000); await ask(); await run(61_000); expect(state().s).toBe('known'); }
    expect(seen).toEqual(['start', 'finding', 'known']);
  });
  it('T-b (RED on 1.0.26): a new start in the silence - the system\'s last place at once, a fresh ask behind it', async () => {
    await ask(); await give(); await run(9 * MIN); await boot(); await ask();
    expect(state()).toEqual({ s: 'known', pos: { lat: 50, lon: 30, about: true, accuracy: 2000 } }); expect(sys.asks).toBe(2);
    await give(50.1); expect(state()).toMatchObject({ pos: { lat: 50.1 } });
  });
  it('T-d: never given - the words at 20 s; the place of the 25th second takes them off', async () => {
    await ask(); await run(19_900); expect(state().s).toBe('finding'); await run(200); expect(m.placeWords(state())).toBe('place.not_found');
    await run(4_800); await give(); expect(state().s).toBe('known');
  });
  it('the ask that ended without a place: the words stay; a tap finds again; the tap in the ask itself is answered too', async () => {
    await ask(); await run(25_000); await ask(true); expect(state().s).toBe('finding'); expect(sys.asks).toBe(1); await run(20_100); expect(state().s).toBe('not_found');
    await run(30_000); expect(state().s).toBe('not_found'); await ask(true); expect(state().s).toBe('finding'); expect(sys.asks).toBe(2);
  });
  it('T-e: refused = the old words, only for the one who tapped; without a tap the invitation, never a system question', async () => {
    sys.granted = sys.grantsOnAsk = false; await ask(); expect(state().s).toBe('none'); expect(sys.prompts).toBe(0);
    await ask(true); expect(m.placeWords(state())).toBe('monasteries.no_location'); expect(sys.prompts).toBe(1); expect(sys.asks).toBe(0);
  });
  it('T-e: the location switched off - a known place stays, without one the words of the settings', async () => {
    sys.off = true; await ask(true); expect(state().s).toBe('refused'); sys.off = false; await back(); await give(); expect(state().s).toBe('known');
    sys.off = true; await run(5 * MIN); await back(); expect(state().s).toBe('known');
  });
  it('T-c, T-e: «only this time» / taken away in the settings - forgotten at the return; a late answer brings nothing back', async () => {
    await ask(); await give(); await run(3 * MIN); await ask(); const late = sys.answer!; sys.granted = false; await back(); expect(state().s).toBe('none');
    late(51); await run(20); expect(state().s).toBe('none');
  });
  it('T-g: 61 minutes old = not shown: the words and a new ask; 59 minutes = shown', async () => {
    await ask(); await give(); await run(59 * MIN); await back(); expect(state().s).toBe('known');
    await run(2 * MIN + 1000); await back(); expect(state().s).toBe('finding'); expect(sys.asks).toBe(3);
    sys.last = { at: mono() - 61 * MIN }; await boot(); await ask(); expect(state().s).toBe('finding'); await run(20_100); expect(state().s).toBe('not_found');
  });
  it('T-h: the clock moved by an hour, there and back - the system\'s own age decides', async () => {
    await ask(); await give(); await run(3 * MIN);
    for (const h of [1, -2]) { vi.setSystemTime(Date.now() + h * 60 * MIN); await back(); expect(state().s).toBe('known'); await run(61_000); expect(state().s).toBe('known'); }
  });
  it('two screens asking together = one ask; within two minutes no new one; the same place draws nothing again', async () => {
    await Promise.all([ask(), ask(true), ask()]); expect(sys.asks).toBe(1); await give(); const p = state(); await run(MIN); await ask(); expect(sys.asks).toBe(1);
    await run(2 * MIN); await ask(); await give(50.001); expect(state()).toBe(p); await run(3 * MIN); await ask(); await give(50.01); expect(state()).not.toBe(p);
  });
  it('a tap during a quiet look without the permission asks the person', async () => {
    sys.granted = false; void m.askPlace(false); await ask(true); await run(20); expect(sys.prompts).toBe(1); await give(); expect(state().s).toBe('known');
  });
});
describe('A-317 the same on the iPhone', () => {
  beforeEach(async () => { sys.android = false; await boot(); });
  it('exact by the accuracy; a refusal never takes the place off; older than an hour = the words', async () => {
    await ask(); await give(); expect(state()).toMatchObject({ s: 'known', pos: { about: false } });
    await run(5 * MIN); await ask(); await run(61_000); expect(state().s).toBe('known');
    await run(60 * MIN); await back(); expect(state().s).toBe('finding'); await run(20_100); expect(state().s).toBe('not_found');
  });
});
