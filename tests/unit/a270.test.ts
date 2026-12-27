import { describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openWasmDb } from '@/data/db/wasmDb';
import { ensureSchema } from '@/data/db/schema';
import { writeKept } from '@/data/db/txQueue';
import { BIBLE_PLACE_ID, getBiblePlace, saveBiblePlace } from '@/data/bible/place';
import { fitsRule, inRule, optinaOff, optinaRows, ownPlace, portionOf, restOfRule, rulePair, startOf, type Bookmark } from '@/data/bible/bookmarks';
import { listBookmarks, planBookmarks, toCopyBookmarks, writeBookmarks } from '@/data/repo/bookmarks';
import type { BibleManifest } from '@/data/bible/types';
import { listFavourites, toggleFavourite } from '@/data/repo/monasteries';
import { listVisited, toggleVisited } from '@/data/repo/visited';
import { addComment, addQuote, deleteComment, listQuotes } from '@/data/repo/quotes';
import { dismissPlace } from '@/data/repo/reading';
import { freshDb } from './helpers';

/** cloud_52 T1 (A-270): no write is lost - the plugin's commit rule, the place's id, the move of 1.0.24's row; the Optina rule as a chosen pair.
 *  RED on v1.0.24: `BIBLE_PLACE_ID` = -1, a refused write was silent, the rule stood on the Apostle alone. */
const m = JSON.parse(readFileSync('fixtures/bible_manifest.json', 'utf8')) as BibleManifest;
const bm = (o: Partial<Bookmark>): Bookmark => ({ id: 1, name: 'Євангеліє', color: 1, scope: 'gospel', code: 'Mt', ch: 1, v: 1, created: 0, moved: 0, prev: null, portion: 0,
  rule: null, day: null, from: null, ...o });
const place = { text: 'uk' as const, code: 'Mt', slug: 'mt', ch: 10, v: 7 };

describe('A-270 (1) no write is lost', () => {
  it('the place\'s row is not -1; after it a single DELETE / UPDATE holds', async () => {
    const { db } = await freshDb();
    expect(BIBLE_PLACE_ID).toBe(-2);
    await writeBookmarks(db, [bm({ id: 5 })]);
    await saveBiblePlace(db, place, 100);
    await writeBookmarks(db, [], [5]);
    expect(await listBookmarks(db)).toEqual([]);
    expect(await getBiblePlace(db)).toMatchObject({ ch: 10, v: 7 });
  });
  it('every kind of single write after a chapter holds: the star, «Я тут був», a quote\'s comment, a publication\'s mark (RED on v1.0.24)', async () => {
    const { db } = await freshDb();
    await toggleFavourite(db, 37); await toggleVisited(db, 37);
    const q = await addQuote(db, { anchor: { kind: 'scripture', text: 'uk', book: 'mt', slug: 'mt', ch: 5, v1: 8, v2: 8 }, text: 'Блаженні', title: 'Мф', lang: 'uk', place: 'Мф. 5:8', url: '', sort: '1' });
    await addComment(db, q.id, 'думка');
    await db.run('INSERT INTO reading(id, kind, snap, opened_at) VALUES (9, ?, ?, 1)', ['publication', '{}']);
    await saveBiblePlace(db, place, 100);
    expect([await toggleFavourite(db, 37), await toggleVisited(db, 37)]).toEqual([false, false]);
    await deleteComment(db, (await listQuotes(db))[0].comments[0].id);
    await dismissPlace(db, 9);
    expect([await listFavourites(db), await listVisited(db), (await listQuotes(db))[0].comments]).toEqual([[], [], []]);
    expect(await db.query('SELECT dismissed FROM reading WHERE id = 9')).toEqual([{ dismissed: 1 }]);
  });
  it('the test database = the plugin: an INSERT of the id -1 is rolled back and SAID, on both engines by one function', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const db = await openWasmDb();
    await db.exec('CREATE TABLE t(id INTEGER PRIMARY KEY)');
    await expect(db.run('INSERT INTO t VALUES (?)', [-1])).rejects.toThrow('write lost');
    expect(await db.query('SELECT * FROM t')).toEqual([]);
    await db.run('INSERT INTO t VALUES (3)');
    expect(await db.query('SELECT * FROM t')).toEqual([{ id: 3 }]);
    expect(said).toHaveBeenCalled();
    said.mockRestore();
    expect(() => writeKept(0, 'x')).not.toThrow();
    expect(() => writeKept(undefined, 'x')).not.toThrow();
    for (const f of ['nativeDb', 'wasmDb']) expect(readFileSync(`src/data/db/${f}.ts`, 'utf8')).toMatch(/writeKept\(/);
  });
  it('no INSERT of ours may carry the id -1: no «-1» literal in or beside an INSERT, the only negative id is the place\'s -2', () => {
    const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []));
    const bad: string[] = [];
    for (const f of files('src')) {
      const src = readFileSync(f, 'utf8');
      for (const x of src.matchAll(/INSERT (OR \w+ )?INTO[\s\S]{0,400}?\]\s*\)/g)) if (/(?<![\w)])-1\b/.test(x[0])) bad.push(`${f}: ${x[0].slice(0, 80)}`);
      for (const x of src.matchAll(/\w*_ID = (-\d+)/g)) if (x[1] !== '-2') bad.push(`${f}: ${x[0]}`);
    }
    expect(bad).toEqual([]);
  });
  const row = (id: number, ch: number, at: number) => [id, 'bible', JSON.stringify({ id, kind: 'bible', text: 'uk', code: 'Mt', slug: 'mt', ch }), 3, 1, at];
  const INS = 'INSERT INTO reading(id, kind, snap, anchor, started, opened_at) VALUES (?, ?, ?, ?, ?, ?)';
  it('1.0.24\'s row -1 moves to -2: alone, beside a newer, beside an older; the next single write holds; a second start does nothing', async () => {
    for (const [old, now, ch] of [[50, null, 4], [50, 90, 9], [90, 50, 4]] as const) {
      const { db } = await freshDb();
      await db.transaction(async () => { await db.run(INS, row(-1, 4, old)); if (now) await db.run(INS, row(-2, 9, now)); await db.run(INS, row(7, 1, 1)); });
      await ensureSchema(db);
      expect((await db.query<{ id: number }>('SELECT id FROM reading ORDER BY id')).map((r) => r.id)).toEqual([-2, 7]);
      expect((await getBiblePlace(db))?.ch).toBe(ch);
      await db.run('DELETE FROM reading WHERE id = 7');
      await ensureSchema(db);
      expect((await db.query<{ id: number }>('SELECT id FROM reading')).map((r) => r.id)).toEqual([-2]);
    }
  });
  it('a row -1 still in «inok» (an ATTACH refused by 1.0.24) moves before the tables do: no INSERT of -1 is ever made', async () => {
    const db = await openWasmDb();
    const lone = await openWasmDb({ user: false });
    for (const d of [db, lone]) {
      await d.exec('CREATE TABLE main.reading(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, snap TEXT NOT NULL, anchor INTEGER NOT NULL DEFAULT 0, frac REAL NOT NULL DEFAULT 0, pct INTEGER NOT NULL DEFAULT 0, started INTEGER NOT NULL DEFAULT 0, finished INTEGER NOT NULL DEFAULT 0, dismissed INTEGER NOT NULL DEFAULT 0, opened_at INTEGER NOT NULL)');
      await d.transaction(() => d.run(INS, row(-1, 4, 50)));
      await d.run(INS, row(8, 1, 1)); // the connection of 1.0.24 is gone: the last id is not -1 any more
      await ensureSchema(d);
      expect((await getBiblePlace(d))?.ch).toBe(4);
      await d.run('DELETE FROM reading WHERE id = 8');
      expect((await d.query<{ id: number }>('SELECT id FROM reading')).map((r) => r.id)).toEqual([-2]);
    }
  });
});

describe('A-270 (6)(7) the Optina rule = two chosen bookmarks', () => {
  const names = { gospel: 'Євангеліє', apostol: 'Апостол' };
  const rows = (all: Bookmark[], g: number | null, a: number | null) => optinaRows(m, all, { gospel: g, apostol: a }, names, (n) => `${n} · Оптина`, 1000);
  it('0 bookmarks: two new ones from the beginning, the rule on BOTH', () => {
    const [g, a] = rows([], null, null);
    expect([g.rule, a.rule, g.portion, a.portion, g.code, a.code, g.id !== a.id]).toEqual(['optina', 'optina', 1, 2, 'Mt', 'Act', true]);
    expect(rulePair([a, g])).toEqual({ gospel: g, apostol: a });
  });
  it('an own name standing in the Gospels may lead it and gets the scope; a taken name = «· Оптина»', () => {
    const own = bm({ id: 3, name: 'З дітьми', scope: null, code: 'Lk', ch: 2, v: 8 }), had = bm({ id: 4 });
    expect([fitsRule(m, own, 'gospel'), fitsRule(m, own, 'apostol'), fitsRule(m, had, 'gospel'), fitsRule(m, bm({ scope: 'acts', code: 'Act' }), 'apostol')]).toEqual([true, false, true, false]);
    const out = rows([own, had, bm({ id: 5, name: 'Апостол', scope: 'epistles', code: 'Jas' })], 3, null);
    expect(out.map((b) => [b.name, b.scope, b.portion, b.rule, b.code, b.ch])).toEqual([['З дітьми', 'gospel', 1, 'optina', 'Lk', 2], ['Апостол · Оптина', 'apostol', 2, 'optina', 'Act', 1]]);
  });
  const old = [bm({ id: 1, portion: 1, ch: 5 }), bm({ id: 2, name: 'Апостол', scope: 'apostol', code: 'Act', portion: 2, rule: 'optina' }), bm({ id: 3, name: 'Друга', portion: 3 })];
  it('an old pair of 1.0.24 (the Apostle\'s mark + the Gospel\'s 1 a day) is on', () => {
    const p = rulePair(old)!;
    expect([p.gospel.id, p.apostol.id, inRule(old, 1), inRule(old, 3)]).toEqual([1, 2, true, false]);
    expect(rulePair(old.slice(1))).toBeNull(); // no half rule
  });
  it('the change: the one that leaves loses the rule and its portion, not its place; the new one gets both', () => {
    const out = rows(old, 3, 2);
    expect(out.map((b) => [b.id, b.portion, b.rule, b.ch])).toEqual([[1, 0, null, 5], [3, 1, 'optina', 1], [2, 2, 'optina', 1]]);
  });
  it('off, kept: rule and portion go, places stay; one deleted by hand: the other keeps its portion, no rule', () => {
    expect(optinaOff(old).map((b) => [b.id, b.portion, b.rule, b.ch])).toEqual([[1, 0, null, 5], [2, 0, null, 1]]);
    expect(restOfRule(old, 1).map((b) => [b.id, b.portion, b.rule])).toEqual([[2, 2, null]]);
    expect(restOfRule(old, 3)).toEqual([]);
    expect(portionOf(m, restOfRule(old, 1)[0], '2027-01-01')).toBe(2);
  });
  it('startOf: the scope\'s first chapter in the app\'s order; an own name = the Gospel\'s', () => {
    expect([startOf(m, 'gospel').code, startOf(m, null).code, startOf(m, 'acts').code, startOf(m, 'apostol').code]).toEqual(['Mt', 'Mt', 'Act', 'Act']);
  });
  it('the copy file both ways keeps the rule; a file\'s rule beside one already here comes as a plain bookmark', () => {
    const file = toCopyBookmarks(rows([], null, null));
    expect(planBookmarks([], file).map((b) => b.rule)).toEqual(['optina', 'optina']);
    expect(planBookmarks(old, file.map((b) => ({ ...b, name: `${b.name} 2` }))).map((b) => b.rule)).toEqual([null, null]);
  });
  it('some rows at once = all or nothing', async () => {
    const { db } = await freshDb();
    const bad = { ...bm({ id: 9 }), name: null as unknown as string };
    await expect(writeBookmarks(db, [bm({ id: 8 }), bad])).rejects.toThrow();
    expect(await listBookmarks(db)).toEqual([]);
  });
});

describe('T3 A-272 (2): the place is not said twice', () => {
  const p = { code: 'Mt', ch: 10, v: 14, opened_at: 1_000_000 };
  it('hidden: a bookmark within 3 verses, or just moved on from this chapter; shown: farther, another chapter, moved on long before', () => {
    expect(ownPlace(p, [])).toBe(p);
    for (const v of [11, 14, 17]) expect(ownPlace(p, [bm({ code: 'Mt', ch: 10, v })])).toBeNull();
    for (const b of [bm({ code: 'Mt', ch: 10, v: 10 }), bm({ code: 'Mt', ch: 11, v: 14 }), bm({ code: 'Mk', ch: 10, v: 14 })]) expect(ownPlace(p, [b])).toBe(p);
    const on = { code: 'Mt', ch: 11, v: 1, prev: { code: 'Mt', ch: 10, v: 1, moved: 0, day: null, from: null } };
    expect(ownPlace(p, [bm({ ...on, moved: 1_000_500 })])).toBeNull();
    expect(ownPlace(p, [bm({ ...on, moved: 995_000 })]), 'the chapter end wrote the place once more').toBeNull();
    expect(ownPlace(p, [bm({ ...on, moved: 900_000 })]), 'read again later').toBe(p);
  });
});
