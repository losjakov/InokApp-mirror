import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** cloud_54 (1.0.26): every word of this version stands in the app byte for byte as CD's table says (the owner's own words among them) */
const TABLE = 'reports/cloud_54/strings_1026.md';
describe.skipIf(!existsSync(TABLE))('strings_1026.md = src/i18n', () => {
  const rows = [...readFileSync(existsSync(TABLE) ? TABLE : 'package.json', 'utf8').split('## 3.')[0].matchAll(/^\| `([\w.]+)` \| (.*?) \| (.*?) \| (.*?) \|$/gm)].map((m) => m.slice(1));
  it('the table is read whole', () => expect(rows.length).toBe(9));
  for (const [i, lang] of (['uk', 'ru', 'en'] as const).entries()) it(lang, () => {
    const d = JSON.parse(readFileSync(`src/i18n/${lang}.json`, 'utf8')) as Record<string, string>;
    expect(Object.fromEntries(rows.map((r) => [r[0], d[r[0]]]))).toEqual(Object.fromEntries(rows.map((r) => [r[0], r[i + 1]])));
  });
});
