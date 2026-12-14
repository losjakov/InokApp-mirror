import { describe, expect, it } from 'vitest';
import { fragmentIn, normMap, piecesOf } from '@/components/quoteRange';
import { locateQuote, textQuote } from '@/data/repo/quotes';
import { savedMarks } from '@/components/bible/chapterQuote';
import { TOAST_ACTION_MS, TOAST_MS, toastMs } from '@/components/toast';
import type { Quote } from '@/data/repo/quotes';
import type { Verse } from '@/data/bible/types';

// A-248 (cloud_50): ONE resolver for the mark and the arrival light. RED on b0245a59 (no quoteRange / locateQuote / savedMarks / toastMs).
describe('A-248 quote range', () => {
  const para = '  Але   все залишив і став <b>священником</b>. Інше.';
  const nodes = ['  Але   все залишив і став ', 'священником', '. Інше.'];
  it('the normalized text = blockText, each char maps back to its node', () => {
    const { text, at } = normMap(nodes);
    expect(text).toBe('Але все залишив і став священником. Інше.');
    expect(at[0]).toEqual([0, 2]);
    expect(at[text.indexOf('священником')]).toEqual([1, 0]);
    expect(para.length).toBeGreaterThan(0);
  });
  it('exact + prefix + suffix -> the place; a quote across two text nodes (bold inside) = a piece per node', () => {
    const { text, at } = normMap(nodes);
    const sel = textQuote(text, 4, text.indexOf('.') + 1);
    const hit = locateQuote([text], { ...sel, para: 0 });
    expect(hit).toEqual({ i: 0, at: 4 });
    expect(piecesOf(at, hit!.at, hit!.at + sel.exact.length)).toEqual([[0, 8, 27], [1, 0, 11], [2, 0, 1]]);
  });
  it('prefix / suffix pick the right one of two equal words', () => {
    const t = 'мир вам. і знову мир вам.';
    const sel = textQuote(t, 17, 24);
    expect(locateQuote([t], { ...sel, para: 0 })?.at).toBe(17);
  });
  it('a changed text -> none (no underline)', () => {
    expect(locateQuote(['зовсім інший текст'], { exact: 'Але все залишив', prefix: '', suffix: '', para: 0 })).toBeNull();
  });
  it('a partial-verse quote: the words nearest the stored offset; stress marks off in the reader still find it; gone -> null', () => {
    const shown = 'Блаженні милостиві, бо вони помилувані будуть. Блаженні милостиві';
    expect(fragmentIn(shown, 'Блаженні милостиві', 40)).toEqual([47, 65]);
    expect(fragmentIn(shown, 'Блаже́нні милости́ві', 0)).toEqual([0, 18]);
    expect(fragmentIn(shown, 'немає', 0)).toBeNull();
  });
  it('overlapping quotes = both marks (the union underlined), ❝ at each start; whole verses across v1..v2', () => {
    const v = (n: number, s: string): Verse => ({ v: n, parts: [{ text: s, text_plain: s, spans: [], headings: [] }] } as unknown as Verse);
    const verses = [v(3, 'Блаженні убогі духом, бо їхнє є Царство Небесне.'), v(4, 'Блаженні засмучені, бо вони будуть утішені.')];
    const q = (id: number, a: Partial<Quote['anchor']>, text: string): Quote => ({ id, anchor: { kind: 'scripture', text: 'uk', book: 'mt', slug: 'mt', ch: 5, ...a }, text } as unknown as Quote);
    const m = savedMarks([q(1, { v1: 3, v2: 4 }, ''), q(2, { v1: 3, v2: 3, from: 9, to: 20 }, 'убогі духом')], 'mt', 5, 'uk', verses, (x) => x.parts[0].text);
    expect(m.get(3)).toEqual([{ id: 1, from: 0, to: 48, start: true }, { id: 2, from: 9, to: 20, start: true }]);
    expect(m.get(4)).toEqual([{ id: 1, from: 0, to: verses[1].parts[0].text.length, start: false }]);
  });
});

describe('A-248 (5) toast durations', () => {
  const off = { on: false, ms: 0 };
  it('without a button 2.5 s (or its own), with a button 5.5 s at least, the phone\'s longer «time to act» wins', () => {
    expect(toastMs(undefined, off)).toBe(TOAST_MS);
    expect(toastMs({ duration: 1500 }, off)).toBe(1500);
    expect(toastMs({ action: {} }, off)).toBe(TOAST_ACTION_MS);
    expect(TOAST_ACTION_MS).toBe(5500);
    expect(toastMs({ action: {}, duration: 6000 }, off)).toBe(6000);
    expect(toastMs({ action: {} }, { on: false, ms: 10_000 })).toBe(10_000);
  });
  it('a screen reader on: a toast with a button stays until closed; without one as usual', () => {
    expect(toastMs({ action: {} }, { on: true, ms: 5500 })).toBe(0);
    expect(toastMs({}, { on: true, ms: 5500 })).toBe(TOAST_MS);
  });
});
