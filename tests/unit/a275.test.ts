import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { chaptersIn, chOf, inRanges, keysLabel, parseR, partsLabel, vkey, vOf, type Part4 } from '@/data/bible/refs';
import { nextRange } from '@/components/bible/versePick';
import type { BibleManifest } from '@/data/bible/types';

/** cloud_52 T4 (A-275): the site's one grammar of `?r=`; every reading of the site's calendar 2025-2027 (CD's file, 895). RED on v1.0.24: 155 null. */
const m = JSON.parse(readFileSync('fixtures/bible_manifest.json', 'utf8')) as BibleManifest;
const { readings } = JSON.parse(readFileSync('tests/fixtures/calendar_2025_2027.json', 'utf8')) as { readings: { book: string; chapter: number; r: string; ranges: Part4[]; ref_uk: string }[] };
describe('A-275 parseR', () => {
  it('all 895 readings = the site\'s ranges, inside their book, and are printed as the calendar prints them', () => {
    expect(readings).toHaveLength(895);
    expect(readings.filter((x) => chaptersIn(x.ranges).length > 1)).toHaveLength(155);
    for (const x of readings) expect(parseR(x.r, x.chapter), x.ref_uk).toEqual(x.ranges);
    const ours = readings.filter((x) => m.books.some((b) => b.code === x.book)); // the Old Testament's (Gen, Is, Prov ...) are no texts of the reader
    expect(ours.length).toBeGreaterThan(700);
    for (const x of ours) {
      const book = m.books.find((b) => b.code === x.book)!, rs = parseR(x.r, x.chapter);
      for (const [c1, v1, c2, v2] of rs!) { expect(v1, x.ref_uk).toBeLessThanOrEqual(book.verses[c1 - 1]); expect(v2, x.ref_uk).toBeLessThanOrEqual(book.verses[c2 - 1]); }
    }
    // three of them stand with «;» before the next chapter, the others with «,»: the address knows only «,»
    const label = (x: (typeof ours)[0]) => partsLabel(m.books.find((b) => b.code === x.book)!, 'uk', x.ranges).replace(/^(\d) /, '$1'); // the manifest writes «1 Тим.», the calendar «1Тим.»
    expect(ours.filter((x) => label(x) !== x.ref_uk.replace(/;/g, ',')).map((x) => `${x.ref_uk} / ${label(x)}`)).toEqual([]);
  });
  it('the forms, the chapters (never those between two parts), the bad ones', () => {
    expect(parseR('8-15,7:1-5,47-60', 6)).toEqual([[6, 8, 6, 15], [7, 1, 7, 5], [7, 47, 7, 60]]);
    expect(parseR('8-7:5,47-60', 6)).toEqual([[6, 8, 7, 5], [7, 47, 7, 60]]);
    expect(chaptersIn(parseR('32-33,37-38,19:27-30', 10)!)).toEqual([10, 19]);
    expect(chaptersIn(parseR('37-23:2', 21)!)).toEqual([21, 22, 23]);
    for (const bad of ['', null, 'x', '9-3', '5-4:2', '0', '3,,4', '3-', '1:2:3', '3-4-5']) expect(parseR(bad, 5), String(bad)).toBeNull();
  });
  it('a verse is its chapter AND number: 22:3 is no 21:3; a pick never spans two chapters', () => {
    const rs = parseR('37-22:8', 21);
    expect([[21, 37], [21, 36], [22, 8], [22, 9], [21, 3], [22, 3]].map(([c, v]) => inRanges(vkey(c, v), rs))).toEqual([true, false, true, false, false, true]);
    expect([chOf(vkey(22, 3)), vOf(vkey(22, 3))]).toEqual([22, 3]);
    expect(nextRange([vkey(21, 37), vkey(21, 38)], vkey(22, 1))).toEqual([vkey(22, 1), vkey(22, 1)]);
    expect(nextRange([vkey(22, 1), vkey(22, 1)], vkey(22, 3))).toEqual([vkey(22, 1), vkey(22, 3)]);
    expect(keysLabel(m.books[2], 'uk', [vkey(22, 1), vkey(22, 3)])).toBe('Лк. 22:1-3');
  });
});
