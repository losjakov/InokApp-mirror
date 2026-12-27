// A-247 (cloud_50): the Scripture search off the main thread (typing never waits for it). Bundled by Vite (`?worker&url`, format es) and
// lowered to the engine floor like the page; one index per text - the last asked version of its pack and lists (A-289), kept while the worker lives.
import { buildIndex, search, setTitla, type SIndex, type SVerse } from './search';
import type { TextKey, Titla } from './types';

type In = { id: number; op: 'index'; key: TextKey; version: string; verses: SVerse[]; families: string[]; titla: Titla } | { id: number; op: 'search'; key: TextKey; version: string; q: string; codes: string[] | null };
const kept = new Map<TextKey, { version: string; idx: SIndex }>();
const ctx = self as unknown as { onmessage: ((e: MessageEvent<In>) => void) | null; postMessage(m: unknown): void };
ctx.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.op === 'index') { setTitla(m.titla); kept.set(m.key, { version: m.version, idx: buildIndex(m.key, m.verses, m.families) }); ctx.postMessage({ id: m.id, ok: true }); return; }
    const k = kept.get(m.key); const idx = k?.version === m.version ? k.idx : null;
    if (!idx) { ctx.postMessage({ id: m.id, missing: true }); return; }
    const allow = m.codes ? new Set(m.codes) : null;
    ctx.postMessage({ id: m.id, r: search(idx, m.q, allow ? (i) => allow.has(idx.verses[i].code) : undefined) });
  } catch (err) { ctx.postMessage({ id: m.id, error: String(err) }); }
};
