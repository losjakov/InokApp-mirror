import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSettings, saveSettings, settingsStored, DEFAULTS } from '@/state/settings';
import { loadReader, readerKept, resetReaderMemory, saveReader } from '@/state/readerSettings';

const store = new Map<string, string>();
vi.mock('@/app/crash', () => ({ reportQuietly: () => undefined }));
vi.mock('@capacitor-community/keep-awake', () => ({ KeepAwake: {} }));
vi.mock('@capacitor/preferences', () => ({ Preferences: {
  get: async ({ key }: { key: string }) => ({ value: store.get(key) ?? null }),
  set: async ({ key, value }: { key: string; value: string }) => { store.set(key, value); },
} }));
const kept = (k: string) => JSON.parse(store.get(k) ?? 'null') as Record<string, unknown> | null;

/** A-309 (cloud_54): «Екран не гасне» for a chapter and a publication: one choice in the app's settings, one flag of the window counted */
describe('A-309 the choice', () => {
  beforeEach(() => { store.clear(); resetReaderMemory(); });
  it('ON when nothing is stored; nothing written, a new install still tells itself from 1.0.0', async () => {
    expect(DEFAULTS.awake).toBe(true);
    expect((await loadSettings()).awake).toBe(true);
    expect(store.size).toBe(0);
    expect(await settingsStored()).toBe(false);
  });
  it('1.0.25\'s «off» in the reader is taken over once and kept in the same start, the other settings as they stood', async () => {
    store.set('settings', '{"lang":"ru","topics":["articles"],"analytics":false}');
    store.set('reader.v1', '{"text":"uk","awake":false}');
    expect(await loadSettings()).toMatchObject({ awake: false, lang: 'ru', incognito: true });
    expect(kept('settings')).toEqual({ lang: 'ru', topics: ['articles'], analytics: false, awake: false });
    await saveSettings({ ...(await loadSettings()), awake: true });
    expect((await loadSettings()).awake, 'turned on later: the old «off» never comes back').toBe(true);
  });
  it('also where `settings` was never stored - and that is no saved settings (A-64)', async () => {
    store.set('reader.v1', '{"awake":false}');
    expect((await loadSettings()).awake).toBe(false);
    expect(await settingsStored()).toBe(false);
    await loadReader('uk'); await saveReader({ size: 4 }, 'uk'); // the reader writes its own: the field is no longer there
    expect(kept('reader.v1')).not.toHaveProperty('awake');
    expect((await loadSettings()).awake).toBe(false);
    await saveSettings(await loadSettings());
    expect(await settingsStored()).toBe(true);
  });
  it('the choice never marks the reader as «kept» (A-266)', async () => {
    await saveSettings({ ...DEFAULTS, awake: false });
    await loadReader('uk');
    expect(readerKept()).toBe(false);
    expect(store.has('reader.v1')).toBe(false);
  });
});

describe('A-309 the holders of the one flag', () => {
  it('the native call only at 0 -> 1 and 1 -> 0, whichever page is first to go or to come', async () => {
    const { holdScreen, setAwakePlugin } = await import('@/native/keepAwake');
    const log: string[] = [];
    setAwakePlugin({ keepAwake: async () => { log.push('on'); }, allowSleep: async () => { log.push('off'); } });
    await holdScreen(true); await holdScreen(true); await holdScreen(false); // the publication comes, then the chapter leaves
    expect(log).toEqual(['on']);
    await holdScreen(false); expect(log).toEqual(['on', 'off']);
    await holdScreen(true); await holdScreen(false); await holdScreen(true); // the chapter leaves first
    expect(log).toEqual(['on', 'off', 'on', 'off', 'on']);
    await holdScreen(false); await holdScreen(false); await holdScreen(true); // one too many is no debt
    expect(log.slice(5)).toEqual(['off', 'on']);
    await holdScreen(false);
  });
});
