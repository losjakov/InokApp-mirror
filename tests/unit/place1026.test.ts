import { describe, expect, it } from 'vitest';
import uk from '@/i18n/uk.json'; import ru from '@/i18n/ru.json'; import en from '@/i18n/en.json';
import { distanceWords } from '@/data/search/geo';
import { nearby } from '@/data/map/geojson';
import type { MapPoint } from '@/data/repo/types';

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
