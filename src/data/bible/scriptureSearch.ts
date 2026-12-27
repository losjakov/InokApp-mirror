import type { Db } from '@/data/db/types';
import workerUrl from './searchWorker.ts?worker&url';
import { buildIndex, search, setTitla, type SearchResult, type SIndex, type SVerse } from './search';
import { bundledManifest, listOf, textChapters } from './store';
import { partText } from './refs';
import type { BibleManifest, TextKey, Titla } from './types';

/**
 * A-247 (cloud_50): THE Scripture search's client. The verses of a text are read once per text + pack version from the unpacked bundled
 * pack (`chapterOf`: a text not yet unpacked is unpacked here - offline, as T9) and kept in memory; the index is built and searched in a
 * module worker (WebView 98 / iOS 15 have module workers); where a worker cannot start, the same pure code runs on the main thread
 * (one spec: `search.ts`). «вирішено хмарою»: the index is kept in memory only (rebuilt per app start, ~0.5 s for the largest text).
 */
export interface TextVerses { key: TextKey; version: string; verses: SVerse[] }
const texts = new Map<string, Promise<TextVerses>>();
export function versesOf(db: Db, key: TextKey): Promise<TextVerses> {
  const p0 = bundledManifest().then(async (m: BibleManifest) => {
    const version = m.texts.find((x) => x.key === key)?.version ?? '';
    const id = `${key}|${version}`;
    let p = texts.get(id);
    if (!p) {
      p = (async () => {
        const verses: SVerse[] = [];
        const chapter = await textChapters(db, key);
        for (const b of [...m.books].sort((a, c) => a.ord - c.ord)) {
          for (let ch = 1; ch <= b.chapters; ch++) {
            const c = await chapter(b.code, ch);
            for (const v of c?.verses ?? []) if (!v.supplied) verses.push({ code: b.code, ch, v: v.v, raw: v.parts.map((x) => partText(x, key, false)).join(' ') });
          }
        }
        return { key, version, verses };
      })();
      p.catch(() => texts.delete(id));
      texts.set(id, p);
    }
    return p;
  });
  return p0;
}

/** a text with the lists its search needs (A-289); `version` = the pack's + the lists': a renewed list = another index at the NEXT search */
interface Searched extends TextVerses { families: string[]; titla: Titla }
async function searched(db: Db, key: TextKey): Promise<Searched> {
  const list = <K extends 'titla' | `forms_${TextKey}`>(k: K) => listOf(db, k).catch(() => null); // no list = the word itself, never an error
  const [t, forms, titla] = await Promise.all([versesOf(db, key), list(`forms_${key}`), list('titla')]);
  if (titla) setTitla(titla.list);
  return { ...t, version: [t.version, forms?.version ?? '', titla?.version ?? ''].join('|'), families: forms?.list.families ?? [], titla: titla?.list ?? {} };
}

let worker: Worker | null | undefined;
let seq = 0;
type Answer = { ok?: boolean; missing?: boolean; r?: SearchResult; error?: string };
const waiting = new Map<number, (m: Answer) => void>();
/** text id -> the worker has (or is building) its index: ONE promise, shared by the warm-up and the first search */
const indexed = new Map<string, Promise<boolean>>();
function theWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(workerUrl, { type: 'module' });
    worker.onmessage = (e: MessageEvent<Answer & { id: number }>) => { const f = waiting.get(e.data.id); waiting.delete(e.data.id); f?.(e.data); };
    worker.onerror = () => { worker = null; indexed.clear(); for (const f of waiting.values()) f({ error: 'worker' }); waiting.clear(); };
  } catch { worker = null; }
  return worker;
}
const ask = (w: Worker, m: object) => new Promise<Answer>((res) => { const id = ++seq; waiting.set(id, res); w.postMessage({ ...m, id }); });
function ensureIndexed(w: Worker, t: Searched, again = false): Promise<boolean> {
  const id = `${t.key}|${t.version}`;
  let p = again ? undefined : indexed.get(id);
  if (!p) {
    p = ask(w, { op: 'index', key: t.key, version: t.version, verses: t.verses, families: t.families, titla: t.titla }).then((b) => !!b.ok);
    indexed.set(id, p);
  }
  return p;
}
/** cloud_50 T4 (RUN 9: the first search 2066 ms on the newest iPad, 1619 on the oldest - CD: a warm-up, not a threshold): «Святе Письмо»
 *  opens -> the shown text's verses are read and its index built in the worker while the person looks at the books; the first search then
 *  only searches. Errors are the search's to report (it retries the same steps). */
export function warmScripture(db: Db, key: TextKey): void {
  void searched(db, key).then((t) => { const w = theWorker(); if (w) return ensureIndexed(w, t); return undefined; }).catch(() => undefined);
}
const local = new Map<string, SIndex>();
function onMain(t: Searched, q: string, codes: string[] | null): SearchResult {
  const id = `${t.key}|${t.version}`;
  let idx = local.get(id);
  if (!idx) { idx = buildIndex(t.key, t.verses, t.families); local.set(id, idx); }
  const allow = codes ? new Set(codes) : null;
  return search(idx, q, allow ? (i) => allow.has(idx!.verses[i].code) : undefined);
}
/** the search of `q` in text `key` (codes = the part's books, null = all): the result's indexes point into `verses` */
export async function searchScripture(db: Db, key: TextKey, q: string, codes: string[] | null): Promise<{ r: SearchResult; verses: SVerse[] }> {
  const t = await searched(db, key);
  const w = theWorker();
  if (w) {
    const m = { op: 'search', key: t.key, version: t.version, q, codes };
    let a: Answer = (await ensureIndexed(w, t)) ? await ask(w, m) : { missing: true };
    if (a.missing && (await ensureIndexed(w, t, true))) a = await ask(w, m);
    if (a.r) return { r: a.r, verses: t.verses };
  }
  return { r: onMain(t, q, codes), verses: t.verses };
}
