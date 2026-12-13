import { beforeEach, describe, expect, it, vi } from 'vitest';
import { groundOf, keyOf, loadReader, readerDefaults, readerFrom, resetReaderMemory, saveReader } from '@/state/readerSettings';

const store = new Map<string, string>();
vi.mock('@capacitor/preferences', () => ({ Preferences: {
  get: async ({ key }: { key: string }) => ({ value: store.get(key) ?? null }),
  set: async ({ key, value }: { key: string; value: string }) => { store.set(key, value); },
} }));
beforeEach(() => { store.clear(); resetReaderMemory(); });

// cloud_49 T8 (A-220 (2)): every reader choice kept and restored; the defaults of the rulings
describe('reader settings', () => {
  it('defaults: the app language\'s text, «По віршах» ON (770), stress off (uk shows text_plain), the ground = the app theme', () => {
    expect(readerDefaults('ru')).toMatchObject({ text: 'ru', second: null, byVerse: true, stress: false, ground: null, numbers: true, civil: false });
    expect(groundOf(readerDefaults('uk'), false)).toBe('white');
    expect(groundOf(readerDefaults('uk'), true)).toBe('dark');
    expect(groundOf({ ground: 'sepia' }, true)).toBe('sepia');
  });
  it('csg is never a «Текст»: cs + «Букви: Звичайні» reads csg', () => {
    expect(readerFrom({ text: 'csg' }, 'uk').text).toBe('uk');
    expect(keyOf('cs', true)).toBe('csg');
    expect(keyOf('cs', false)).toBe('cs');
    expect(keyOf('uk', true)).toBe('uk');
  });
  it('every choice survives a restart (closing / an update); a broken value = its default; the second text never = the first', async () => {
    await saveReader({ text: 'cs', second: 'uk', size: 5, ground: 'sepia', civil: true, spacing: 'more', numbers: false, stress: true, byVerse: false, awake: true, readingOnly: false }, 'uk');
    resetReaderMemory();
    expect(await loadReader('uk')).toEqual({ text: 'cs', second: 'uk', size: 5, ground: 'sepia', civil: true, spacing: 'more', numbers: false, stress: true, byVerse: false, awake: true, readingOnly: false });
    store.set('reader.v1', '{"size": 99, "second": "uk", "text": "uk", "ground": "pink"');
    resetReaderMemory();
    expect(await loadReader('en')).toEqual(readerDefaults('en'));
    expect(readerFrom({ text: 'uk', second: 'uk' }, 'uk').second).toBeNull();
  });
});
