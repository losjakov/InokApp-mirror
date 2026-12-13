import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { bookLabel, bookLong, neighbour, refLabel } from '@/data/bible/refs';
import type { BibleManifest } from '@/data/bible/types';

/** A-243 (InokSite 804 / 806): the chapter screen names a book by `names[lang].label` (en = SBL, sent by the site - InokSite T-1763), `long`
 *  is only the accessible name; no word broken; the calendar's reading lines keep the server's `ref` (CalDay.tsx, not rebuilt) */
const SBL: Record<string, string> = { Mt: 'Matt', Jac: 'Jas', '1Cor': '1 Cor', '1Thes': '1 Thess', Phlm: 'Phlm', Apok: 'Rev' };
const m = JSON.parse(readFileSync('fixtures/bible_manifest.json', 'utf8')) as BibleManifest;
for (const b of m.books) if (SBL[b.code]) b.names.en = { ...b.names.en, label: SBL[b.code] };
const by = (c: string) => m.books.find((b) => b.code === c)!;

describe('A-243 book labels on the chapter screen', () => {
  it('shows the manifest label (SBL in en), the long name stays the accessible one', () => {
    expect(bookLabel(by('Mt'), 'en')).toBe('Matt');
    expect(bookLong(by('Mt'), 'en')).toBe('Matthew');
    expect(refLabel(by('Jac'), 'en', 1, [[2, 4]])).toBe('Jas 1:2-4');
    expect(refLabel(by('1Cor'), 'en', 13)).toBe('1 Cor 13');
    expect(refLabel(by('1Thes'), 'en', 4)).toBe('1 Thess 4');
    expect(refLabel(by('Phlm'), 'en', 1)).toBe('Phlm 1');
    expect(refLabel(by('Apok'), 'en', 22)).toBe('Rev 22');
    expect(refLabel(by('Mt'), 'uk', 5)).toBe(`${by('Mt').names.uk.label} 5`);
  });
  it('the chapter screen never shows `long` or a typed name; no word-breaking css on it; the calendar keeps r.ref', () => {
    const src = readFileSync('src/pages/BibleChapter.tsx', 'utf8');
    expect(src).not.toMatch(/names\[lang\]\.(long|label)/); // only through bookLabel / bookLong
    expect(src).toMatch(/title=\{book \? bookLabel\(book, lang\)/);
    const css = readFileSync('src/theme/bible.css', 'utf8');
    expect(css).not.toMatch(/break-all/);
    expect(css.split('\n').filter((l) => /\.rd-/.test(l) && /overflow-wrap:\s*anywhere/.test(l))).toEqual([]);
    expect(readFileSync('src/components/CalDay.tsx', 'utf8')).toMatch(/r\.ref/);
    expect(typeof neighbour).toBe('function');
  });
});
