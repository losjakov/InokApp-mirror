import { beforeEach, describe, expect, it, vi } from 'vitest';
import uk from '@/i18n/uk.json'; import ru from '@/i18n/ru.json'; import en from '@/i18n/en.json';
import { distanceWords } from '@/data/search/geo';
import { nearby } from '@/data/map/geojson';
import type { MapPoint } from '@/data/repo/types';

const on = vi.hoisted(() => ({ android: true, may: false, alone: false, granted: true, lib: true, own: true, acc: 1500, log: [] as string[] }));
vi.mock('@/native/platform', () => ({ isAndroid: () => on.android, isIos: () => !on.android, isNative: () => true }));
vi.mock('@capacitor/core', async (orig) => ({ ...(await orig<object>()), registerPlugin: () => ({
  which: async () => { on.log.push('which'); return { may: on.may, alone: on.alone }; },
  once: async () => { on.log.push('own'); if (!on.own || !on.granted) throw new Error('no place'); return { lat: 50, lon: 30, accuracy: 1800 }; } }) }));
vi.mock('@capacitor/geolocation', () => ({ Geolocation: {
  getCurrentPosition: async () => { on.log.push('library'); if (!on.lib) throw new Error('OS-PLUG-GLOC-0002'); return { coords: { latitude: 50, longitude: 30, accuracy: on.acc } }; },
  checkPermissions: async () => ({ location: 'denied', coarseLocation: on.granted ? 'granted' : 'denied' }),
  requestPermissions: async () => { on.log.push('ask'); return {}; } } }));
import { currentPosition } from '@/native/geolocation';

/** A-316 (2) (cloud_54): RED on v1.0.25 - «1.9 км від вас» from a place known to a couple of kilometres. */
describe('A-316 (2) the words of a distance', () => {
  const words = (d: Record<string, string>, km: number, about: boolean) => distanceWords((k, p) => d[k].replace('{km}', String(p?.km)), { distance_km: km, distance_about: about });
  const KM = [0.4, 1.9, 2.0, 4.6, 35];
  it('approximate = whole kilometres, under two - «до 2 км»; exact = as before', () => {
    expect(KM.map((k) => words(uk, k, true))).toEqual(['до 2 км від вас', 'до 2 км від вас', 'близько 2 км від вас', 'близько 5 км від вас', 'близько 35 км від вас']);
    expect(KM.map((k) => words(uk, k, false))).toEqual(['0.4 км від вас', '1.9 км від вас', '2.0 км від вас', '4.6 км від вас', '35 км від вас']);
    for (const d of [ru, en]) {
      expect(new Set(KM.map((k) => words(d, k, true))).size).toBe(4);
      for (const k of KM) { expect(words(d, k, true)).not.toMatch(/\d[.,]\d|[{}]/); expect(words(d, k, false)).toContain(k === 35 ? '35' : k.toFixed(1)); }
    }
  });
  it('the mark travels with the kilometres', () => {
    const r = [{ code: 1, lat: 50.01, lon: 30 }] as MapPoint[];
    expect(nearby(r, { lat: 50, lon: 30, about: true }, 25)[0].distance_about).toBe(true);
    expect(nearby(r, { lat: 50, lon: 30 }, 25)[0].distance_about).toBe(false);
  });
});
describe('A-316 (2) where the place comes from', () => {
  beforeEach(() => { Object.assign(on, { android: true, may: false, alone: false, granted: true, lib: true, own: true, acc: 1500 }); on.log.length = 0; });
  it('Android = approximate always; iPhone by the accuracy the person allowed', async () => {
    on.acc = 20; expect(await currentPosition()).toEqual({ lat: 50, lon: 30, about: true, accuracy: 20 });
    on.android = false; expect((await currentPosition()).about).toBe(false);
    on.acc = 1000; expect((await currentPosition()).about).toBe(true);
    expect(on.log).toEqual(['which', 'library', 'library', 'library']);
  });
  it('Android 8 - 11 without Google Play services: our one ask, never the library; the permission first', async () => {
    on.may = on.alone = true; expect((await currentPosition()).accuracy).toBe(1800); expect(on.log).toEqual(['which', 'own']);
    on.log.length = 0; on.granted = false; await expect(currentPosition()).rejects.toThrow(); expect(on.log).toEqual(['which', 'ask', 'own']);
  });
  it('the library failed: Android 8 - 11 ask once more by the helper, a refusal and a new Android do not', async () => {
    on.lib = false; on.may = true; expect((await currentPosition()).lat).toBe(50); expect(on.log).toEqual(['which', 'library', 'own']);
    on.log.length = 0; on.granted = false; await expect(currentPosition()).rejects.toThrow('GLOC'); expect(on.log).toEqual(['which', 'library']);
    on.log.length = 0; on.granted = true; on.may = false; await expect(currentPosition()).rejects.toThrow('GLOC'); expect(on.log).toEqual(['which', 'library']);
  });
});
