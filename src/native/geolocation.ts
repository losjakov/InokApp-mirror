import { useSyncExternalStore } from 'react';
import { registerPlugin } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { isAndroid } from './platform';

/** `about` = an approximate place (A-316 (2)): the distances are said in whole kilometres, the map draws a circle; `accuracy` in metres */
export interface Position { lat: number; lon: number; about: boolean; accuracy: number }

/** THE one rule: Android always (the app asks for the coarse place alone), iPhone when the person switched «Точна геопозиція» off */
const ABOUT_M = 1000;
const place = (lat: number, lon: number, accuracy: number): Position => ({ lat, lon, accuracy, about: isAndroid() || accuracy >= ABOUT_M });

/**
 * cloud_54 (A-317, CD_ORDER_PLACE «the engineering basis»): THE owner of the person's place; every screen only reads it (`usePlace`).
 * Android gives a coarse client a place at most once in 10 minutes (AOSP LocationProviderManager, MIN_COARSE_INTERVAL_MS) and keeps a SEPARATE last
 * place for it, so by nature it is 10 minutes old and more. 1.0.26 took none older than 2 minutes and said «недоступне» in between (his phone,
 * 30.12). So: a place younger than an hour is given at once - the memory, then the system's last ones - and a fresh ask goes on behind it.
 * Nothing is stored and nothing is sent. `refused` = no permission (or the phone's location is off); a refusal never takes a known place off.
 */
export type Place = { s: 'start' | 'none' | 'finding' | 'refused' | 'not_found' } | { s: 'known'; pos: Position };
/** older = not shown: a person who has travelled must not see another city */
const OLD_MS = 3_600_000;
/** younger = no new ask */
const FRESH_MS = 120_000;
/** the words «not found» come after this; the ask itself listens on (a late place takes them off) */
const WORDS_MS = 20_000;
const ASK_MS = 60_000;
/** closer than this to the known one = the same place, only younger: no list and no map moves */
const SAME_M = 300;

/** PlacePlugin.java: the last places of Google and of every provider, the youngest by the clock that nobody can move; one fresh ask of all */
interface Own { last(): Promise<{ lat?: number; lon?: number; accuracy?: number; age?: number }>; fresh(o: { ms: number }): Promise<{ lat: number; lon: number; accuracy: number; age: number }> }
const Own = registerPlugin<Own>('InokPlace');

let now: Place = { s: 'start' };
let since = { wall: 0, run: 0 };
let flight: Promise<void> | null = null;
let turn = 0; // an ask whose permission is gone may not answer any more
const heard = new Set<() => void>();
const set = (p: Place) => { if (p.s === now.s && p.s !== 'known') return; now = p; heard.forEach((f) => f()); };
/** the known place's age. The wall clock can be moved, the run clock stands while the phone sleeps: the larger one; a clock moved back = too old */
const age = (): number => { const w = Date.now() - since.wall; return now.s !== 'known' || w < 0 ? Infinity : Math.max(w, performance.now() - since.run); };
const metres = (a: Position, b: Position) => Math.hypot((a.lat - b.lat) * 111_320, (a.lon - b.lon) * 111_320 * Math.cos((a.lat * Math.PI) / 180));
const known = (pos: Position, old: number) => {
  if (old > OLD_MS || old >= age()) return;
  since = { wall: Date.now() - old, run: performance.now() - old };
  if (now.s !== 'known' || now.pos.about !== pos.about || metres(now.pos, pos) > SAME_M) set({ s: 'known', pos });
};

async function fresh(): Promise<[Position, number]> {
  if (isAndroid()) { const p = await Own.fresh({ ms: ASK_MS }); return [place(p.lat, p.lon, p.accuracy), p.age]; }
  const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: ASK_MS, maximumAge: FRESH_MS });
  return [place(p.coords.latitude, p.coords.longitude, p.coords.accuracy ?? 0), Math.max(0, Date.now() - (p.timestamp || Date.now()))];
}

let words = 0;
const notFound = () => { if (age() > OLD_MS) set({ s: 'not_found' }); };
const find = () => { set({ s: 'finding' }); window.clearTimeout(words); words = window.setTimeout(notFound, WORDS_MS); };
/** the permission is gone (or the location switched off): the place is forgotten, an ask under way answers nobody */
const forget = (s: 'none' | 'refused') => { turn++; flight = null; window.clearTimeout(words); set({ s }); };

async function ask(prompt: boolean): Promise<void> {
  let ok = await locationGranted();
  if (!ok && prompt) {
    await Geolocation.requestPermissions({ permissions: ['coarseLocation'] }).catch(() => undefined); // location switched off = it rejects
    ok = await locationGranted();
  }
  if (!ok && age() <= OLD_MS && (await switchedOff())) return; // the phone's location is off, the permission stands: the known place stays
  if (!ok) { forget(prompt || now.s === 'refused' ? 'refused' : 'none'); return; }
  const my = ++turn;
  if (age() > OLD_MS) {
    find();
    if (isAndroid()) await Own.last().then((p) => { if (my === turn && p.lat != null && p.lon != null) known(place(p.lat, p.lon, p.accuracy ?? 0), p.age ?? 0); }).catch(() => undefined);
  }
  if (age() < FRESH_MS) return;
  await fresh().then(([p, old]) => { if (my === turn) known(p, old); }).catch(() => undefined);
  if (my === turn) { window.clearTimeout(words); notFound(); }
}

/** The one ask; two screens asking together share it. `prompt` = the person tapped: the permission may be asked; else never a system question */
export function askPlace(prompt: boolean): Promise<void> {
  if (flight && prompt) {
    if (now.s === 'not_found') find(); // it still listens: the tap is answered by the words of a new wait
    else if (now.s !== 'known' && now.s !== 'finding') return flight.then(() => askPlace(true)); // a quiet look, it asks the person nothing
  }
  if (flight) return flight;
  const mine = ask(prompt).finally(() => { if (flight === mine) flight = null; });
  return (flight = mine);
}

const hear = (f: () => void) => {
  heard.add(f);
  if (heard.size === 1) document.addEventListener('visibilitychange', back);
  return () => { heard.delete(f); if (!heard.size) document.removeEventListener('visibilitychange', back); };
};
/** the return to the app: a quiet look (the permission may be gone, the place too old) */
const back = () => { if (document.visibilityState !== 'visible' || now.s === 'start') return;
  void locationGranted().then(async (ok) => {
    if (!ok && !(await switchedOff())) forget(now.s === 'refused' ? 'refused' : 'none');
    await flight; // one that the leaving ended (Android), or one still listening
    await askPlace(false);
  });
};

export const usePlace = (): Place => useSyncExternalStore(hear, () => now);
/** the words of a place that is not there (`monasteries.no_location` = a refused permission only); null = nothing to say */
export const placeWords = (p: Place): 'place.finding' | 'place.not_found' | 'monasteries.no_location' | null =>
  p.s === 'finding' ? 'place.finding' : p.s === 'not_found' ? 'place.not_found' : p.s === 'refused' ? 'monasteries.no_location' : null;

/** the plugin refuses the very question while the phone's location is off */
const switchedOff = (): Promise<boolean> => Geolocation.checkPermissions().then(() => false, () => true);
/** True when location may be read WITHOUT a prompt (already granted) */
export async function locationGranted(): Promise<boolean> {
  try {
    const s = await Geolocation.checkPermissions();
    return s.location === 'granted' || s.coarseLocation === 'granted';
  } catch {
    return false;
  }
}
