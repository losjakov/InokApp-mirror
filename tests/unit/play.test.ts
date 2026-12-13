import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Capacitor Preferences in node: a Map (the app's store of the offer's marks)
const store = new Map<string, string>();
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: store.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => { store.set(key, value); },
  },
}));
const shared = vi.hoisted(() => ({ calls: [] as unknown[], fail: null as Error | null }));
vi.mock('@capacitor/share', () => ({ Share: { share: async (o: unknown) => { if (shared.fail) throw shared.fail; shared.calls.push(o); } } }));
// the platform seam: android / ios as the native shell would say (isNative true for both)
vi.mock('@capacitor/core', async (orig) => { const m = await orig<typeof import('@capacitor/core')>(); const p = () => (globalThis as { __inokPlatform?: string }).__inokPlatform;
  return { ...m, Capacitor: { ...m.Capacitor, isNativePlatform: () => !!p(), getPlatform: () => p() ?? 'web' } }; });

import { AVAILABLE, appShareText, appShareUrl, appStoreLinksShown, appStorePageUrl, appStoreReviewUrl, checkUpdate, immediateUpdate, notFromPlay, openListing, playListingUrl, shareApp, storeLinksShown, type PlayUpdateInfo } from '@/native/play';
import { BANNER_PAUSE_DAYS, decideOffer, FLEXIBLE_STALE_DAYS, startupOffer, UPDATE_CHECK_MS } from '@/state/updateOffer';
import { versionBelow } from '@/app/version';
import { composeShare } from '@/native/intents';
import type { AppConfig } from '@/data/api/types';

const DAY = 86_400_000;
const g = globalThis as { __inokPlay?: unknown; __inokPlatform?: string };
/** the plugin, mocked: what Play answers + what the app asked of it */
function mockPlay(info: Partial<PlayUpdateInfo> | Error) {
  const asked: string[] = [];
  g.__inokPlay = {
    getAppUpdateInfo: async () => { asked.push('info'); if (info instanceof Error) throw info; return { updateAvailability: 1, ...info }; },
    openAppStore: async (o: object) => { asked.push(`store ${JSON.stringify(o)}`); },
    performImmediateUpdate: async () => { asked.push('immediate'); return { code: 0 }; },
    startFlexibleUpdate: async () => { asked.push('flexible'); return { code: 0 }; },
    completeFlexibleUpdate: async () => { asked.push('complete'); },
    addListener: async () => ({ remove: async () => undefined }),
  };
  return asked;
}
const cfg = (over: Omit<Partial<AppConfig>, 'features'> & { features?: Partial<AppConfig['features']> } = {}) =>
  ({ min_app_version: '1.0.0', ...over, features: { comments_write: false, embedded_player: false, ...over.features } }) as AppConfig;

beforeEach(() => { store.clear(); shared.calls.length = 0; });
afterEach(() => { delete g.__inokPlay; delete g.__inokPlatform; vi.unstubAllGlobals(); });

// A-80 1-3: «Поділитися» + «Оцінити» behind the site's switch (R-41), «Перевірити оновлення» always. Red on 1.0.3: none of it existed.
describe('A-80: the Play seam', () => {
  it('share + rate only while config says the listing is public; absent / false / offline = hidden', () => {
    expect(storeLinksShown(null)).toBe(false);
    expect(storeLinksShown(cfg())).toBe(false);
    expect(storeLinksShown(cfg({ features: { store_links: false } }))).toBe(false);
    expect(storeLinksShown(cfg({ features: { store_links: true } }))).toBe(true);
  });
  it('the Play URL = config.store_url, else the ONE constant built from the package id', () => {
    expect(playListingUrl(cfg())).toBe('https://play.google.com/store/apps/details?id=info.inok.app');
    expect(playListingUrl(cfg({ store_url: 'https://play.google.com/store/apps/details?id=info.inok.app&hl=uk' }))).toContain('&hl=uk');
  });
  // cloud_49 (A-210 / A-211, SPEC T2) - red on 1.0.21: the bare /app/get/ in every language, one short line, the link glued by a space
  describe('«Поділитися застосунком» (A-210)', () => {
    const t = (k: string) => (k === 'app.name' ? 'Монастирський вісник України' : JSON.parse(readFileSync('src/i18n/uk.json', 'utf8'))[k] as string);
    const tl = (lang: string) => (k: string) => JSON.parse(readFileSync(`src/i18n/${lang}.json`, 'utf8'))[k] as string;
    const live = { uk: 'UK config text', ru: 'RU config text', en: 'EN config text' };
    it('the link in the app\'s language: uk bare, ru / en `?lang=`', () => {
      expect(appShareUrl('uk')).toBe('https://inok.info/app/get/');
      expect(appShareUrl('ru')).toBe('https://inok.info/app/get/?lang=ru');
      expect(appShareUrl('en')).toBe('https://inok.info/app/get/?lang=en');
    });
    it('the text: config.share_app_text[lang] when the site gives it, else the bundled copy (absent / empty / no config)', () => {
      expect(appShareText(cfg({ share_app_text: live }), 'ru', 'B')).toBe('RU config text');
      expect(appShareText(cfg({ share_app_text: { uk: 'U' } }), 'en', 'B')).toBe('B');
      expect(appShareText(cfg({ share_app_text: { uk: '  ' } }), 'uk', 'B')).toBe('B');
      expect(appShareText(null, 'uk', 'B')).toBe('B');
    });
    it('the bundled copy = A-210\'s approved texts byte for byte: 6 lines, 4 «●» bullets, names both platforms', () => {
      for (const l of ['uk', 'ru', 'en']) {
        const x = tl(l)('about.share_text');
        expect(x.split('\n'), l).toHaveLength(6);
        expect(x.match(/\u25cf /g), l).toHaveLength(4);
        expect(x, l).toMatch(/Android/); expect(x, l).toMatch(/iPhone/);
        expect(x, l).not.toMatch(/\u2022/); // A-210 amended: «●», never «•»
      }
      expect(tl('uk')('about.share_text').startsWith('Друзі, ділюся застосунком «Монастирський вісник України»')).toBe(true);
    });
    it('Android: ONE text ending with "\\n" + the link, no separate url (the plugin would glue it with a space)', async () => {
      g.__inokPlatform = 'android';
      await shareApp(t, 'ru', cfg({ share_app_text: live }));
      expect(shared.calls[0]).toEqual({ title: 'Монастирський вісник України', text: 'RU config text\nhttps://inok.info/app/get/?lang=ru', dialogTitle: 'Монастирський вісник України' });
    });
    it('iOS / the web: two items - the text and the link', async () => {
      g.__inokPlatform = 'ios';
      await shareApp(t, 'en', cfg());
      expect(shared.calls[0]).toMatchObject({ title: 'Монастирський вісник України', text: tl('uk')('about.share_text'), url: 'https://inok.info/app/get/?lang=en' });
    });
    it('composeShare: the one rule', () => {
      expect(composeShare(true, 'a', 'https://x/')).toEqual({ text: 'a\nhttps://x/' });
      expect(composeShare(false, 'a', 'https://x/')).toEqual({ text: 'a', url: 'https://x/' });
    });
    it('a person\'s cancel is silent (isUserCancel) - nothing copied, no message', async () => {
      g.__inokPlatform = 'ios'; shared.fail = new Error('Share canceled');
      await expect(shareApp(t, 'uk', null)).resolves.toBeUndefined();
      shared.fail = null;
    });
    it('ONE condition and ONE call for «Ще -> Про застосунок» and the Home button (ShareFooter app mode, the key about.share)', () => {
      const about = readFileSync('src/pages/About.tsx', 'utf8'), home = readFileSync('src/pages/Home.tsx', 'utf8'), foot = readFileSync('src/components/ShareFooter.tsx', 'utf8');
      expect(about).toMatch(/appShareShown\(config\) &&/); expect(about).toMatch(/shareApp\(t, lang, config\)/);
      expect(home).toMatch(/appShareShown\(config\) && <ShareFooter app \/>/);
      expect(foot).toMatch(/shareApp\(t, lang, config\)/); expect(foot).toMatch(/t\('about\.share'\)/);
      // the button is the LAST thing of «Головна»
      expect(home.slice(home.indexOf('<ShareFooter app />')).split('\n')[1].trim()).toBe('</IonContent>');
    });
  });
  it('R-57: iOS reads only its own pair; the App Store page falls back to the app\'s id; the review form', () => {
    expect(appStoreLinksShown(cfg({ features: { store_links: true } }))).toBe(false);
    expect(appStoreLinksShown(cfg({ features: { app_store_links: true } }))).toBe(false); // no address = hidden
    expect(appStoreLinksShown(cfg({ features: { app_store_links: true }, app_store_url: 'https://apps.apple.com/app/id6835134380' }))).toBe(true);
    expect(appStorePageUrl(cfg())).toBe('https://apps.apple.com/app/id6835134380');
    expect(appStoreReviewUrl(cfg({ app_store_url: 'https://apps.apple.com/app/id6835134380' }))).toBe('https://apps.apple.com/app/id6835134380?action=write-review');
  });
  it('«Оцінити» opens the listing IN the Play app (com.android.vending) - never the In-App Review API', async () => {
    const asked = mockPlay({});
    await openListing(cfg());
    expect(asked).toEqual(['store {"androidPackageName":"info.inok.app","androidStorePackageName":"com.android.vending"}']);
    const src = readFileSync('src/native/play.ts', 'utf8') + readFileSync('src/pages/About.tsx', 'utf8');
    expect(src).not.toMatch(/requestReview|InAppReview|in-app-review/i);
    expect(Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies).filter((d) => /review/i.test(d))).toEqual([]);
  });
  it('update states: available / none / not from Play / error', async () => {
    mockPlay({ updateAvailability: AVAILABLE });
    expect((await checkUpdate()).state).toBe('available');
    mockPlay({ updateAvailability: 1 });
    expect((await checkUpdate()).state).toBe('none');
    mockPlay(new Error('-10: Install Error(-10): The app is not owned by any user on this device.'));
    expect((await checkUpdate()).state).toBe('not_play');
    mockPlay(new Error('GOOGLE_PLAY_SERVICES_UNAVAILABLE'));
    expect((await checkUpdate()).state).toBe('not_play');
    mockPlay(new Error('Task failed: network'));
    expect((await checkUpdate()).state).toBe('error');
    delete g.__inokPlay; // the browser / no Play at all
    expect((await checkUpdate()).state).toBe('not_play');
    expect(notFromPlay('-100')).toBe(false);
  });
  it('an update the row found -> Google\'s own flow; immediate not allowed -> the listing', async () => {
    let asked = mockPlay({});
    await immediateUpdate({ updateAvailability: AVAILABLE, immediateUpdateAllowed: true });
    expect(asked).toEqual(['immediate']);
    asked = mockPlay({});
    await immediateUpdate({ updateAvailability: AVAILABLE, immediateUpdateAllowed: false });
    expect(asked[0]).toMatch(/^store /);
  });
  it('the app never downloads or offers an APK (Play policy)', () => {
    for (const f of ['src/native/play.ts', 'src/pages/About.tsx', 'src/components/UpdateOffer.tsx', 'src/state/updateOffer.ts'])
      expect(readFileSync(f, 'utf8')).not.toMatch(/\.apk|REQUEST_INSTALL_PACKAGES|app\/\?/i);
    expect(readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8')).not.toMatch(/REQUEST_INSTALL_PACKAGES/);
  });
});

// A-80 ADDENDUM 1: the start-up offer. Red on 1.0.3 (no offer at all).
describe('A-80 ADDENDUM 1: the update offer', () => {
  const now = Date.UTC(2026, 10, 9, 10);
  const info = (o: Partial<PlayUpdateInfo>) => ({ state: 'available' as const, info: { updateAvailability: AVAILABLE, immediateUpdateAllowed: true, flexibleUpdateAllowed: true, ...o } });
  it('the two numbers are ONE constant each (3 days, 3 days) and Play is asked at most once a day', () => {
    expect([FLEXIBLE_STALE_DAYS, BANNER_PAUSE_DAYS, UPDATE_CHECK_MS]).toEqual([3, 3, DAY]);
  });
  it('immediate: installed below the site\'s min_app_version', () => {
    expect(decideOffer({ check: info({ clientVersionStalenessDays: 0 }), installed: '1.0.4', minVersion: '1.0.5', bannerAt: null, now })).toBe('immediate');
    expect(versionBelow('1.0.4', '1.0.10')).toBe(true);
    expect(versionBelow('1.1.0', '1.0.10')).toBe(false);
  });
  it('flexible: an update 3+ days in Play, the banner not shown for 3 days; fresher -> nothing', () => {
    expect(decideOffer({ check: info({ clientVersionStalenessDays: 3 }), installed: '1.0.4', minVersion: '1.0.0', bannerAt: null, now })).toBe('flexible');
    expect(decideOffer({ check: info({ clientVersionStalenessDays: 2 }), installed: '1.0.4', minVersion: '1.0.0', bannerAt: null, now })).toBe('none');
  });
  it('dismissed: the banner shown less than 3 days ago -> nothing; 3 days later -> again', () => {
    const c = info({ clientVersionStalenessDays: 9 });
    expect(decideOffer({ check: c, installed: '1.0.4', bannerAt: now - 2 * DAY, now })).toBe('none');
    expect(decideOffer({ check: c, installed: '1.0.4', bannerAt: now - 3 * DAY, now })).toBe('flexible');
  });
  it('none: no update; not from Play: nothing at start-up; downloaded earlier: «Перезапустити»', () => {
    expect(decideOffer({ check: { state: 'none', info: { updateAvailability: 1 } }, installed: '1.0.4', bannerAt: null, now })).toBe('none');
    expect(decideOffer({ check: { state: 'not_play' }, installed: '1.0.4', minVersion: '9.0.0', bannerAt: null, now })).toBe('none');
    expect(decideOffer({ check: { state: 'none', info: { updateAvailability: 1, installStatus: 11 } }, installed: '1.0.4', bannerAt: null, now })).toBe('restart');
  });
  it('start-up: the FLEXIBLE offer once a day, the banner\'s day saved; an error is asked again next start', async () => {
    let n = 0;
    const check = async () => { n++; return info({ clientVersionStalenessDays: 5 }); };
    expect((await startupOffer(check, { installed: '1.0.4', minVersion: '1.0.0', now })).offer).toBe('flexible');
    expect((await startupOffer(check, { installed: '1.0.4', minVersion: '1.0.0', now: now + DAY - 1 })).offer).toBe('none');
    expect(n).toBe(2); // F4: Play is asked at every start (a local call); only the flexible offer waits a day
    expect((await startupOffer(check, { installed: '1.0.4', minVersion: '1.0.0', now: now + DAY })).offer).toBe('none'); // banner rests 3 days
    expect((await startupOffer(check, { installed: '1.0.4', minVersion: '1.0.0', now: now + 3 * DAY })).offer).toBe('flexible');
    store.clear();
    expect((await startupOffer(async () => ({ state: 'error' as const }), { installed: '1.0.4', now })).offer).toBe('none');
    expect(store.size).toBe(0);
  });
  // F4 (REVIEW cloud_25): the once-a-day gate hid «Перезапустити» and the below-minimum update until a day passed. Red on 7ba6af7.
  it('F4: an update DOWNLOADED within the day -> «Перезапустити» at the next start', async () => {
    let downloaded = false;
    const check = async () => (downloaded
      ? { state: 'available' as const, info: { updateAvailability: AVAILABLE, installStatus: 11 } }
      : info({ clientVersionStalenessDays: 5 }));
    expect((await startupOffer(check, { installed: '1.0.4', minVersion: '1.0.0', now })).offer).toBe('flexible');
    downloaded = true; // «Оновити» tapped, the download finished, the app closed before «Перезапустити»
    expect((await startupOffer(check, { installed: '1.0.4', minVersion: '1.0.0', now: now + 60_000 })).offer).toBe('restart');
  });
  it('F4: below the site\'s minimum within the day -> the immediate update at EVERY start', async () => {
    const check = async () => info({ clientVersionStalenessDays: 0 });
    expect((await startupOffer(check, { installed: '1.0.4', minVersion: '1.0.0', now })).offer).toBe('none'); // the day's check: nothing
    // the site raised min_app_version an hour later: the next start goes to Google's screen, not tomorrow
    expect((await startupOffer(check, { installed: '1.0.4', minVersion: '1.0.5', now: now + 3_600_000 })).offer).toBe('immediate');
    expect((await startupOffer(check, { installed: '1.0.4', minVersion: '1.0.5', now: now + 7_200_000 })).offer).toBe('immediate'); // cancelled: again
  });
  it('F4: the flexible banner is still offered at most once a day (and rests 3 days after it was shown)', async () => {
    const check = async () => info({ clientVersionStalenessDays: 1 }); // too fresh at the day's check
    expect((await startupOffer(check, { installed: '1.0.4', minVersion: '1.0.0', now })).offer).toBe('none');
    const stale = async () => info({ clientVersionStalenessDays: 3 }); // stale an hour later: the flexible rule waits for its day
    expect((await startupOffer(stale, { installed: '1.0.4', minVersion: '1.0.0', now: now + 3_600_000 })).offer).toBe('none');
    expect((await startupOffer(stale, { installed: '1.0.4', minVersion: '1.0.0', now: now + DAY })).offer).toBe('flexible');
  });
});
