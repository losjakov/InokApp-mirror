import { describe, expect, it } from 'vitest';
import { dragCloses, dragSpeed } from '@/components/sheetDrag';

/** cloud_54 T1 (A-313): when a pull of a sheet by its head closes it */
describe('the drag of a sheet', () => {
  it('past a quarter of the height closes, a shorter slow one returns, up never closes', () => {
    expect(dragCloses(151, 0, 600)).toBe(true);
    expect(dragCloses(150, 0, 600)).toBe(false);
    expect(dragCloses(40, 0.07, 600)).toBe(false);
    expect(dragCloses(-300, 3, 600)).toBe(false);
    expect(dragCloses(0, 3, 0)).toBe(false);
  });
  it('a quick one closes after 24 px, not before', () => {
    expect(dragCloses(24, 0.51, 600)).toBe(true);
    expect(dragCloses(23, 5, 600)).toBe(false);
    expect(dragCloses(60, 0.5, 600)).toBe(false);
  });
  it('the speed is the last 100 ms of the finger: a rest before letting go = 0', () => {
    expect(dragSpeed([{ y: 0, at: 0 }, { y: 100, at: 900 }, { y: 160, at: 1000 }], 1000)).toBeCloseTo(0.6);
    expect(dragSpeed([{ y: 0, at: 0 }, { y: 160, at: 100 }, { y: 160, at: 1000 }], 1000)).toBe(0);
    expect(dragSpeed([], 5)).toBe(0);
  });
});
