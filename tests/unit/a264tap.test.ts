import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { nextRange } from '@/components/bible/versePick';

/** cloud_51 T9 (A-264 (2e)): the picked verses are ONE unbroken range - what is lit = what is copied, quoted, shared */
describe('A-264 (2) nextRange', () => {
  it('a first tap picks the verse; outside widens; the edge takes off; inside ends there; the only one closes', () => {
    expect(nextRange(null, 3)).toEqual([3, 3]);
    expect(nextRange([3, 3], 5)).toEqual([3, 5]);
    expect(nextRange([3, 5], 1)).toEqual([1, 5]);
    expect(nextRange([3, 5], 3)).toEqual([4, 5]);
    expect(nextRange([3, 5], 5)).toEqual([3, 4]);
    expect(nextRange([3, 6], 4)).toEqual([3, 4]);
    expect(nextRange([4, 4], 4)).toBeNull();
  });
  it('never a gap: any tap sequence leaves an unbroken range', () => {
    let r: [number, number] | null = null;
    let seed = 7;
    for (let i = 0; i < 500; i++) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      r = nextRange(r, 1 + (seed % 20));
      if (r) expect(r[0]).toBeLessThanOrEqual(r[1]);
    }
  });
  it('(j) ONE toast host: a module chain that dismisses ANY shown toast, not a per-hook one', () => {
    const src = readFileSync('src/components/toast.ts', 'utf8');
    expect(src).toMatch(/^let chain: Promise<unknown>/m);
    expect(src).toContain("querySelectorAll<HTMLElement & { dismiss?: () => Promise<boolean> }>('ion-toast.app-toast:not(.app-banner)')");
  });
});
