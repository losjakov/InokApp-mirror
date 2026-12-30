import { beforeEach, describe, expect, it } from 'vitest';
import { freshDb, serveFixtures } from './helpers';
import { openWasmDb } from '@/data/db/wasmDb';
import { ensureSchema } from '@/data/db/schema';
import { bookOf, chapterOf, memFiles, textChapters, useScriptureFiles } from '@/data/bible/store';
import { noPil, withoutPilcrows } from '@/data/bible/pilcrow';
import { cacheSet } from '@/data/repo/cache';
import { addQuote, applyMerge, listQuotes, parseCopyFile, planMerge, quoteShareText, toCopyFile, viewQuotes, type NewQuote } from '@/data/repo/quotes';
import { savedMarks, verseWords } from '@/components/bible/chapterQuote';
import type { Db } from '@/data/db/types';

/** A-316 (3) (cloud_54): «¶» is never shown, said, found or copied; the paragraph it opens stays. RED on v1.0.25: every expectation of the sign. */
beforeEach(() => { serveFixtures(); useScriptureFiles(memFiles()); });

describe('A-316 (3) the paragraph sign leaves the words where a chapter is read', () => {
  it('the whole English text: none left, 432 paragraphs still marked, every span on the very same words', async () => {
    const { db } = await freshDb();
    const all = await textChapters(db, 'en');
    let signs = 0, spans = 0;
    for (const [code, chs] of [['Mt', 28], ['Lk', 24], ['Act', 28], ['Apok', 22]] as const) {
      const raw = (await bookOf(db, 'en', code))!;
      for (let ch = 1; ch <= chs; ch++) {
        const c = (await all(code, ch))!, one = (await chapterOf(db, 'en', code, ch))!;
        expect(one).toEqual(c);
        expect(JSON.stringify(c)).not.toContain('¶');
        c.verses.forEach((v, i) => v.parts.forEach((p, k) => {
          const r = raw[ch].verses[i].parts[k];
          expect(p.pilcrows).toEqual(r.pilcrows);
          if (!r.text.startsWith('¶ ')) { expect(p).toEqual(r); return; }
          signs++;
          expect(p.spans).toHaveLength(r.spans.length);
          p.spans.forEach(([kind, a, b], n) => { spans++; expect([kind, p.text.slice(a, b)]).toEqual([r.spans[n][0], noPil(r.text.slice(r.spans[n][1], r.spans[n][2]))]); });
        }));
      }
    }
    expect(signs).toBeGreaterThan(200); expect(spans).toBeGreaterThan(100);
    const salt = (await chapterOf(db, 'en', 'Mt', 5))!.verses[12].parts[0];
    expect(salt.text.startsWith('Ye are the salt of the earth')).toBe(true);
    expect(salt).toMatchObject({ pilcrows: [0], spans: [['wj', 0, 190]] });
  });
  it('a corrected chapter from the site and the same chapter read twice; the other texts are the very objects', async () => {
    const { db } = await freshDb();
    const chapter = { verses: [{ v: 1, rule: 'same', parts: [{ ch: 1, v: 1, text: '¶ In the beginning', text_plain: '¶ In the beginning', spans: [['add', 5, 8] as [string, number, number]], pilcrows: [0], headings: [] }] }], zachala: {} };
    await cacheSet(db, 'bible:fix:en:Jn.1', { hash: 'x', chapter });
    const c = (await chapterOf(db, 'en', 'Jn', 1))!;
    expect(c.verses[0].parts[0]).toEqual({ ch: 1, v: 1, text: 'In the beginning', text_plain: 'In the beginning', spans: [['add', 3, 6]], pilcrows: [0], headings: [] });
    expect(withoutPilcrows(c)).toBe(c);
    expect((await chapterOf(db, 'en', 'Mt', 5))).toEqual(await chapterOf(db, 'en', 'Mt', 5));
  });
});

describe('A-316 (3) a quote kept with the sign by 1.0.22 - 1.0.25', () => {
  const SALT = 'Ye are the salt of the earth: but if the salt have lost his savour, wherewith shall it be salted? it is thenceforth good for nothing, but to be cast out, and to be trodden under foot of men.';
  const GLAD = 'Rejoice, and be exceeding glad: for great is your reward in heaven: for so persecuted they the prophets which were before you.';
  const EN = (v1: number, v2: number, text: string, from?: number, to?: number): NewQuote => ({
    anchor: { kind: 'scripture', text: 'en', book: 'Mt', slug: 'mt', ch: 5, v1, v2, ...(from == null ? {} : { from, to }) }, text, title: 'King James Version', lang: 'en', textKey: 'en',
    place: `Mt. 5:${v1}`, url: 'https://inok.info/bible/mt/5/', sort: `01005${String(v1).padStart(3, '0')}` });
  const fresh = async (): Promise<Db> => { const db = await openWasmDb({ user: true }); await ensureSchema(db); return db; };
  const rows = (db: Db) => db.query<{ quoted_text: string }>('SELECT quoted_text FROM quote ORDER BY id').then((r) => r.map((x) => x.quoted_text));

  it('shown, shared and found without it; the row and the copy file as they were', async () => {
    const db = await fresh();
    await addQuote(db, EN(12, 13, `${GLAD} ¶ ${SALT}`), 1);
    const [q] = await listQuotes(db);
    expect(q.text).toBe(`${GLAD} ${SALT}`);
    expect(quoteShareText(q, 'x', false)).not.toContain('¶');
    expect(viewQuotes([q], { q: 'before you. Ye are', filter: 'all', sort: 'new' })).toHaveLength(1);
    expect(await rows(db)).toEqual([`${GLAD} ¶ ${SALT}`]);
    const f = toCopyFile([q], '1.0.26');
    expect(f.quotes[0].text).toBe(`${GLAD} ¶ ${SALT}`);
    expect(f.quotes[0]).not.toHaveProperty('stored');
  });
  it('the same verse added again = one row; a fragment too, whatever its place; two fragments of one verse stay two', async () => {
    const db = await fresh();
    await addQuote(db, EN(13, 13, `¶ ${SALT}`), 1);
    expect((await addQuote(db, EN(13, 13, SALT), 2)).existed).toBe(true);
    await addQuote(db, EN(13, 13, 'the salt of the earth', 9, 30), 3);
    expect((await addQuote(db, EN(13, 13, 'the salt of the earth', 7, 28), 4)).existed).toBe(true);
    expect((await addQuote(db, EN(13, 13, 'good for nothing', 119, 135), 5)).existed).toBe(false);
    expect((await addQuote(db, EN(1, 13, SALT), 6)).existed, 'other verses').toBe(false);
    expect((await listQuotes(db)).length).toBe(4);
  });
  it('an old copy file: no double beside the clean one, nor inside the file; restored on an empty phone word for word', async () => {
    const old = await fresh();
    await addQuote(old, EN(13, 13, `¶ ${SALT}`), 1);
    const p = parseCopyFile(JSON.stringify(toCopyFile(await listQuotes(old), '1.0.25')));
    if (!p.ok) throw new Error(p.why);
    const db = await fresh(); await addQuote(db, EN(13, 13, SALT), 9);
    const plan = await planMerge(db, p.file);
    expect([plan.fresh.length, plan.known.length]).toEqual([0, 1]);
    expect(await applyMerge(db, plan)).toBe(0);
    const two = { ...p.file, quotes: [...p.file.quotes, { ...p.file.quotes[0], text: SALT }] };
    const empty = await fresh(); await applyMerge(empty, await planMerge(empty, two));
    expect(await rows(empty)).toEqual([`¶ ${SALT}`]);
  });
  it('its marks in the text: the whole verse, and a fragment on its own words', async () => {
    const { db } = await freshDb();
    const vs = (await chapterOf(db, 'en', 'Mt', 5))!.verses;
    const u = await fresh();
    await addQuote(u, EN(13, 13, `¶ ${SALT}`), 1); await addQuote(u, EN(13, 13, '¶ Ye are the salt', 0, 17), 2); await addQuote(u, EN(12, 13, `${GLAD} ¶ ${SALT}`), 3);
    const m = savedMarks(await listQuotes(u), 'Mt', 5, 'en', vs, verseWords).get(13)!;
    expect(m.map((x) => [SALT.slice(x.from, x.to), x.start])).toEqual([[SALT, false], ['Ye are the salt', true], [SALT, true]]);
  });
});
