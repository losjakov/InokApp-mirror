import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import uk from '@/i18n/uk.json';
import ru from '@/i18n/ru.json';
import en from '@/i18n/en.json';
import { approved, GONE } from './approvedStrings';

/**
 * cloud_52 (CLOUD_RULES 11): every NEW string of 1.0.25 is copied byte for byte from reports/cloud_52/strings_1025.md (its last table corrects
 * the ones above it). The mirror snapshot carries no reports/ -> skipped there; the pinned words guard then.
 */
const FILE = 'reports/cloud_52/strings_1025.md';
const D = { uk, ru, en } as Record<string, Record<string, string>>;
/** in the table, not in the app: the slim line of A-285 gave way to the two doors of A-287; the map's plate on «Головна» taken out by the owner (A-295) */
const NOT_USED = ['find.more', 'map.plate_sub'];
const PIN: Record<string, string> = { 'bookmarks.edit': 'Змінити закладку', 'more.group_mine': 'Особисте', 'map.full': 'Карта монастирів', 'par.title': 'Паралельні місця до {ref}' };

describe('strings 1025 (CLOUD_RULES 11)', () => {
  it('the pinned uk words; the words taken out are out', () => {
    for (const [k, v] of Object.entries(PIN)) expect(D.uk[k]).toBe(v);
    for (const k of [...GONE, ...NOT_USED]) expect(D.uk[k], k).toBeUndefined();
  });
  it.skipIf(!existsSync(FILE))('equal the approved table, three languages', () => {
    const rows = approved(readFileSync(FILE, 'utf8'));
    for (const k of NOT_USED) delete rows[k];
    for (const [k, v] of Object.entries(rows)) (['uk', 'ru', 'en'] as const).forEach((l, i) => expect(D[l][k], `${k} ${l}`).toBe(v[i]));
    expect(Object.keys(rows).length).toBeGreaterThanOrEqual(60);
  });
});
