import { Preferences } from '@capacitor/preferences';
import { useEffect, useState } from 'react';
import type { Lang } from '@/i18n';
import type { TextKey } from '@/data/bible/types';

/**
 * cloud_49 T8 (A-220 (2), his 06:25 word «все выбраные параметры читалки ... всегда сохранялись даже после закрыития приложения»): EVERY
 * choice of the reader's panel, kept in Preferences (`reader.v1`) and restored after closing / updating; an unknown or broken value = its
 * default. The panel = the site's (InokSite 757-767): Текст (5 offered; csg is NOT a text - it is «Букви: Звичайні» of cs), Другий текст
 * поруч, A− / A+, Фон (default = the app theme), Букви, Відстань між рядками, Номери віршів, Наголоси (uk: off = `text_plain`), По віршах
 * (ON by default, 770), Тільки читання / Уся глава (a reading range open). «Екран не гасне» stands in the panel too, but lives in the app's
 * settings since 1.0.26 (A-309, src/state/settings.ts): a write of it here would mark the reader as «kept» (A-266).
 */
export type OfferedText = 'uk' | 'ru' | 'en' | 'cs' | 'grc';
export const OFFERED: readonly OfferedText[] = ['uk', 'ru', 'en', 'cs', 'grc'];
export type Ground = 'white' | 'sepia' | 'dark';
export const GROUNDS: readonly Ground[] = ['white', 'sepia', 'dark'];
/** the size steps (CSS px at 100 % system scale; the system scale multiplies them - rem) */
export const READER_SIZES = [15, 17, 19, 21, 24, 27, 31] as const;
export interface ReaderSettings {
  text: OfferedText; second: OfferedText | null; size: number; ground: Ground | null; civil: boolean; spacing: 'normal' | 'more';
  numbers: boolean; stress: boolean; byVerse: boolean; readingOnly: boolean;
}
export const readerDefaults = (lang: Lang): ReaderSettings => ({
  text: lang, second: null, size: 2, ground: null, civil: false, spacing: 'normal', numbers: true, stress: false, byVerse: true, readingOnly: true,
});
export const READER_KEY = 'reader.v1';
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
    byVerse: bool(o.byVerse, d.byVerse), readingOnly: bool(o.readingOnly, d.readingOnly),
  };
}
/** the text key a choice reads: cs + «Букви: Звичайні» = csg (the civil script) */
export const keyOf = (t: OfferedText, civil: boolean): TextKey => (t === 'cs' && civil ? 'csg' : t);
/** the ground shown: the chosen one, else the app theme's (light -> white, dark -> dark) */
export const groundOf = (s: Pick<ReaderSettings, 'ground'>, dark: boolean): Ground => s.ground ?? (dark ? 'dark' : 'white');

let current: ReaderSettings | null = null;
/** A-266: has the person ever kept a choice (`reader.v1` present)? A link's `?lang=` counts only while not */
let kept = false;
export const readerKept = (): boolean => kept;
const users = new Set<(s: ReaderSettings) => void>();
let loading: Promise<ReaderSettings> | null = null;
export async function loadReader(lang: Lang): Promise<ReaderSettings> {
  if (current) return current;
  loading ??= Preferences.get({ key: READER_KEY }).then((r) => {
    let raw: unknown = null;
    try { raw = r.value ? JSON.parse(r.value) : null; } catch { raw = null; }
    kept = !!raw;
    current = readerFrom(raw, lang);
    return current;
  }, () => (current = readerDefaults(lang)));
  return loading;
}
export async function saveReader(patch: Partial<ReaderSettings>, lang: Lang): Promise<ReaderSettings> {
  const next = readerFrom({ ...(await loadReader(lang)), ...patch }, lang);
  current = next; kept = true;
  users.forEach((f) => f(next));
  await Preferences.set({ key: READER_KEY, value: JSON.stringify(next) });
  return next;
}
/** tests: forget the run's copy (a new app start) */
export const resetReaderMemory = (): void => { current = null; loading = null; kept = false; };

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

/**
 * A-266 (cloud_51): what one opening of a chapter shows over the kept settings - a pure rule for every door (unit-tested):
 *  - `link` (`?lang=` of a calendar / publication / outside link) only while nothing is kept: that text first;
 *  - `want` (the text a quote / a search result was taken from): open as the first or the second -> nothing changes; not open -> it stands
 *    SECOND for this opening (instead of the person's second, if any); the person's first stays on top.
 * null = the kept settings as they are.
 */
export function doorText(s: ReaderSettings, want: TextKey | null, link: string | null): Partial<ReaderSettings> | null {
  if (want) {
    const t = (want === 'csg' ? 'cs' : want) as OfferedText;
    if (!OFFERED.includes(t) || t === s.text || t === s.second) return null;
    return { second: t };
  }
  if (link && OFFERED.includes(link as OfferedText)) return link === s.text ? null : { text: link as OfferedText, second: s.second === link ? null : s.second };
  return null;
}
