import { beforeEach, describe, expect, it, vi } from 'vitest';

/** cloud_50 T4 (RUN 9, walk newest iPad: «slow first=2066»; RUN 8 oldest iPad first=1619 - CD Q17 (3): a second miss = a defect, fix the
 * warm-up, never the threshold): «Святе Письмо» opening starts reading the text and building its index in the worker; the first search
 * reuses that one index (no second «index» message) - so the first search only searches. */
vi.mock('@/data/bible/store', () => ({
  listOf: () => Promise.resolve(null),
  bundledManifest: () => Promise.resolve({ texts: [{ key: 'uk', version: 'v1' }], books: [{ code: 'mt', ord: 1, chapters: 1 }] }),
  textChapters: () => Promise.resolve(() => Promise.resolve({ verses: [{ v: 3, parts: ['Блаженні вбогі духом'] }] })),
}));
vi.mock('@/data/bible/refs', () => ({ partText: (x: string) => x }));
vi.mock('@/data/bible/searchWorker.ts?worker&url', () => ({ default: 'w.js' }));

const posted: string[] = [];
class FakeWorker {
  onmessage: ((e: { data: object }) => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage(m: { op: string; id: number }) {
    posted.push(m.op);
    setTimeout(() => this.onmessage?.({ data: m.op === 'index' ? { id: m.id, ok: true } : { id: m.id, r: { tier1: [0], tier2: [], marks: [], similarMarks: [] } } }), 5);
  }
}
beforeEach(() => { posted.length = 0; (globalThis as { Worker?: unknown }).Worker = FakeWorker; });

describe('T4 the Scripture index is warmed when the screen opens', () => {
  it('warmScripture sends the index before any search; the first search then sends only «search»', async () => {
    const m = await import('@/data/bible/scriptureSearch');
    const db = {} as never;
    expect(typeof m.warmScripture).toBe('function');
    m.warmScripture(db, 'uk' as never);
    await new Promise((r) => setTimeout(r, 30));
    expect(posted).toEqual(['index']);
    const r = await m.searchScripture(db, 'uk' as never, 'блаженні', null);
    expect(r.r.tier1).toEqual([0]);
    expect(posted).toEqual(['index', 'search']);
  });
  it('the screen calls the warm-up with its text', async () => {
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('src/components/bible/ScriptureSearch.tsx', 'utf8')).toMatch(/useEffect\(\(\) => \{ if \(db\) warmScripture\(db, key\); \}, \[db, key\]\);/);
  });
});
