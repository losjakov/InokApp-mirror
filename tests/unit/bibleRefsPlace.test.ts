import { describe, expect, it } from 'vitest';
import { placeState, sourceText, sourceUrl } from '@/data/bible/refs';
import en from '@/i18n/en.json';
import ru from '@/i18n/ru.json';
import uk from '@/i18n/uk.json';

describe('placeState (S4, A-292 (3)): the kept place only where the address really shows it', () => {
  const at = (ch: number, v = 24, slug = 'mt') => ({ slug, ch, v });
  it('the same chapter; another chapter or book = nothing', () => {
    expect(placeState('/bible/mt/10', at(10))).toEqual({ v: 24, c: 10 });
    expect(placeState('/bible/mt/11', at(10))).toEqual({});
    expect(placeState('/bible/mk/10', at(10))).toEqual({});
  });
  it('a reading over two chapters: both; the chapters between two parts: not', () => {
    expect(placeState('/bible/lk/21?r=37-22:8', at(22, 3, 'lk'))).toEqual({ v: 3, c: 22 });
    expect(placeState('/bible/mt/10?r=32-33,37-38,19:27-30', at(19))).toEqual({ v: 24, c: 19 });
    expect(placeState('/bible/mt/10?r=32-33,37-38,19:27-30', at(12))).toEqual({});
  });
  it('not a chapter = nothing', () => { for (const a of ['/home', '/bible/mt', '/articles?id=10', '/bible']) expect(placeState(a, at(10)), a).toEqual({}); });
});
describe('sourceText (S5): the interface\'s own word before the source', () => {
  const line = 'Джерело: blagovist.info';
  it('uk, ru, en', () => {
    expect(sourceText(line, uk['calendar.source'])).toBe('Джерело: blagovist.info');
    expect(sourceText(line, ru['calendar.source'])).toBe('Источник: blagovist.info');
    expect(sourceText(line, en['calendar.source'])).toBe('Source: blagovist.info');
    expect(sourceUrl(line)).toBe('https://blagovist.info/');
  });
  it('a line without a word before the source stays as it is', () => { for (const l of ['blagovist.info', 'https://blagovist.info', 'Джерело:']) expect(sourceText(l, 'Source: ')).toBe(l); });
});
