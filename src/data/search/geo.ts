import type { Translate } from '@/i18n';

/** Haversine distance in km (shared by the list's «near me» filter, the distance sort and the card). */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

const formatKm = (km: number): string => (km < 10 ? km.toFixed(1) : String(Math.round(km)));

/** a point the distances are counted from; `about` = an approximate place (src/native/geolocation.ts `Position`) */
export interface From { lat: number; lon: number; about?: boolean }
/** what a row carries: the kilometres and, beside them, whether the place they are counted from is approximate */
export interface Distance { distance_km?: number; distance_about?: boolean }
export const distanceFrom = (at: From, r: { lat: number | null; lon: number | null }): Distance => ({ distance_km: distanceKm(at.lat, at.lon, r.lat!, r.lon!), distance_about: !!at.about });
export const distanceOf = (r?: Distance | null): Distance => ({ distance_km: r?.distance_km, distance_about: r?.distance_about });

/** the radius an approximate place stands for: under it «до 2 км від вас», on the map a circle no smaller (A-316 (2)) */
export const ABOUT_KM = 2;
/** THE words of a distance: exact «1.6 км від вас», approximate - whole kilometres, never closer than the place itself is known */
export function distanceWords(t: Translate, d: Distance): string | null {
  if (d.distance_km == null) return null;
  if (!d.distance_about) return t('card.distance', { km: formatKm(d.distance_km) });
  return d.distance_km < ABOUT_KM ? t('card.distance_near') : t('card.distance_about', { km: Math.round(d.distance_km) });
}
