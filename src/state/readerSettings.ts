import { Preferences } from '@capacitor/preferences';
import { useEffect, useState } from 'react';
import type { Lang } from '@/i18n';
import type { TextKey } from '@/data/bible/types';

/**
 * cloud_49 T8 (A-220 (2), his 06:25 word «все выбраные параметры читалки ... всегда сохранялись даже после закрыития приложения»): EVERY
 * choice of the reader's panel, kept in Preferences (`reader.v1`) and restored after closing / updating; an unknown or broken value = its
 * default. The panel = the site's (InokSite 757-767): Текст (5 offered; csg is NOT a text - it is «Букви: Звичайні» of cs), Другий текст
 * поруч, A− / A+, Фон (default = the app theme), Букви, Відстань між рядками, Номери віршів, Наголоси (uk: off = `text_plain`), По віршах
 * (ON by default, 770), Екран не гасне, Тільки читання / Уся глава (a reading range open).
 */
export type OfferedText = 'uk' | 'ru' | 'en' | 'cs' | 'grc';
export const OFFERED: readonly OfferedText[] = ['uk', 'ru', 'en', 'cs', 'grc'];
export type Ground = 'white' | 'sepia' | 'dark';
export const GROUNDS: readonly Ground[] = ['white', 'sepia', 'dark'];
/** the size steps (CSS px at 100 % system scale; the system scale multiplies them - rem) */
export const READER_SIZES = [15, 17, 19, 21, 24, 27, 31] as const;
export interface ReaderSettings {
  text: OfferedText; second: OfferedText | null; size: number; ground: Ground | null; civil: boolean; spacing: 'normal' | 'more';
  numbers: boolean; stress: boolean; byVerse: boolean; awake: boolean; readingOnly: boolean;
}
export const readerDefaults = (lang: Lang): ReaderSettings => ({
  text: lang, second: null, size: 2, ground: null, civil: false, spacing: 'normal', numbers: true, stress: false, byVerse: true, awake: true /* A-242: ON until the person turns it off */, readingOnly: true,
});
const KEY = 'reader.v1';
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
/** a kept value made safe: each field its own check, the rest its default */
export function readerFrom(raw: unknown, lang: Lang): ReaderSettings {
  const d = readerDefaults(lang);
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const text = OFFERED.includes(o.text as OfferedText) ? (o.text as OfferedText) : d.text;
  const second = OFFERED.includes(o.second as OfferedText) && o.second !== text ? (o.second as OfferedText) : null;
  return {
    text, second,
    size: Number.isInteger(o.size) && (o.size as number) >= 0 && (o.size as number) < READER_SIZES.length ? (o.size as number) : d.size,
    ground: GROUNDS.includes(o.ground as Ground) ? (o.ground as Ground) : null,
    civil: bool(o.civil, d.civil), spacing: o.spacing === 'more' ? 'more' : 'normal', numbers: bool(o.numbers, d.numbers), stress: bool(o.stress, d.stress),
    byVerse: bool(o.byVerse, d.byVerse), awake: bool(o.awake, d.awake), readingOnly: bool(o.readingOnly, d.readingOnly),
  };
}
/** the text key a choice reads: cs + «Букви: Звичайні» = csg (the civil script) */
export const keyOf = (t: OfferedText, civil: boolean): TextKey => (t === 'cs' && civil ? 'csg' : t);
/** the ground shown: the chosen one, else the app theme's (light -> white, dark -> dark) */
export const groundOf = (s: Pick<ReaderSettings, 'ground'>, dark: boolean): Ground => s.ground ?? (dark ? 'dark' : 'white');

let current: ReaderSettings | null = null;
const users = new Set<(s: ReaderSettings) => void>();
let loading: Promise<ReaderSettings> | null = null;
export async function loadReader(lang: Lang): Promise<ReaderSettings> {
  if (current) return current;
  loading ??= Preferences.get({ key: KEY }).then((r) => {
    let raw: unknown = null;
    try { raw = r.value ? JSON.parse(r.value) : null; } catch { raw = null; }
    current = readerFrom(raw, lang);
    return current;
  }, () => (current = readerDefaults(lang)));
  return loading;
}
export async function saveReader(patch: Partial<ReaderSettings>, lang: Lang): Promise<ReaderSettings> {
  const next = readerFrom({ ...(await loadReader(lang)), ...patch }, lang);
  current = next;
  users.forEach((f) => f(next));
  await Preferences.set({ key: KEY, value: JSON.stringify(next) });
  return next;
}
/** tests: forget the run's copy (a new app start) */
export const resetReaderMemory = (): void => { current = null; loading = null; };

/** the reader's settings (null until read) + the one way to change them */
export function useReaderSettings(lang: Lang): [ReaderSettings | null, (p: Partial<ReaderSettings>) => void] {
  const [s, setS] = useState<ReaderSettings | null>(current);
  useEffect(() => {
    let on = true;
    users.add(setS);
    void loadReader(lang).then((v) => { if (on) setS(v); });
    return () => { on = false; users.delete(setS); };
  }, [lang]);
  return [s, (p) => void saveReader(p, lang)];
}
