import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ESLint } from 'eslint';

const quiet = vi.fn();
vi.mock('@/app/crash', () => ({ reportQuietly: (...a: unknown[]) => quiet(...a) }));
vi.mock('@capacitor-community/keep-awake', () => ({ KeepAwake: { keepAwake: async () => undefined, allowSleep: async () => undefined } }));

/** Capacitor's plugin proxy: EVERY property name is a native method; an unknown one rejects «"X.name()" is not implemented on android». */
const proxyPlugin = (calls: string[]) => new Proxy({}, {
  get: (_t, name) => (..._a: unknown[]) => {
    calls.push(String(name));
    return name === 'keepAwake' || name === 'allowSleep' ? Promise.resolve() : Promise.reject(new Error(`"KeepAwake.${String(name)}()" is not implemented on android`));
  },
}) as { keepAwake(): Promise<void>; allowSleep(): Promise<void> };

describe('A-245 keep-awake (the 1.0.22 chapter crash)', () => {
  const seen: unknown[] = [];
  const onRej = (r: unknown) => { seen.push(r); };
  beforeEach(() => { seen.length = 0; quiet.mockReset(); process.on('unhandledRejection', onRej); });
  afterEach(() => { process.off('unhandledRejection', onRej); });
  const tick = () => new Promise((r) => setTimeout(r, 20));

  it('RED reproduction: a promise resolved WITH the proxy calls its native «then» -> the exact 1.0.22 message, unheld', async () => {
    const calls: string[] = [];
    const p = proxyPlugin(calls);
    // the v1.0.22 line: import(...).then(({ KeepAwake }) => KeepAwake) - resolving with the proxy
    void Promise.resolve({ KeepAwake: p }).then(({ KeepAwake }) => KeepAwake).then((k) => k.keepAwake()).catch(() => undefined);
    await tick();
    expect(calls).toContain('then');
    expect(String((seen[0] as Error)?.message)).toBe('"KeepAwake.then()" is not implemented on android');
  });

  it('holdScreen calls the plugin directly: no «then» on the proxy, no unhandled rejection', async () => {
    const { holdScreen, setAwakePlugin } = await import('@/native/keepAwake');
    const calls: string[] = [];
    setAwakePlugin(proxyPlugin(calls));
    await holdScreen(true); await holdScreen(false);
    await tick();
    expect(calls).toEqual(['keepAwake', 'allowSleep']);
    expect(seen).toEqual([]);
  });

  it('a failing plugin (reject or throw) is reported quietly, the caller never sees it', async () => {
    const { holdScreen, setAwakePlugin } = await import('@/native/keepAwake');
    setAwakePlugin({ keepAwake: () => Promise.reject(new Error('UNIMPLEMENTED')), allowSleep: () => { throw new Error('sync'); } });
    await expect(holdScreen(true)).resolves.toBeUndefined();
    await expect(holdScreen(false)).resolves.toBeUndefined();
    await tick();
    expect(quiet).toHaveBeenCalledTimes(2);
    expect(seen).toEqual([]);
  });

  it('the lint guard fails the 1.0.22 pattern (arrow or block body) and passes a static import', async () => {
    const lint = new ESLint();
    const bad1 = "export const ka = () => import('@capacitor-community/keep-awake').then(({ KeepAwake }) => KeepAwake);\n";
    const bad2 = "export const ka = () => import('@capacitor/share').then((m) => { return m.Share; });\n";
    const good = "import { KeepAwake } from '@capacitor-community/keep-awake';\nexport const ka = () => import('@capacitor/share').then(({ Share }) => Share.share({ text: 'x' }));\nexport const k = KeepAwake;\n";
    const [r1] = await lint.lintText(bad1, { filePath: 'src/x.ts' });
    const [r2] = await lint.lintText(bad2, { filePath: 'src/x.ts' });
    const [r3] = await lint.lintText(good, { filePath: 'src/x.ts' });
    expect(r1.messages.map((m) => m.message).join()).toContain('A-245');
    expect(r2.messages.map((m) => m.message).join()).toContain('A-245');
    expect(r3.messages.filter((m) => m.message.includes('A-245'))).toEqual([]);
  });
});
