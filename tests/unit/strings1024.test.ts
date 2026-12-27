import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import uk from '@/i18n/uk.json';
import ru from '@/i18n/ru.json';
import en from '@/i18n/en.json';
import { approved, GONE } from './approvedStrings';

/**
 * cloud_51 (CLOUD_RULES 11): every NEW string of 1.0.24 is copied byte for byte from reports/cloud_51/strings_1024.md (the approved table).
 * The mirror snapshot carries no reports/ -> skipped there; the pinned list below guards the words then.
 */
const FILE = 'reports/cloud_51/strings_1024.md';
const D = { uk, ru, en } as Record<string, Record<string, string>>;
const PIN: Record<string, string> = { 'find.chapter': 'Шукати в главі', 'bookmarks.title': 'Мої закладки', 'common.expand': 'Розгорнути', 'bsearch.short': 'Напишіть слово з трьох або більше літер' };

describe('strings 1024 (CLOUD_RULES 11)', () => {
  it('the pinned uk words', () => { for (const [k, v] of Object.entries(PIN)) expect(D.uk[k]).toBe(v); });
  it.skipIf(!existsSync(FILE))('equal the approved table, three languages', () => {
    const rows = approved(readFileSync(FILE, 'utf8'));
    for (const [k, v] of Object.entries(rows)) if (!GONE.includes(k)) (['uk', 'ru', 'en'] as const).forEach((l, i) => expect(D[l][k], `${k} ${l}`).toBe(v[i]));
    expect(Object.keys(rows).length).toBeGreaterThanOrEqual(75);
  });
});
