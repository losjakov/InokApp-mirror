import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** A-258 (cloud_51): nothing inside the reader's page reads an app colour - every rule whose selector holds `.rd-page` uses --rd-* only. */
const css = readdirSync('src/theme').filter((f) => f.endsWith('.css')).map((f) => readFileSync(`src/theme/${f}`, 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
describe('A-258 the reader\'s own ground', () => {
  it('no --ion-text-color / --ion-color-* in a .rd-page rule', () => {
    const bad = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel, body]) => /\.rd-page/.test(sel) && /--ion-(text-color|color-)/.test(body)).map(([, sel]) => sel.trim());
    expect(bad).toEqual([]);
  });
  it('ion-content gets the ground\'s ink through its documented --color', () => {
    expect(css).toMatch(/\.rd-page \{[^}]*--color: var\(--rd-ink\)/);
  });
});
