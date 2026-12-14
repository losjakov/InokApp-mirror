import { afterEach, describe, expect, it, vi } from 'vitest';

// cloud_50 (mirror run 49236224678): the live source fetched the bundled Scripture pack by a RELATIVE path - a cold start on
// /bible/mt/5 asked /bible/mt/bundled/bible/... and the chapter spun for ever on the iOS simulator. Every bundled file = from the root.
describe('bundled files are asked from the root, whatever the route', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules(); });
  it('bibleBundled + bundled() from /bible/mt/5', async () => {
    vi.stubEnv('VITE_DATA', 'live');
    const asked: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { asked.push(new URL(u, 'https://localhost/bible/mt/5').pathname); return new Response('x', { status: 404 }); }));
    vi.resetModules();
    const { dataSource } = await import('@/data/source');
    await dataSource().bibleBundled('manifest').catch(() => null);
    await dataSource().bibleBundled('uk').catch(() => null);
    await dataSource().bundled().catch(() => null);
    expect(asked.length).toBe(3);
    for (const p of asked) expect(p).toMatch(/^\/bundled\//);
  });
});
