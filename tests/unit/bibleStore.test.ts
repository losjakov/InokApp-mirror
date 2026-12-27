import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { freshDb, serveFixtures } from './helpers';
import { dataSource } from '@/data/source';
import { bundledManifest, chapterOf, FRESH_EVERY_MS, intros, isUnpacked, listOf, memFiles, refreshTexts, unpack, useScriptureFiles, WHOLE_PACK_OVER } from '@/data/bible/store';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { searchScripture } from '@/data/bible/scriptureSearch';
import type { BibleManifest, ChapterAnswer, ListKey } from '@/data/bible/types';
import { NO_BACKUP_DIRS } from '@/native/noBackup';

// cloud_49 T9 (A-220 (4)(5), A-225 (1)): the six packs inside the app, unpacked on first open, fresh corrections kept
const MAN: BibleManifest = JSON.parse(readFileSync('fixtures/bible_manifest.json', 'utf8'));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
let folder = memFiles();
beforeEach(() => { serveFixtures(); folder = memFiles(); useScriptureFiles(folder); });

describe('T9 bundled texts', () => {
  it('the manifest: six texts (csg = the civil script of cs, not offered), 27 books, the codes Act / Jac / Juda / Hebr / Apok (never Acts / Jas)', async () => {
    const m = await bundledManifest();
    expect(m.texts.map((t) => t.key)).toEqual(['uk', 'ru', 'en', 'cs', 'csg', 'grc']);
    expect(m.texts.find((t) => t.key === 'csg')).toMatchObject({ offered: false, civil_of: 'cs' });
    expect(m.books).toHaveLength(27);
    expect(m.books.map((b) => b.code)).toEqual(expect.arrayContaining(['Act', 'Jac', 'Juda', 'Hebr', 'Apok']));
    expect(m.books.map((b) => b.code)).not.toContain('Acts');
    expect(m.texts.every((t) => Object.keys(t.chapters).length === 260)).toBe(true);
  });
  it('a text is unpacked on its FIRST open only (one file per book), then read from the folder; the sha is checked', async () => {
    const { db } = await freshDb();
    expect(await isUnpacked(db, 'grc')).toBe(false);
    const spy = vi.spyOn(dataSource(), 'bibleBundled');
    const c = await chapterOf(db, 'uk', 'Mt', 5);
    expect(c?.verses).toHaveLength(48);
    expect(c?.verses[2].parts[0].text_plain).toBe('Блаженні убогі духом, бо тих є Царство Небесне.');
    expect(c?.zachala).toEqual({ 14: '11', 20: '12', 27: '13', 33: '14', 42: '15' });
    expect(await isUnpacked(db, 'uk')).toBe(true);
    expect(await isUnpacked(db, 'grc'), 'another text stays packed').toBe(false);
    expect(await folder.read('scripture/uk/Jn.json')).toContain('"verses"');
    const packReads = spy.mock.calls.filter((c) => c[0] === 'uk').length;
    await chapterOf(db, 'uk', 'Lk', 2);
    expect(spy.mock.calls.filter((c) => c[0] === 'uk').length, 'no second unpack').toBe(packReads);
  });
  it('the OS cleared the folder -> unpacked again; a bad sha -> an error, nothing marked unpacked', async () => {
    const { db } = await freshDb();
    await chapterOf(db, 'cs', 'Mt', 5);
    await folder.clear();
    useScriptureFiles(folder); // the memory of the app run gone too
    expect((await chapterOf(db, 'cs', 'Mt', 5))?.verses[2].parts[0].text).toContain('Бл҃же́ни');
    const { db: db2 } = await freshDb();
    useScriptureFiles(memFiles());
    vi.spyOn(dataSource(), 'bibleBundled').mockImplementation(async (n) => (n === 'manifest' ? new TextEncoder().encode(JSON.stringify(MAN)) : new Uint8Array([31, 139, 8, 0])));
    await expect(unpack(db2, 'ru')).rejects.toThrow(/sha256/);
    expect(await isUnpacked(db2, 'ru')).toBe(false);
  });
  it('«Про книгу»: the intro pack (sha checked), per book and language', async () => {
    const i = await intros((await freshDb()).db);
    expect(i.Mt?.uk?.paras[0]).toMatch(/^Євангеліє від Матфея написав апостол/);
    expect(Object.keys(i)).toHaveLength(27);
  });
  it('the Scripture folder is out of the iOS backup (NO_BACKUP_DIRS)', () => { expect(NO_BACKUP_DIRS).toContain('scripture'); });
});

describe('T9 fresh corrections', () => {
  const moved = (n: number, key = 'uk'): BibleManifest => {
    const m: BibleManifest = JSON.parse(JSON.stringify(MAN));
    const t = m.texts.find((x) => x.key === key)!;
    Object.keys(t.chapters).slice(0, n).forEach((ck) => { t.chapters[ck] = `new-${ck}`; });
    return m;
  };
  it('at most once per 6 h; only unpacked texts; the moved chapters fetched one by one and KEPT (they win over the bundled one)', async () => {
    const { db } = await freshDb();
    await chapterOf(db, 'uk', 'Mt', 1);
    vi.spyOn(dataSource(), 'bibleManifest').mockResolvedValue(moved(2));
    const fix = { verses: [{ v: 1, rule: 'same', parts: [{ ch: 1, v: 1, text: 'ВИПРАВЛЕНО', text_plain: 'ВИПРАВЛЕНО', spans: [], pilcrows: [], headings: [] }] }], zachala: {} };
    const ch = vi.spyOn(dataSource(), 'bibleChapter').mockImplementation(async (text, book, c) => ({ ...fix, text, book, chapter: c, hash: `new-${book}.${c}`, site_url: '' }) as ChapterAnswer);
    const t0 = 1_000_000_000_000;
    expect(await refreshTexts(db, t0)).toBe(2);
    expect(ch.mock.calls.map((c) => `${c[0]} ${c[1]}.${c[2]}`)).toEqual(['uk Mt.1', 'uk Mt.2']);
    expect((await chapterOf(db, 'uk', 'Mt', 1))?.verses[0].parts[0].text).toBe('ВИПРАВЛЕНО');
    expect(await refreshTexts(db, t0 + FRESH_EVERY_MS - 1), 'within 6 h: not asked').toBe(0);
    expect(await refreshTexts(db, t0 + FRESH_EVERY_MS), 'kept = no refetch').toBe(0);
    expect(ch).toHaveBeenCalledTimes(2);
    // the site reverts (or a new app bundles the corrected text): the live hash = the bundled one -> the kept copy is dropped
    vi.spyOn(dataSource(), 'bibleManifest').mockResolvedValue(MAN);
    await refreshTexts(db, t0 + 2 * FRESH_EVERY_MS);
    expect((await chapterOf(db, 'uk', 'Mt', 1))?.verses[0].parts[0].text).not.toBe('ВИПРАВЛЕНО');
  });
  it(`more than ${WHOLE_PACK_OVER} moved chapters of one text -> the whole pack once (sha = the live version); offline = nothing, no throw`, async () => {
    const { db } = await freshDb();
    await chapterOf(db, 'en', 'Mt', 1);
    const live = moved(WHOLE_PACK_OVER + 1, 'en');
    live.texts.find((t) => t.key === 'en')!.version = MAN.texts.find((t) => t.key === 'en')!.version; // the same pack bytes in the fixture
    vi.spyOn(dataSource(), 'bibleManifest').mockResolvedValue(live);
    const pack = vi.spyOn(dataSource(), 'biblePack');
    const ch = vi.spyOn(dataSource(), 'bibleChapter');
    expect(await refreshTexts(db, 1e12)).toBe(WHOLE_PACK_OVER + 1);
    expect(pack).toHaveBeenCalledTimes(1);
    expect(ch).not.toHaveBeenCalled();
    const { db: db2 } = await freshDb();
    vi.spyOn(dataSource(), 'bibleManifest').mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(refreshTexts(db2, 1e12)).resolves.toBe(0);
  });
});

// cloud_50 T4 (RUN 10, API 31: the cold first Scripture search 1875 ms - a query per chapter, a bridge round trip each on a phone)
describe('T4 the whole text for the search index', () => {
  it('textChapters: the kept corrections in ONE query (never a query per chapter), the same chapters as chapterOf; a correction wins', async () => {
    const { textChapters } = await import('@/data/bible/store');
    const { db } = await freshDb();
    await chapterOf(db, 'uk', 'Mt', 5); // unpacked
    const fixed = { v: 1, verses: [{ v: 1, parts: [{ text: 'X', text_plain: 'X' }] }] };
    await db.run('INSERT OR REPLACE INTO cache (key, json, fetched_at) VALUES (?, ?, 0)', ['bible:fix:uk:Mk.2', JSON.stringify({ hash: 'h', chapter: fixed })]);
    const q = vi.spyOn(db, 'query');
    const chapter = await textChapters(db, 'uk');
    const before = q.mock.calls.filter((c) => /FROM cache/.test(String(c[0]))).length;
    let n = 0;
    for (const b of MAN.books) for (let ch = 1; ch <= b.chapters; ch++) if (await chapter(b.code, ch)) n++;
    const perChapter = q.mock.calls.filter((c) => /FROM cache WHERE key = \?/.test(String(c[0])) && /^bible:fix:/.test(String((c[1] as unknown[])?.[0]))).length;
    expect(before, "the unpacked mark + the corrections: two queries for the whole text").toBeLessThanOrEqual(2);
    expect(perChapter, 'no fix query per chapter').toBe(0);
    expect(q.mock.calls.length - before, 'reading 260 chapters adds no query at all').toBe(0);
    expect(n).toBe(260);
    expect((await chapter('Mk', 2))?.verses[0].parts[0].text).toBe('X');
    expect((await chapter('Mt', 5))?.verses).toEqual((await chapterOf(db, 'uk', 'Mt', 5))?.verses);
  });
});

// cloud_52 T9 (A-289): the lists beside the texts. RED on v1.0.24: nothing beside the texts is asked or kept
describe('T9 the lists: bundled, renewed whole, the old one stays on any refusal', () => {
  const pack = (o: unknown) => { const gz = new Uint8Array(gzipSync(JSON.stringify(o))); return { gz, version: createHash('sha256').update(gz).digest('hex') }; };
  const FORMS = pack({ text: 'uk', families: ['любов любові|любовх'] }); const TITLA = pack({ бг: 'бог' }); const PAR = pack({ places: { 'Mt.1.1': [[], [['Lk', 3, 23, 3, 38]]] } });
  const live = (o: Partial<Record<ListKey | 'intro', string>>): BibleManifest => { const m: BibleManifest = JSON.parse(JSON.stringify(MAN)); for (const x of m.data!) x.version = o[x.key] ?? x.version; if (o.intro) m.intro.version = o.intro; return m; };
  const serve = (m: BibleManifest, by: Record<string, Uint8Array | Error>) => {
    const man = vi.spyOn(dataSource(), 'bibleManifest').mockResolvedValue(m);
    return { man, pack: vi.spyOn(dataSource(), 'biblePack').mockImplementation(async (k) => { const a = by[k]; if (!a || a instanceof Error) throw a ?? new Error(`404 ${k}`); return a; }) };
  };
  it('from the installation, no network: the six tables, the titla, the parallel places, the intros', async () => {
    const { db } = await freshDb(); const net = vi.spyOn(dataSource(), 'biblePack');
    for (const k of ['uk', 'ru', 'en', 'cs', 'csg', 'grc'] as const) expect((await listOf(db, `forms_${k}`))!.list.families.length).toBeGreaterThan(4000);
    expect(Object.keys((await listOf(db, 'titla'))!.list)).toHaveLength(743);
    expect(Object.keys((await listOf(db, 'parallels'))!.list.places)).toHaveLength(7196);
    expect(net).not.toHaveBeenCalled();
  });
  it('nothing moved = the ONE manifest request; a moved list is fetched once, checked, used after a restart too; back to the bundled one', async () => {
    const { db } = await freshDb(); await chapterOf(db, 'uk', 'Mt', 1);
    let s = serve(live({}), {}); await refreshTexts(db, 1e12); expect([s.man.mock.calls.length, s.pack.mock.calls.length]).toEqual([1, 0]);
    vi.restoreAllMocks(); s = serve(live({ forms_uk: FORMS.version, forms_ru: FORMS.version, titla: TITLA.version, parallels: PAR.version }), { forms_uk: FORMS.gz, titla: TITLA.gz, parallels: PAR.gz });
    await refreshTexts(db, 2e12);
    expect(s.pack.mock.calls.map((c) => c[0]).sort(), 'the forms of a text this phone never opened are not asked').toEqual(['forms_uk', 'parallels', 'titla']);
    expect((await listOf(db, 'forms_uk'))!.list.families).toEqual(['любов любові|любовх']);
    useScriptureFiles(folder); // the memory of the run gone
    expect((await listOf(db, 'forms_uk'))).toMatchObject({ version: FORMS.version, list: { families: ['любов любові|любовх'] } });
    expect((await listOf(db, 'titla'))!.list).toEqual({ бг: 'бог' });
    await refreshTexts(db, 3e12); expect(s.pack, 'kept = not asked again').toHaveBeenCalledTimes(3);
    vi.restoreAllMocks(); serve(live({}), {}); await refreshTexts(db, 4e12);
    expect((await listOf(db, 'forms_uk'))!.list.families.length).toBeGreaterThan(4000);
  });
  it('a wrong sha, a cut body, 404, another shape, no `data`, offline: the old one stays, no throw', async () => {
    const { db } = await freshDb(); await chapterOf(db, 'uk', 'Mt', 1); const before = (await listOf(db, 'forms_uk'))!.version;
    const odd = pack({ families: 'x' }); let now = 1e12;
    for (const [m, by] of [[live({ forms_uk: 'f'.repeat(64) }), { forms_uk: FORMS.gz }], [live({ forms_uk: FORMS.version }), { forms_uk: FORMS.gz.slice(0, 20) }], [live({ forms_uk: FORMS.version }), {}],
      [live({ forms_uk: odd.version }), { forms_uk: odd.gz }], [{ ...live({}), data: undefined }, {}]] as [BibleManifest, Record<string, Uint8Array>][]) {
      vi.restoreAllMocks(); serve(m, by); await expect(refreshTexts(db, now += 1e12)).resolves.toBe(0);
      expect((await listOf(db, 'forms_uk'))!.version).toBe(before);
    }
    vi.restoreAllMocks(); vi.spyOn(dataSource(), 'bibleManifest').mockRejectedValue(new TypeError('Failed to fetch')); await expect(refreshTexts(db, now + 1e12)).resolves.toBe(0);
  });
  it('stopped between the file and its row = the old list; the folder cleared by the system = the app\'s own; a new app with another list = its own', async () => {
    const { db } = await freshDb(); await chapterOf(db, 'uk', 'Mt', 1);
    await folder.write('scripture/lists/forms_uk.0.json', '{"families":["недопис'); expect((await listOf(db, 'forms_uk'))!.list.families.length).toBeGreaterThan(4000);
    serve(live({ forms_uk: FORMS.version }), { forms_uk: FORMS.gz }); await refreshTexts(db, 1e12); expect((await listOf(db, 'forms_uk'))!.version).toBe(FORMS.version);
    await folder.clear(); useScriptureFiles(folder); expect((await listOf(db, 'forms_uk'))!.list.families.length).toBeGreaterThan(4000);
    await db.run('UPDATE cache SET json = REPLACE(json, ?, ?) WHERE key = ?', [MAN.data!.find((x) => x.key === 'forms_uk')!.version, 'an older app', 'bible:list:forms_uk']);
    expect((await listOf(db, 'forms_uk'))!.version).toBe(MAN.data!.find((x) => x.key === 'forms_uk')!.version);
  });
  it('the next search uses the renewed list', async () => {
    const { db } = await freshDb(); const n = async () => (await searchScripture(db, 'uk', 'любов', null)).r.tier1.length;
    const a = await n(); serve(live({ forms_uk: FORMS.version }), { forms_uk: FORMS.gz }); await refreshTexts(db, 1e12);
    const b = await n(); expect(a).toBeGreaterThan(b); expect(b).toBeGreaterThan(0);
  });
});
