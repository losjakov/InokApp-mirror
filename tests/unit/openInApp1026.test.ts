import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const on = vi.hoisted(() => ({ app: true, net: true, native: true, log: [] as string[], hold: null as Promise<void> | null }));
vi.mock('@capacitor/core', async (orig) => ({ ...(await orig<object>()), registerPlugin: (n: string) => (n === 'InokOpen'
  ? { open: async ({ url }: { url: string }) => { on.log.push(`app ${url}`); await on.hold; return { ok: on.app }; } } : {}) }));
vi.mock('@capacitor/browser', () => ({ Browser: { open: async ({ url }: { url: string }) => { on.log.push(`window ${url}`); } } }));
vi.mock('@/native/platform', () => ({ isNative: () => on.native, isAndroid: () => true, isIos: () => false }));
vi.mock('@/native/network', () => ({ online: async () => on.net }));
import { directions, onOfflineOpen, openExternal, openInApp, openVideo } from '@/native/intents';

const G = 'https://www.google.com/maps/dir/?api=1&destination=50.4,30.5', W = 'https://waze.com/ul?ll=50.4,30.5&navigate=yes', V = 'https://www.youtube.com/watch?v=x';
/** A-306, A-307 (cloud_54): a route and a video in their own app. RED on v1.0.25: everything went to the window. */
describe('A-306 / A-307 the app first, the window second', () => {
  let words = 0;
  beforeEach(() => { on.app = on.net = on.native = true; on.hold = null; on.log.length = 0; words = 0; onOfflineOpen(() => { words++; }); });
  it('an app takes it = nothing else opens; no app = the in-app window', async () => {
    await directions(50.4, 30.5, 'x', 'google'); await directions(50.4, 30.5, 'x', 'waze'); await openVideo(V);
    expect(on.log).toEqual([`app ${G}`, `app ${W}`, `app ${V}`]);
    on.log.length = 0; on.app = false;
    await directions(50.4, 30.5, 'x', 'waze'); await openVideo(V);
    expect(on.log).toEqual([`app ${W}`, `window ${W}`, `app ${V}`, `window ${V}`]);
  });
  it('a page of the site never goes to an app; an outer page stays in the window (A-33); the web opens as before', async () => {
    await openInApp('https://inok.info/x/'); await openExternal('https://uk.wikipedia.org/');
    expect(on.log).toEqual(['window https://inok.info/x/', 'window https://uk.wikipedia.org/']);
  });
  it('no network: a route is tried in the app, the words only without one; a video = the words first', async () => {
    on.net = false;
    await directions(50.4, 30.5, 'x', 'google'); expect([on.log.length, words]).toEqual([1, 0]);
    on.app = false;
    await directions(50.4, 30.5, 'x', 'google'); expect([on.log, words]).toEqual([[`app ${G}`, `app ${G}`], 1]);
    await openVideo(V); expect([on.log.length, words]).toEqual([2, 2]);
  });
  it('a second tap while the first is being answered does nothing; the next one works', async () => {
    let go!: () => void; on.hold = new Promise((r) => { go = r; });
    const a = directions(50.4, 30.5, 'x', 'google'), b = directions(50.4, 30.5, 'x', 'google');
    go(); await a; await b;
    expect(on.log).toEqual([`app ${G}`]);
    await directions(50.4, 30.5, 'x', 'google'); expect(on.log).toHaveLength(2);
  });
  it('the native halves are compiled in and registered under the one name', () => {
    const r = (p: string) => readFileSync(p, 'utf8');
    expect(r('ios/App/App.xcodeproj/project.pbxproj').match(/InokOpenPlugin\.swift/g)).toHaveLength(6);
    expect(r('ios/App/App/InokBridgeViewController.swift')).toContain('registerPluginInstance(InokOpenPlugin())');
    expect(r('ios/App/App/InokOpenPlugin.swift')).toMatch(/jsName = "InokOpen"[^]*universalLinksOnly: true/);
    expect(r('android/app/src/main/java/info/inok/app/MainActivity.java')).toContain('registerPlugin(OpenPlugin.class)');
    expect(r('android/app/src/main/java/info/inok/app/OpenPlugin.java')).toMatch(/name = "InokOpen"[^]*FLAG_ACTIVITY_REQUIRE_NON_BROWSER/);
  });
});
