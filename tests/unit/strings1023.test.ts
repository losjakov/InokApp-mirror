import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import uk from '@/i18n/uk.json';
import ru from '@/i18n/ru.json';
import en from '@/i18n/en.json';

/**
 * cloud_50 (A-244 addition): every NEW string of 1.0.23 is copied byte for byte from reports/cloud_50/strings_1023.md (the approved table).
 * The mirror snapshot carries no reports/ (gotcha _8) -> skipped there; the strings themselves are then guarded by the pinned list below.
 */
const FILE = 'reports/cloud_50/strings_1023.md';
const D = { uk, ru, en } as Record<string, Record<string, string>>;
const PIN: Record<string, string> = { 'crash.note': 'Щось не вдалося, але можна працювати далі.', 'sel.translate': 'Перекласти', 'bsearch.field': 'Пошук у Святому Письмі', 'read.voice_default': 'Як у телефоні' };

describe('strings 1023 (A-244)', () => {
  it('the pinned uk words', () => { for (const [k, v] of Object.entries(PIN)) expect(D.uk[k]).toBe(v); });
  it.skipIf(!existsSync(FILE))('equal the approved table, three languages', () => {
    const rows = readFileSync(FILE, 'utf8').split('\n').filter((l) => /^\| [a-z(]/.test(l) && !l.startsWith('| key'));
    let n = 0;
    for (const r of rows) {
      const c = r.split('|').slice(1, -1).map((x) => x.trim());
      const key = c[0].replace(/^\(reuse\)\s*/, '');
      const cells = { uk: c[1], ru: c[2], en: c[3] } as Record<string, string>;
      // «read.voice_for_uk / _ru / _en»: one row, the three forms joined by « / »
      const multi = /^(\S+?)(_[a-z]{2}) \/ (_[a-z]{2}) \/ (_[a-z]{2})$/.exec(key);
      if (multi) {
        const [, base, a, b, cc] = multi;
        // the first form is whole, the next ones replace its last word
        [a, b, cc].forEach((suf, i) => { for (const l of ['uk', 'ru', 'en']) {
          const parts = cells[l].split(' / '); const head = parts[0].slice(0, parts[0].lastIndexOf(' ') + 1);
          expect(D[l][base + suf], `${base + suf} ${l}`).toBe(i === 0 ? parts[0] : head + parts[i]);
        } });
        n++; continue;
      }
      const pl = /^(\S+?)_one \/ _few \/ _many \(en _one \/ _other\)$/.exec(key);
      if (pl) {
        const base = pl[1];
        for (const l of ['uk', 'ru']) { const [o, f, m] = cells[l].split(' / '); expect(D[l][`${base}_one`]).toBe(o); expect(D[l][`${base}_few`]).toBe(f); expect(D[l][base]).toBe(m); }
        const [o, m] = cells.en.split(' / '); expect(D.en[`${base}_one`]).toBe(o); expect(D.en[base]).toBe(m);
        n++; continue;
      }
      if (!/^[a-z_]+\.[a-z_0-9]+$/.test(key)) continue;
      for (const l of ['uk', 'ru', 'en']) expect(D[l][key], `${key} ${l}`).toBe(cells[l]);
      n++;
    }
    expect(n).toBeGreaterThanOrEqual(39);
  });
});
