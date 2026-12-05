import { describe, expect, it } from 'vitest';
import { countLine } from '@/components/ReasonSheet';
import { makeT } from '@/i18n';

// A-201 (3) / REVIEW cloud_47 D2: the counter under «Що не так?» and «Новий коментар» - the number with its plural word, never «13 з 10»
describe('the counter line (one helper for both sheets)', () => {
  it('uk: ready / less / more with the plural word', () => {
    const t = makeT('uk');
    expect(countLine(t, 'uk', 13, 10, 1000)).toBe('13 символів (щонайменше 10) — можна надсилати');
    expect(countLine(t, 'uk', 3, 10, 1000)).toBe('3 символи — ще 7');
    expect(countLine(t, 'uk', 1, 10, 1000)).toBe('1 символ — ще 9');
    expect(countLine(t, 'uk', 1001, 10, 1000)).toBe('1001 символ — найбільше 1000');
    expect(countLine(t, 'uk', 22, 10, 1000)).toBe('22 символи (щонайменше 10) — можна надсилати');
  });
  it('ru / en', () => {
    expect(countLine(makeT('ru'), 'ru', 13, 10, 1000)).toBe('13 символов (не меньше 10) — можно отправлять');
    expect(countLine(makeT('ru'), 'ru', 3, 10, 1000)).toBe('3 символа — ещё 7');
    expect(countLine(makeT('ru'), 'ru', 1005, 10, 1000)).toBe('1005 символов — не больше 1000');
    expect(countLine(makeT('en'), 'en', 13, 10, 1000)).toBe('13 characters (at least 10) — ready to send');
    expect(countLine(makeT('en'), 'en', 1, 10, 1000)).toBe('1 character — 9 more');
    expect(countLine(makeT('en'), 'en', 1001, 10, 1000)).toBe('1001 characters — 1000 at most');
  });
});
