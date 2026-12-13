import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * cloud_49 part 2 (CD_ANSWERS_S1 Q5, REVIEW cloud_49 D1's cause): Ionic 8+ dark palettes define ONLY `--ion-background-color-step-*` /
 * `--ion-text-color-step-*` - a bare `var(--ion-color-step-N, <light fallback>)` falls to the LIGHT fallback in dark mode. THE rule: every
 * `--ion-color-step-N` names the dark palette's own step first (`var(--ion-color-step-N, var(--ion-background-color-step-N, …))`).
 */
describe('dark palette steps (Q5 guard)', () => {
  it('every --ion-color-step-N in our CSS falls to the dark palette\'s step N first, never straight to a light value', () => {
    const bad: string[] = [];
    let seen = 0;
    for (const f of readdirSync('src/theme').filter((x) => x.endsWith('.css'))) {
      const s = readFileSync(`src/theme/${f}`, 'utf8');
      for (const m of s.matchAll(/var\(--ion-color-step-(\d+),\s*([^,)]+)/g)) {
        seen++;
        const want = `var(--ion-background-color-step-${m[1]}`;
        if (m[2].trim() !== want && !m[2].trim().startsWith('var(--ion-text-color-step-')) bad.push(`${f}: step ${m[1]} -> ${m[2].trim()}`);
      }
    }
    expect(seen, 'the audit found the uses').toBeGreaterThanOrEqual(24);
    expect(bad).toEqual([]);
  });
});
