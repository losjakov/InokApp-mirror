/**
 * A-186 (cloud_47, T1): ONE rule for «Показати на карті» - every entry (the quick sheet of every monastery list, the card's «На карті») navigates
 * to `/map?code=<code>`; the Map tab (kept mounted, Ionic) reads that request on EVERY navigation that carries it, not only at mount:
 * the house selected, its marker card open, «поруч» OFF, the whole-Ukraine fit and the office card dropped, the camera flown to the house at
 * FOCUS_ZOOM («квартал») whatever the previous zoom. The tab button / Back = the LAST view (the page's own state, kept while the app runs).
 * The same request in the other map modes: Apple's map centres on the pin and opens its callout; the list fallback puts the house first.
 */
export const FOCUS_ZOOM = 13;
/** Apple's map: the same «квартал» as a region (metres across) - MKMapView takes a span, not a zoom */
export const FOCUS_METERS = 3000;

/** the request carried by an address: `code` a positive whole number, anything else = none */
export function showRequest(search: string): number | null {
  const v = new URLSearchParams(search).get('code');
  if (v == null || !/^\d+$/.test(v)) return null;
  const n = Number(v);
  return n > 0 ? n : null;
}

/** the part of the Map tab's view a request decides (the camera itself follows `selected` + the focus) */
export interface MapView { selected: number | null; nearOn: boolean; whole: boolean; placeOpen: boolean }
export const applyShow = (v: MapView, code: number): MapView => ({ ...v, selected: code, nearOn: false, whole: false, placeOpen: false });

/** the list fallback (A-182): the requested house first (the rest in their order), null = the list as it is */
export function focusFirst<T extends { code: number }>(rows: T[], code: number | null): T[] {
  if (code == null) return rows;
  const i = rows.findIndex((r) => r.code === code);
  return i <= 0 ? rows : [rows[i], ...rows.slice(0, i), ...rows.slice(i + 1)];
}
