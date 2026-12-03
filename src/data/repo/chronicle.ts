import type { Db } from '@/data/db/types';
import { apiBytes } from '@/data/api/client';
import { dataSource } from '@/data/source';
import type { Lang } from '@/i18n';
import { cacheGet, cacheSet } from './cache';

/**
 * R-72 (cloud_47, T10; InokSite 596 (3), 597 (3)-(4); boards 08, 09): «Літопис випробувань» - the site's chronicle answer (THE page's own
 * query keys), the app asks NEWEST FIRST (`sort=desc`; the site's own default stays `asc`). Every answer is kept per its query + language;
 * offline: the kept answer of that query, else the kept default view of that year (its order turned here) - with the note; the place facets
 * and the file need the network. The entries carry no kind, so kinds filter on the server only (cloud's decision, REPORT).
 */
export interface ChronicleEntry { date: string; item_id: number; lead: string }
export interface ChronicleKind { id: number; name: string; count: number; on: boolean }
export interface PlaceFacet { id: number; code: number; count: number }
export interface Chronicle {
  year: number; years: number[]; period: { from: string; to: string }; bad: boolean; sort: 'asc' | 'desc'; entries: ChronicleEntry[]; total: number;
  kinds: ChronicleKind[]; bounds: { first: string; today: string; max_days: number }; span: { first: string; last: string } | null;
  recent: { from: string; to: string }; updated_at: string; facets: { eparchies: PlaceFacet[]; monasteries: PlaceFacet[] }; export_url: string;
}
export interface ChronicleQuery { year: number | null; start: string | null; end: string | null; hide: number[]; epa: number | null; mon: number | null; sort: 'asc' | 'desc' }
export const CHRONICLE_DEFAULT: ChronicleQuery = { year: null, start: null, end: null, hide: [], epa: null, mon: null, sort: 'desc' };
/** THE request (the site page's own keys; the hidden kinds in one order, so one query = one kept answer) */
export function chronicleQs(lang: Lang, q: ChronicleQuery): string {
  const p = new URLSearchParams({ lang });
  if (q.year != null) p.set('year', String(q.year));
  if (q.start) p.set('start', q.start);
  if (q.end) p.set('end', q.end);
  if (q.hide.length) p.set('hide', [...q.hide].sort((a, b) => a - b).join(','));
  p.set('sort', q.sort);
  if (q.epa != null) p.set('epa', String(q.epa));
  if (q.mon != null) p.set('mon', String(q.mon));
  return `chronicle?${p.toString().replace(/%2C/g, ',')}`;
}
const keyOf = (qs: string) => `chronicle:${qs}`;
const yearKey = (lang: Lang, year: number | null) => `chronicle:year:${lang}:${year ?? 'now'}`;
const isDefault = (q: ChronicleQuery) => !q.start && !q.end && !q.hide.length && q.epa == null && q.mon == null;

export type ChronicleRead = { data: Chronicle; offline: boolean };
export async function readChronicle(db: Db, lang: Lang, q: ChronicleQuery): Promise<ChronicleRead> {
  const qs = chronicleQs(lang, q);
  try {
    const data = await dataSource().chronicle(qs);
    await cacheSet(db, keyOf(qs), data);
    if (isDefault(q)) await cacheSet(db, yearKey(lang, q.year), data);
    return { data, offline: false };
  } catch (e) {
    const exact = (await cacheGet<Chronicle>(db, keyOf(qs)))?.value;
    if (exact) return { data: exact, offline: true };
    const year = (await cacheGet<Chronicle>(db, yearKey(lang, q.year)))?.value;
    if (year) return { data: inOrder(year, q.sort), offline: true };
    throw e;
  }
}
/** the kept answer in the asked order (the entries only: the counts are the answer's own) */
export const inOrder = (c: Chronicle, sort: 'asc' | 'desc'): Chronicle => (c.sort === sort ? c : { ...c, sort, entries: [...c.entries].reverse() });

/** the month groups in the entries' order: `2026-11` -> its entries */
export function monthsOf(entries: ChronicleEntry[]): { key: string; entries: ChronicleEntry[] }[] {
  const out: { key: string; entries: ChronicleEntry[] }[] = [];
  for (const e of entries) {
    const k = e.date.slice(0, 7);
    if (out[out.length - 1]?.key !== k) out.push({ key: k, entries: [] });
    out[out.length - 1].entries.push(e);
  }
  return out;
}
/** the site's own file of what is shown (`export_url` + `&export=pdf|docx`, `&links=0` without the links) */
export const fileUrl = (c: Pick<Chronicle, 'export_url'>, format: 'pdf' | 'docx', links: boolean): string =>
  `${c.export_url}${c.export_url.includes('?') ? '&' : '?'}export=${format}${links ? '' : '&links=0'}`;
export const FILE_TYPES = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' } as const;
export const fileName = (c: Pick<Chronicle, 'period'>, format: 'pdf' | 'docx'): string => `litopys_${c.period.from}_${c.period.to}.${format}`;
/** the bytes of the site's file (429 = the site's limit: 10 per 10 min) */
export const fetchFile = (url: string): Promise<Uint8Array> => apiBytes(url);
