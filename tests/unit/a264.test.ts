import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { chaptersOf, leftToday, moved, nextIn, optinaRows, portionOf, readToday, restarted, unmoved, firstOf, freeColor, type Bookmark } from '@/data/bible/bookmarks';
import { planBookmarks, toCopyBookmarks } from '@/data/repo/bookmarks';
import { parseCopyFile, toCopyFile } from '@/data/repo/quotes';
import { KEPT_TABLES } from '@/data/repo/resetData';
import { pluralKey } from '@/i18n';
import type { BibleManifest } from '@/data/bible/types';

/** cloud_51 T10 (A-264): the bookmarks' rules - the scopes, the day, the Optina rule (89 days), undo, the copy file, the reset */
const m = JSON.parse(readFileSync('fixtures/bible_manifest.json', 'utf8')) as BibleManifest;
const bm = (o: Partial<Bookmark>): Bookmark => ({ id: 1, name: 'Євангеліє', color: 1, scope: 'gospel', code: 'Mt', ch: 1, v: 1, created: 0, moved: 0, prev: null, portion: 1,
  rule: null, day: null, from: null, ...o });
const DAY = (i: number) => `2027-01-${String(i).padStart(2, '0')}`;

describe('A-264 the scopes (J14)', () => {
  it('gospel 89, apostol 171, acts 28, epistles 121, in the app order of books', () => {
    expect([chaptersOf(m, 'gospel').length, chaptersOf(m, 'apostol').length, chaptersOf(m, 'acts').length, chaptersOf(m, 'epistles').length]).toEqual([89, 171, 28, 121]);
    expect(chaptersOf(m, 'apostol')[0]).toEqual({ code: 'Act', ch: 1 });
    expect(chaptersOf(m, 'apostol').at(-1)?.ch).toBe(22);
  });
  it('J3: the form follows the TOTAL - «171 главы», «121 главы» = progress_one, 89 = many', () => {
    expect([pluralKey(171, 'ru'), pluralKey(121, 'ru'), pluralKey(89, 'ru'), pluralKey(111, 'ru')]).toEqual(['one', 'one', 'many', 'many']);
  });
});

describe('A-264 (8) today', () => {
  it('read today = chapters between the day\'s first place and now, never below 0; a new date starts again', () => {
    let b = bm({ ch: 10 });
    b = moved(b, { code: 'Mt', ch: 11, v: 1 }, 1, DAY(1));
    b = moved(b, { code: 'Mt', ch: 12, v: 1 }, 2, DAY(1));
    expect([readToday(m, b, DAY(1)), leftToday(m, b, DAY(1)), b.from]).toEqual([2, 0, { code: 'Mt', ch: 10, v: 1 }]);
    expect(readToday(m, b, DAY(2))).toBe(0);
    const back = moved(b, { code: 'Mt', ch: 5, v: 1 }, 3, DAY(1));
    expect(readToday(m, back, DAY(1))).toBe(0);
  });
  it('undo of a move gives back place, moved_at, day, day_from', () => {
    const b = bm({ ch: 7, v: 12, moved: 5, day: DAY(1), from: { code: 'Mt', ch: 6, v: 1 } });
    const u = unmoved(moved(b, { code: 'Mt', ch: 10, v: 3 }, 9, DAY(1)));
    expect([u.code, u.ch, u.v, u.moved, u.day, u.from]).toEqual([b.code, b.ch, b.v, b.moved, b.day, b.from]);
  });
  it('J13: the last chapter of the scope -> no next; restart = the first chapter, verse 1, day empty', () => {
    expect(nextIn(m, bm({ code: 'Jn', ch: 21 }))).toBeNull();
    expect(nextIn(m, bm({ code: 'Mt', ch: 28 }))).toEqual({ code: 'Mk', ch: 1, v: 1 });
    const r = restarted(m, bm({ code: 'Jn', ch: 21, day: DAY(1), from: { code: 'Jn', ch: 20, v: 1 } }), 7);
    expect([r.code, r.ch, r.v, r.day, r.from]).toEqual(['Mt', 1, 1, null, null]);
  });
});

describe('A-264 (10) the Optina rule', () => {
  it('two bookmarks; both end together after 89 days (82 x 2 + 7 x 1 for the Apostle)', () => {
    const [g, a] = optinaRows(m, [], { gospel: null, apostol: null }, { gospel: 'Євангеліє', apostol: 'Апостол' }, (n) => n, 1000);
    expect([g.scope, g.code, g.portion, a.scope, a.code, a.portion, a.rule]).toEqual(['gospel', 'Mt', 1, 'apostol', 'Act', 2, 'optina']);
    expect(g.color).not.toBe(a.color);
    // a day: its portion is decided at its start (J12); reading a chapter = the bookmark moves past it; the day the LAST chapter is read = the end
    const walk = (b0: Bookmark): number => {
      let b = b0;
      for (let day = 1; day <= 200; day++) {
        const d = `D${day}`;
        for (let k = portionOf(m, b, d); k > 0; k--) { const n = nextIn(m, b); if (!n) return day; b = moved(b, n, day, d); }
      }
      return -1;
    };
    const endG = walk(g), endA = walk(a);
    expect([endG, endA]).toEqual([89, 89]);
  });
  it('J12: the portion follows the DAY\'s first place - Rev 15 finished today: still 2', () => {
    const a = bm({ scope: 'apostol', rule: 'optina', portion: 2, code: 'Apok', ch: 14 });
    const b = moved(moved(a, { code: 'Apok', ch: 15, v: 1 }, 1, DAY(3)), { code: 'Apok', ch: 16, v: 1 }, 2, DAY(3));
    expect(portionOf(m, b, DAY(3))).toBe(2);
    expect(portionOf(m, b, DAY(4))).toBe(1);
  });
  it('a bookmark of that scope already there keeps its PLACE, gets the portion and the rule', () => {
    const [g] = optinaRows(m, [bm({ code: 'Lk', ch: 4, portion: 0 })], { gospel: 1, apostol: null }, { gospel: 'Євангеліє', apostol: 'Апостол' }, (n) => n, 5);
    expect([g.code, g.ch, g.portion]).toEqual(['Lk', 4, 1]);
  });
});

describe('A-264 (3)(12) the sheet order, colours, the copy file, the reset', () => {
  it('first = the active one, else the one whose scope holds the book, else the last moved; the first free colour', () => {
    const all = [bm({ id: 1, scope: 'apostol', moved: 9, color: 1 }), bm({ id: 2, scope: 'gospel', moved: 3, color: 2 })];
    expect(firstOf(all, null, { code: 'Mt', group: 'gospel' })?.id).toBe(2);
    expect(firstOf(all, 1, { code: 'Mt', group: 'gospel' })?.id).toBe(1);
    expect(firstOf(all, null, null)?.id).toBe(1);
    expect(freeColor(all)).toBe(3);
  });
  it('the copy file: optional key, version 1; the old parser (1.0.23 = no key) reads it; restore MERGES by name + scope', () => {
    const f = toCopyFile([], '1.0.24', new Date(0), [bm({ id: 1 }), bm({ id: 2, name: 'Апостол', scope: 'apostol' })]);
    expect([f.version, f.quotes.length, f.bookmarks?.length]).toEqual([1, 0, 2]);
    const p = parseCopyFile(JSON.stringify(f));
    expect(p.ok && p.file.bookmarks?.length).toBe(2);
    const old = JSON.parse(JSON.stringify(f)) as { bookmarks?: unknown }; // 1.0.23's parser: the same function without the key
    delete old.bookmarks;
    expect(parseCopyFile(JSON.stringify(old)).ok).toBe(true);
    expect(planBookmarks([bm({ id: 9, name: ' євангеліє ' })], toCopyBookmarks([bm({}), bm({ name: 'Апостол', scope: 'apostol' })])).map((b) => b.name)).toEqual(['Апостол']);
  });
  it('(m) the reset keeps quote, quote_comment, bookmark', () => {
    expect(KEPT_TABLES).toEqual(expect.arrayContaining(['quote', 'quote_comment', 'bookmark']));
  });
});
