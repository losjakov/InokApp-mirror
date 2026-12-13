import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { openWasmDb } from '@/data/db/wasmDb';
import { ensureSchema, USER_DB } from '@/data/db/schema';
import {
  addComment, addQuote, applyMerge, countQuotes, deleteComment, deleteQuote, editComment, findQuote, listQuotes, parseCopyFile, planMerge,
  reminder, textQuote, toCopyFile, viewQuotes, MONTH_MS, type NewQuote,
} from '@/data/repo/quotes';
import { resetData } from '@/data/repo/resetData';
import type { Db } from '@/data/db/types';

/** cloud_49 T18 (A-232 (1), A-233 (5)): the own quotes in «inok_user», the anchor that survives an edit, the copy file and its merge */
const MT = (v1: number, v2: number, text: string): NewQuote => ({
  anchor: { kind: 'scripture', text: 'uk', book: 'Mt', slug: 'mt', ch: 5, v1, v2 }, text, title: 'Переклад Огієнка', lang: 'uk', textKey: 'uk',
  place: `Мф. 5:${v1}${v1 === v2 ? '' : `-${v2}`}`, url: `https://inok.info/bible/mt/5/?r=${v1}-${v2}`, sort: `01005${String(v1).padStart(3, '0')}`,
});
const PARA = 'Владика Лонгин узяв під свою опіку понад 500 дітей, збудував для них будинки, заснував три монастирі.';
const PUB = (): NewQuote => {
  const at = PARA.indexOf('збудував'); const sel = textQuote(PARA, at, at + 'збудував для них будинки'.length);
  return { anchor: { kind: 'publication', id: 2869, lang: 'uk', para: 3, ...sel }, text: sel.exact, title: 'Обитель дитячої радості', lang: 'uk', place: 'Обитель дитячої радості', url: 'https://inok.info/x/', sort: '' };
};
async function fresh(user = true): Promise<Db> { const db = await openWasmDb({ user }); await ensureSchema(db); return db; }

describe('T18 quotes - the store', () => {
  it('lives in «inok_user» (the backed-up file), survives A-132 reset, one quote per place + words, unlimited dated comments', async () => {
    const db = await fresh();
    const t = new Set((await db.query<{ name: string }>(`SELECT name FROM ${USER_DB}.sqlite_master WHERE type = 'table'`)).map((r) => r.name));
    expect(t.has('quote') && t.has('quote_comment')).toBe(true);
    const a = await addQuote(db, MT(3, 4, 'Блаженні убогі духом…'), 1000);
    expect(a.existed).toBe(false);
    expect(await addQuote(db, MT(3, 4, 'Блаженні убогі духом…'), 2000)).toEqual({ id: a.id, existed: true });
    for (let i = 0; i < 12; i++) await addComment(db, a.id, `коментар ${i}`, 3000 + i);
    let q = (await listQuotes(db))[0];
    expect(q.comments.map((c) => c.text)).toEqual(Array.from({ length: 12 }, (_, i) => `коментар ${i}`));
    await editComment(db, q.comments[0].id, 'виправлено', 9000);
    await deleteComment(db, q.comments[1].id);
    q = (await listQuotes(db))[0];
    expect(q.comments[0]).toMatchObject({ text: 'виправлено', edited: 9000 });
    expect(q.comments.length).toBe(11);
    await resetData(db);
    expect(await countQuotes(db)).toBe(1);
    await deleteQuote(db, a.id);
    expect(await countQuotes(db)).toBe(0);
    expect(Number((await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM quote_comment'))[0].n)).toBe(0);
  });
  it('an ATTACH refused: the quotes live in «inok» as every own table (nothing lost)', async () => {
    const db = await fresh(false);
    await addQuote(db, MT(5, 5, 'Блаженні лагідні'));
    expect(await countQuotes(db)).toBe(1);
  });
  it('the publication anchor = TextQuoteSelector: found after the text was edited, nearest place when the words are gone', () => {
    const a = PUB().anchor as Extract<NewQuote['anchor'], { kind: 'publication' }>;
    expect(a.prefix.length).toBeLessThanOrEqual(32);
    expect(a.prefix.length).toBeGreaterThan(0);
    const edited = ['Новий вступ.', 'Ще абзац.', PARA.replace('500', 'п’ятисот'), 'Інше.', PARA];
    expect(findQuote(edited, a)).toBe(4); // the same words with the same prefix / suffix win over the edited copy
    expect(findQuote(['зовсім інший текст'], a)).toBeNull();
  });
});

describe('T18 the copy file and its merge', () => {
  it('a round trip into an empty phone, again = no doubles, comments merged by text + date, nothing replaced', async () => {
    const src = await fresh();
    const a = await addQuote(src, MT(3, 4, 'Блаженні убогі духом…'), 1000);
    await addComment(src, a.id, 'перший', 1100);
    await addQuote(src, PUB(), 2000);
    const file = JSON.stringify(toCopyFile(await listQuotes(src), '1.0.22', new Date('2026-12-13T10:00:00Z')));
    const parsed = parseCopyFile(file);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.file).toMatchObject({ format: 'inok-quotes', version: 1, app_version: '1.0.22' });
    const dst = await fresh();
    await addQuote(dst, MT(3, 4, 'Блаженні убогі духом…'), 500); // already on the phone, no comment yet
    const plan = await planMerge(dst, parsed.file);
    expect({ n: plan.n, a: plan.fresh.length, b: plan.known.length }).toEqual({ n: 2, a: 1, b: 1 });
    expect(await applyMerge(dst, plan)).toBe(1);
    let qs = await listQuotes(dst);
    expect(qs.length).toBe(2);
    expect(qs.find((q) => q.kind === 'scripture')!.created).toBe(500); // the phone's quote kept as it was
    expect(qs.find((q) => q.kind === 'scripture')!.comments.map((c) => c.text)).toEqual(['перший']);
    await applyMerge(dst, await planMerge(dst, parsed.file)); // again: nothing doubles
    qs = await listQuotes(dst);
    expect(qs.length).toBe(2);
    expect(qs.find((q) => q.kind === 'scripture')!.comments.length).toBe(1);
  });
  it('a foreign file and a newer one = their own answer', () => {
    expect(parseCopyFile('not json')).toEqual({ ok: false, why: 'foreign' });
    expect(parseCopyFile('{"format":"other","version":1,"quotes":[]}')).toEqual({ ok: false, why: 'foreign' });
    expect(parseCopyFile('{"format":"inok-quotes","version":2,"quotes":[]}')).toEqual({ ok: false, why: 'newer' });
  });
});

describe('T20 the list view and A-233 (3) the reminder', () => {
  it('searches quotes AND comments, chips, book order only under «Святе Письмо»', async () => {
    const db = await fresh();
    const late = await addQuote(db, MT(9, 9, 'Блаженні миротворці'), 3000);
    await addQuote(db, MT(3, 3, 'Блаженні убогі духом'), 4000);
    await addQuote(db, PUB(), 5000);
    await addComment(db, late.id, 'про мир у родині', 3500);
    const qs = await listQuotes(db);
    expect(viewQuotes(qs, { q: 'родині', filter: 'all', sort: 'new' }).map((q) => q.id)).toEqual([late.id]);
    expect(viewQuotes(qs, { q: '', filter: 'comments', sort: 'new' }).length).toBe(1);
    expect(viewQuotes(qs, { q: '', filter: 'publication', sort: 'new' }).length).toBe(1);
    expect(viewQuotes(qs, { q: '', filter: 'scripture', sort: 'books' }).map((q) => q.text)).toEqual(['Блаженні убогі духом', 'Блаженні миротворці']);
    expect(viewQuotes(qs, { q: '', filter: 'all', sort: 'new' })[0].kind).toBe('publication');
  });
  it('10+ quotes and no copy = «never»; a copy older than 30 days = «old»; «Пізніше» silences for 30 days', () => {
    const now = 100 * MONTH_MS;
    expect(reminder(9, null, null, now)).toBe('none');
    expect(reminder(10, null, null, now)).toBe('never');
    expect(reminder(10, now - MONTH_MS - 1, null, now)).toBe('old');
    expect(reminder(10, now - 1000, null, now)).toBe('none');
    expect(reminder(10, null, now - 1000, now)).toBe('none');
    expect(reminder(10, null, now - MONTH_MS, now)).toBe('never');
  });
  // the mirror's snapshot carries no reports/ (A-123): the check runs at home, where the approved file is
  it.skipIf(!existsSync('reports/strings_723_1022.md'))('the strings are the approved file\'s, byte for byte (723 / A-235)', () => {
    const file = readFileSync('reports/strings_723_1022.md', 'utf8');
    for (const lang of ['uk', 'ru', 'en'] as const) {
      const d = JSON.parse(readFileSync(`src/i18n/${lang}.json`, 'utf8')) as Record<string, string>;
      for (const k of ['quotes.empty', 'quotes.gone_text', 'quotes.changed', 'quotes.share_note', 'quotes.foreign', 'quotes.newer', 'quotes.help_2', 'quotes.help_3']) {
        expect(file, `${lang} ${k}`).toContain(d[k]);
      }
    }
  });
});
