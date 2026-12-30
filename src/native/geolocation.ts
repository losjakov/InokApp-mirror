import { registerPlugin } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { isAndroid } from './platform';

/** `about` = an approximate place (A-316 (2)): the distances are said in whole kilometres, the map draws a circle; `accuracy` in metres */
export interface Position { lat: number; lon: number; about: boolean; accuracy: number }

/** THE one rule: Android always (the app asks for the coarse place alone), iPhone when the person switched «Точна геопозиція» off */
const ABOUT_M = 1000;
const place = (lat: number, lon: number, accuracy: number): Position => ({ lat, lon, accuracy, about: isAndroid() || accuracy >= ABOUT_M });

/** Android 8 - 11 without Google Play services: the library asks the GPS there, which needs the exact place (PlacePlugin.java) */
const Own = registerPlugin<{ which(): Promise<{ may: boolean; alone: boolean }>; once(): Promise<{ lat: number; lon: number; accuracy: number }> }>('InokPlace');
const own = async (): Promise<Position> => { const p = await Own.once(); return place(p.lat, p.lon, p.accuracy); };

/** One shot, 10 s, cached up to 2 min. Throws when denied/unavailable — the caller shows `monasteries.no_location`. */
export async function currentPosition(): Promise<Position> {
  const w = isAndroid() ? await Own.which().catch(() => null) : null;
  if (w?.alone) {
    if (!(await locationGranted())) await Geolocation.requestPermissions({ permissions: ['coarseLocation'] });
    return own(); // refused = the helper's own reject
  }
  try {
    const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 10000, maximumAge: 120000 });
    return place(p.coords.latitude, p.coords.longitude, p.coords.accuracy ?? 0);
  } catch (e) {
    if (w?.may && (await locationGranted())) return own();
    throw e;
  }
}

/** True when location may be read WITHOUT a prompt (already granted) — the home screen fills «Поруч» only then; otherwise it
 *  shows a one-line invitation and asks on tap. */
export async function locationGranted(): Promise<boolean> {
  try {
    const s = await Geolocation.checkPermissions();
    return s.location === 'granted' || s.coarseLocation === 'granted';
  } catch {
    return false;
  }
}
