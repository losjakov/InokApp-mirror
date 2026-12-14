import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A-249 (1) (cloud_50) + cloud_49 Q5: THE palette audit as a guard. (1) every `var(--ion-*)` WITHOUT a fallback in src/ names a variable
 * the LIGHT palette defines (src/theme/variables.css :root or Ionic's core.css :root) - an undefined one = invalid = the PHONE's CanvasText;
 * (2) every legacy `--ion-color-step-N` (Ionic 8's dark palette defines only background / text steps) carries a background / text step
 * fallback inside it, so the dark theme never falls to a light colour.
 */
const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.(css|tsx?)$/.test(f) ? [p] : []; });
const SRC = files('src');
const rootVars = (css: string) => new Set(Array.from(css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/:root\s*\{([^}]*)\}/g)).flatMap((m) => Array.from(m[1].matchAll(/(--ion-[\w-]+)\s*:/g)).map((x) => x[1])));
const defined = new Set([...rootVars(readFileSync('src/theme/variables.css', 'utf8')), ...rootVars(readFileSync('node_modules/@ionic/react/css/core.css', 'utf8'))]);

describe('palette audit (A-249 (1))', () => {
  it('the light palette defines the text and background colours', () => {
    for (const v of ['--ion-text-color', '--ion-text-color-rgb', '--ion-background-color', '--ion-background-color-rgb']) expect(defined.has(v), v).toBe(true);
  });
  it('every var(--ion-*) without a fallback is defined by the light palette', () => {
    const bad: string[] = [];
    for (const f of SRC) for (const m of readFileSync(f, 'utf8').matchAll(/var\((--ion-[\w-]+)\)/g)) if (!defined.has(m[1])) bad.push(`${f}: ${m[1]}`);
    expect(bad).toEqual([]);
  });
  it('every --ion-color-step-N has a background / text step inside its fallback (cloud_49 Q5)', () => {
    const bad: string[] = [];
    for (const f of SRC) for (const m of readFileSync(f, 'utf8').matchAll(/var\(--ion-color-step-\d+\s*(,[^;]*)?/g)) if (!/--ion-(background|text)-color-step-\d+/.test(m[1] ?? '')) bad.push(`${f}: ${m[0].slice(0, 80)}`);
    expect(bad).toEqual([]);
  });
});
