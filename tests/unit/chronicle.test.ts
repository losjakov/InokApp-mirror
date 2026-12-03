import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freshDb, serveFixtures } from './helpers';
import { dataSource } from '@/data/source';
import { CHRONICLE_DEFAULT, FILE_TYPES, chronicleQs, fileName, fileUrl, inOrder, monthsOf, readChronicle } from '@/data/repo/chronicle';
import { _setFileSink, shareFile, CACHE_DIR } from '@/native/fileShare';
import { monthChip, monthTitle } from '@/pages/Chronicle';

// R-72 (cloud_47, T10): «Літопис випробувань»
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); _setFileSink(null); });
describe('R-72 chronicle', () => {
  beforeEach(() => { serveFixtures(); });
  it('THE request: the page\'s own keys, NEWEST first (sort=desc), the hidden kinds in one order', () => {
    expect(chronicleQs('uk', CHRONICLE_DEFAULT)).toBe('chronicle?lang=uk&sort=desc');
    expect(chronicleQs('ru', { ...CHRONICLE_DEFAULT, year: 2025, hide: [2948, 2947], epa: 27, mon: 819 })).toBe('chronicle?lang=ru&year=2025&hide=2947,2948&sort=desc&epa=27&mon=819');
    expect(chronicleQs('en', { ...CHRONICLE_DEFAULT, start: '2026-09-01', end: '2026-11-30', sort: 'asc' })).toBe('chronicle?lang=en&start=2026-09-01&end=2026-11-30&sort=asc');
  });
  it('the live 2026 answer newest first; asc on request; a kind off; a period + an eparchy; a refused period = bad + the year', async () => {
    const { db } = await freshDb();
    const d = (await readChronicle(db, 'uk', CHRONICLE_DEFAULT)).data;
    expect([d.total, d.sort, d.entries[0].date, d.years]).toEqual([250, 'desc', '2026-11-30', [2026, 2025, 2024]]);
    expect((await readChronicle(db, 'uk', { ...CHRONICLE_DEFAULT, sort: 'asc' })).data.entries[0].date < '2026-02-01').toBe(true);
    const h = (await readChronicle(db, 'uk', { ...CHRONICLE_DEFAULT, hide: [2947, 2948] })).data;
    expect([h.total, h.kinds.find((k) => k.id === 2947)?.on]).toEqual([247, false]);
    const p = (await readChronicle(db, 'uk', { ...CHRONICLE_DEFAULT, start: '2026-09-01', end: '2026-11-30', epa: 27 })).data;
    expect([p.total, p.period]).toEqual([32, { from: '2026-09-01', to: '2026-11-30' }]);
    expect((await readChronicle(db, 'uk', { ...CHRONICLE_DEFAULT, start: '2026-11-30', end: '2026-09-01' })).data.bad).toBe(true);
  });
  it('offline: the kept answer of that query; another query = the kept year turned to the asked order; nothing kept = the failure', async () => {
    const { db } = await freshDb();
    const on = (await readChronicle(db, 'uk', CHRONICLE_DEFAULT)).data;
    vi.stubGlobal('fetch', async () => { throw new TypeError('offline'); });
    expect(await readChronicle(db, 'uk', CHRONICLE_DEFAULT)).toEqual({ data: on, offline: true });
    const asc = await readChronicle(db, 'uk', { ...CHRONICLE_DEFAULT, sort: 'asc' });
    expect([asc.offline, asc.data.entries[0]]).toEqual([true, on.entries[on.entries.length - 1]]);
    await expect(readChronicle(db, 'ru', CHRONICLE_DEFAULT)).rejects.toThrow();
    expect(inOrder(on, 'desc')).toBe(on);
  });
  it('months in the entries\' order with their entries; the names in the language', () => {
    const m = monthsOf([{ date: '2026-11-30', item_id: 1, lead: '' }, { date: '2026-11-02', item_id: 2, lead: '' }, { date: '2026-10-31', item_id: 3, lead: '' }]);
    expect(m.map((x) => [x.key, x.entries.length])).toEqual([['2026-11', 2], ['2026-10', 1]]);
    expect(monthTitle('2026-11', 'uk')).toBe('Листопад 2026');
    expect(monthTitle('2026-11', 'en')).toBe('November 2026');
    expect(monthChip('2026-11', 'uk')).toMatch(/^Лист/);
  });
  it('the file: the site\'s own export_url + export=pdf|docx (+ links=0); written ONLY into the app\'s cache folder, then the share sheet', async () => {
    const c = { export_url: 'https://inok.info/articles/news/chronicle/?sort=desc', period: { from: '2026-01-01', to: '2026-12-03' } };
    expect(fileUrl(c, 'pdf', true)).toBe('https://inok.info/articles/news/chronicle/?sort=desc&export=pdf');
    expect(fileUrl(c, 'docx', false)).toBe('https://inok.info/articles/news/chronicle/?sort=desc&export=docx&links=0');
    expect(fileName(c, 'docx')).toBe('litopys_2026-01-01_2026-12-03.docx');
    expect(FILE_TYPES.pdf).toBe('application/pdf');
    const got: unknown[] = [];
    _setFileSink(async (o) => { got.push(o); return 'shared'; });
    await shareFile({ bytes: new Uint8Array([37, 80, 68, 70]), name: 'x.pdf', mime: FILE_TYPES.pdf, title: 'Літопис' });
    expect(got).toEqual([{ bytes: new Uint8Array([37, 80, 68, 70]), name: 'x.pdf', mime: 'application/pdf', title: 'Літопис' }]);
    expect(CACHE_DIR).toBe('shared');
    const src = (await import('node:fs')).readFileSync('src/native/fileShare.ts', 'utf8');
    expect(src).toMatch(/directory: Directory\.Cache/);
    expect(src).not.toMatch(/Directory\.(Documents|ExternalStorage|External)\b/);
  });
  it('the request goes as the site answers it (one GET; facets by the other place)', async () => {
    const spy = vi.spyOn(dataSource(), 'chronicle');
    const { db } = await freshDb();
    await readChronicle(db, 'uk', { ...CHRONICLE_DEFAULT, epa: 27 });
    expect(spy.mock.calls[0][0]).toBe('chronicle?lang=uk&sort=desc&epa=27');
  });
});
