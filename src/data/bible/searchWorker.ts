// A-247 (cloud_50): the Scripture search off the main thread (typing never waits for it). Bundled by Vite (`?worker&url`, format es) and
// lowered to the engine floor like the page; one index per text + pack version, built here once and kept while the worker lives.
import { buildIndex, search, type SIndex, type SVerse } from './search';
import type { TextKey } from './types';

type In = { id: number; op: 'index'; key: TextKey; version: string; verses: SVerse[] } | { id: number; op: 'search'; key: TextKey; version: string; q: string; codes: string[] | null };
const kept = new Map<string, SIndex>();
const ctx = self as unknown as { onmessage: ((e: MessageEvent<In>) => void) | null; postMessage(m: unknown): void };
ctx.onmessage = (e) => {
  const m = e.data;
  const k = `${m.key}|${m.version}`;
  try {
    if (m.op === 'index') { kept.set(k, buildIndex(m.key, m.verses)); ctx.postMessage({ id: m.id, ok: true }); return; }
    const idx = kept.get(k);
    if (!idx) { ctx.postMessage({ id: m.id, missing: true }); return; }
    const allow = m.codes ? new Set(m.codes) : null;
    ctx.postMessage({ id: m.id, r: search(idx, m.q, allow ? (i) => allow.has(idx.verses[i].code) : undefined) });
  } catch (err) { ctx.postMessage({ id: m.id, error: String(err) }); }
};
