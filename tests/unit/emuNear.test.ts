import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** cloud_54 E-21: the verdict of `scripts/emu_near.sh`, run by bash on what the emulator really showed and on the app's own strings */
const SCRIPT = readFileSync(new URL('../../scripts/emu_near.sh', import.meta.url), 'utf8');
const fn = SCRIPT.match(/^near_ok\(\) \{[\s\S]*?\}$/m)?.[0] ?? 'false; near_ok() { return 9; }';
const ok = (want: string, words: string) => spawnSync('bash', ['-c', `${fn}\nnear_ok "$1" "$2"`, 'x', want, words]).status === 0;
const t = (lang: string) => JSON.parse(readFileSync(new URL(`../../src/i18n/${lang}.json`, import.meta.url), 'utf8')) as Record<string, string>;

describe('the verdict on «Поруч»', () => {
  it('what RUN 8 showed on the emulator', () => {
    expect(ok('km', 'within 2 km of you | within 2 km of you | about 2 km from you')).toBe(true);
    expect(ok('km', 'до 2 км від вас | до 2 км від вас | близько 2 км від вас')).toBe(true);
    expect(ok('invite', 'Show the nearest monasteries — needs location access')).toBe(true);
    expect(ok('invite', 'within 2 km of you')).toBe(false);
  });
  it.each(['en', 'uk'])('the words of a lost place are red (%s)', (lang) => {
    for (const k of ['monasteries.no_location', 'place.not_found', 'place.finding', 'home.near_invite']) expect(ok('km', t(lang)[k]), k).toBe(false);
    expect(ok('km', `within 2 km of you | до 2 км від вас | ${t(lang)['place.not_found']}`)).toBe(false);
    expect(ok('invite', t(lang)['home.near_invite'])).toBe(true);
    expect(ok('km', '')).toBe(false); expect(ok('invite', '')).toBe(false);
  });
});
