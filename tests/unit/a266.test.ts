import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { doorText, readerFrom, type ReaderSettings } from '@/state/readerSettings';

/** A-266 (cloud_51): every door opens with the person's own «Аа»; RED on v1.0.23 (no rule: `?lang=` and a quote's text replaced the first text) */
const S = (o: Partial<ReaderSettings>) => readerFrom(o, 'ru');
describe('A-266 doorText', () => {
  it('a link\'s ?lang= counts only while nothing is kept', () => {
    expect(doorText(S({ text: 'cs', second: 'ru' }), null, null)).toBeNull();           // kept (the caller passes no link)
    expect(doorText(S({}), null, 'ru')).toBeNull();                                     // ru = the default first text already
    expect(doorText(S({ text: 'uk' }), null, 'ru')).toEqual({ text: 'ru', second: null });
    expect(doorText(S({ text: 'uk' }), null, 'xx')).toBeNull();
  });
  it('a quote / a result in the FIRST text: as it is', () => { expect(doorText(S({ text: 'cs', second: 'ru' }), 'cs', null)).toBeNull(); });
  it('csg counts as cs', () => { expect(doorText(S({ text: 'cs', civil: true }), 'csg', null)).toBeNull(); });
  it('in the SECOND text: both stay in their order', () => { expect(doorText(S({ text: 'cs', second: 'ru' }), 'ru', null)).toBeNull(); });
  it('in a text not open: it stands second for this opening, the first stays on top', () => {
    expect(doorText(S({ text: 'cs', second: 'ru' }), 'en', null)).toEqual({ second: 'en' });
    expect(doorText(S({ text: 'cs' }), 'uk', null)).toEqual({ second: 'uk' });
  });
  it('the quote\'s text wins over a link (one door at a time)', () => { expect(doorText(S({ text: 'cs' }), 'uk', 'ru')).toEqual({ second: 'uk' }); });
});

describe('A-266 the continue card gives only the place', () => {
  it('the block «Продовжити читання» (T3, A-272: Bookmarks.tsx `ReadOn`) opens the chapter with the verse and no text of its own', () => {
    const src = readFileSync('src/components/bible/Bookmarks.tsx', 'utf8');
    expect(src).toMatch(/navigate\(chapterPath\(slug, own\.ch\), \{ state: \{ v: own\.v \} \}\)/);
  });
});
