import type { Db } from '@/data/db/types';
import workerUrl from './searchWorker.ts?worker&url';
import { buildIndex, search, type SearchResult, type SIndex, type SVerse } from './search';
import { bundledManifest, chapterOf } from './store';
import { partText } from './refs';
import type { BibleManifest, TextKey } from './types';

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
        for (const b of [...m.books].sort((a, c) => a.ord - c.ord)) {
          for (let ch = 1; ch <= b.chapters; ch++) {
            const c = await chapterOf(db, key, b.code, ch);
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

let worker: Worker | null | undefined;
let seq = 0;
type Answer = { ok?: boolean; missing?: boolean; r?: SearchResult; error?: string };
const waiting = new Map<number, (m: Answer) => void>();
const sent = new Set<string>();
function theWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(workerUrl, { type: 'module' });
    worker.onmessage = (e: MessageEvent<Answer & { id: number }>) => { const f = waiting.get(e.data.id); waiting.delete(e.data.id); f?.(e.data); };
    worker.onerror = () => { worker = null; for (const f of waiting.values()) f({ error: 'worker' }); waiting.clear(); };
  } catch { worker = null; }
  return worker;
}
const ask = (w: Worker, m: object) => new Promise<{ ok?: boolean; missing?: boolean; r?: SearchResult; error?: string }>((res) => { const id = ++seq; waiting.set(id, res); w.postMessage({ ...m, id }); });
const local = new Map<string, SIndex>();
function onMain(t: TextVerses, q: string, codes: string[] | null): SearchResult {
  const id = `${t.key}|${t.version}`;
  let idx = local.get(id);
  if (!idx) { idx = buildIndex(t.key, t.verses); local.set(id, idx); }
  const allow = codes ? new Set(codes) : null;
  return search(idx, q, allow ? (i) => allow.has(idx!.verses[i].code) : undefined);
}
/** the search of `q` in text `key` (codes = the part's books, null = all): the result's indexes point into `verses` */
export async function searchScripture(db: Db, key: TextKey, q: string, codes: string[] | null): Promise<{ r: SearchResult; verses: SVerse[] }> {
  const t = await versesOf(db, key);
  const w = theWorker();
  if (w) {
    const id = `${t.key}|${t.version}`;
    const m = { op: 'search', key: t.key, version: t.version, q, codes };
    let a = sent.has(id) ? await ask(w, m) : { missing: true } as { missing?: boolean; r?: SearchResult; error?: string };
    if (a.missing) { sent.add(id); const b = await ask(w, { op: 'index', key: t.key, version: t.version, verses: t.verses }); if (b.ok) a = await ask(w, m); }
    if (a.r) return { r: a.r, verses: t.verses };
  }
  return { r: onMain(t, q, codes), verses: t.verses };
}
