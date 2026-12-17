import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import uk from '@/i18n/uk.json';
import ru from '@/i18n/ru.json';
import en from '@/i18n/en.json';

/**
 * cloud_51 (CLOUD_RULES 11): every NEW string of 1.0.24 is copied byte for byte from reports/cloud_51/strings_1024.md (the approved table).
 * The mirror snapshot carries no reports/ -> skipped there; the pinned list below guards the words then.
 */
const FILE = 'reports/cloud_51/strings_1024.md';
const D = { uk, ru, en } as Record<string, Record<string, string>>;
const PIN: Record<string, string> = { 'find.chapter': 'Шукати в главі', 'bookmarks.title': 'Мої закладки', 'common.expand': 'Розгорнути', 'bsearch.short': 'Напишіть слово з трьох або більше літер' };

/** The rows of the approved table: key -> [uk, ru, en]; the ALT table (first cell = a frame name, no dot) is not i18n. */
export function approved(md: string): Record<string, [string, string, string]> {
  const out: Record<string, [string, string, string]> = {};
  for (const r of md.split('\n')) {
    if (!/^\| [a-z]/.test(r) || r.startsWith('| key') || r.startsWith('| frame')) continue;
    const c = r.split('|').slice(1, -1).map((x) => x.trim());
    const key = c[0].split(' ')[0];
    if (!/^[a-z_]+\.[a-z_0-9]+$/.test(key)) continue;
    const many = /^(\S+_)1 … _5/.exec(c[0]);
    if (many) {
      const parts = c.slice(1, 4).map((x) => x.split(', '));
      for (let i = 0; i < 5; i++) out[`${many[1]}${i + 1}`] = [parts[0][i], parts[1][i], parts[2][i]];
      continue;
    }
    out[key] = [c[1], c[2], c[3]];
  }
  return out;
}

describe('strings 1024 (CLOUD_RULES 11)', () => {
  it('the pinned uk words', () => { for (const [k, v] of Object.entries(PIN)) expect(D.uk[k]).toBe(v); });
  it.skipIf(!existsSync(FILE))('equal the approved table, three languages', () => {
    const rows = approved(readFileSync(FILE, 'utf8'));
    for (const [k, v] of Object.entries(rows)) (['uk', 'ru', 'en'] as const).forEach((l, i) => expect(D[l][k], `${k} ${l}`).toBe(v[i]));
    expect(Object.keys(rows).length).toBeGreaterThanOrEqual(75);
  });
});
