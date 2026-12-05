import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { freshDb, serveFixtures } from './helpers';
import { dataSource, articlesQuery, tagFacetsQuery } from '@/data/source';
import { customPeriod, inPeriod, kyivDay, periodFromQuery, periodQuery, quickPeriod, yearPeriod } from '@/data/period';
import { chipCount, chipState, chronicleSummary, fetchFacets, fetchIndex, keptIndex, kindOfChoice, savedTaggedAll, shareOf, taggedPage, TAGS_MAX, TAGS_NEW_BADGE, byName } from '@/data/repo/tagIndex';
import { storeArticles } from '@/data/repo/articles';
import type { Article, TagFacets, TagIndexItem } from '@/data/api/types';

// R-77 (cloud_48, T4 / T5, A-193 / A-201): the «Теги» picker + result; fixtures/tags_multi.json = the live answers of 05.12.2026
const multi = JSON.parse(readFileSync('fixtures/tags_multi.json', 'utf8')) as { index: Record<string, { items: TagIndexItem[] }>; facets: Record<string, TagFacets>; lists: Record<string, { items: Article[] }> };
const idx = multi.index['uk|'].items;
const tag = (id: number) => idx.find((t) => t.id === id)!;
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('the Kyiv day and the period (THE rule of the server)', () => {
  it('item 1800 `2022-10-14T21:00:00Z` belongs to the Kyiv day 2022-10-15 (UTC would say the 14th)', () => {
    expect(kyivDay('2022-10-14T21:00:00Z')).toBe('2022-10-15');
    expect(kyivDay('2022-10-14T20:59:59Z')).toBe('2022-10-14');
    expect(kyivDay('2026-01-03T12:08:00Z')).toBe('2026-01-03');
    expect(inPeriod('2022-10-14T21:00:00Z', { start: '2022-10-15', end: '2022-10-15' })).toBe(true);
    expect(inPeriod('2022-10-14T21:00:00Z', { start: '2022-10-14', end: '2022-10-14' })).toBe(false);
  });
  it('quick periods in Kyiv days: 30 days = today-29 ... today; 12 months = today - 12 months + 1 day ... today; a year; own range', () => {
    const now = new Date('2026-12-04T22:30:00Z'); // already 05.12 in Kyiv
    expect(quickPeriod('days30', now)).toEqual({ key: 'days30', start: '2026-11-06', end: '2026-12-05' });
    expect(quickPeriod('months12', now)).toEqual({ key: 'months12', start: '2025-12-06', end: '2026-12-05' });
    expect(quickPeriod('months12', new Date('2024-02-29T10:00:00Z')).start).toBe('2023-03-01');
    expect(quickPeriod('all', now)).toEqual({ key: 'all', start: null, end: null });
    expect(yearPeriod(2021)).toEqual({ key: 'year', year: 2021, start: '2021-01-01', end: '2021-12-31' });
    expect(customPeriod('2026-03-31', '2026-01-01')).toEqual({ key: 'custom', start: '2026-01-01', end: '2026-03-31' });
    expect(customPeriod('', '')).toEqual({ key: 'all', start: null, end: null });
  });
  it('the period rides in the URL and back', () => {
    for (const p of [yearPeriod(2021), customPeriod('2026-01-01', '2026-03-31'), quickPeriod('days30', new Date('2026-12-05T10:00:00Z'))])
      expect(periodFromQuery(new URLSearchParams(periodQuery(p).slice(1)))).toEqual(p);
    expect(periodQuery(quickPeriod('all'))).toBe('');
    expect(periodFromQuery(new URLSearchParams('start=bad'))).toEqual({ key: 'all', start: null, end: null });
  });
});

describe('the queries (R-77)', () => {
  it('`articles?tags=` with the period; `tags/facets` with the choice and the period', () => {
    expect(articlesQuery('uk', null, { tags: [2927, 2922], limit: 30 })).toBe('articles?lang=uk&limit=30&tags=2927,2922');
    expect(articlesQuery('uk', 'c', { tags: [2927, 2922], start: '2021-01-01', end: '2021-12-31', sort: 'rating', limit: 30 }))
      .toBe('articles?lang=uk&limit=30&since=c&sort=rating&tags=2927,2922&start=2021-01-01&end=2021-12-31');
    expect(articlesQuery('uk', null, { limit: 30 }), 'the feed stays byte for byte').toBe('articles?lang=uk&limit=30');
    expect(tagFacetsQuery('uk', [2927])).toBe('tags/facets?lang=uk&tags=2927');
    expect(tagFacetsQuery('en', [2927, 2922], '2022-10-15', null)).toBe('tags/facets?lang=en&tags=2927,2922&start=2022-10-15');
  });
  it('the result list: 2927 + 2922 = 13 in the server\'s order; 2021 = 4; the Kyiv day 2022-10-15 = item 1800; two kinds = 400', async () => {
    serveFixtures();
    const { db } = await freshDb();
    const all: number[] = [];
    let p = await taggedPage(db, 'uk', [2927, 2922], { start: null, end: null }, 'published', null);
    all.push(...p.items.map((a) => a.id));
    while (p.next) { p = await taggedPage(db, 'uk', [2927, 2922], { start: null, end: null }, 'published', p.next); all.push(...p.items.map((a) => a.id)); }
    expect(all).toEqual(multi.lists['2927,2922|uk'].items.map((a) => a.id));
    expect(all).toHaveLength(13);
    const y = await taggedPage(db, 'uk', [2927, 2922], yearPeriod(2021), 'published', null);
    expect(y.items.map((a) => a.id)).toEqual([2904, 3627, 1802, 1679]);
    expect((await taggedPage(db, 'uk', [2927, 2922], { start: '2022-10-15', end: '2022-10-15' }, 'published', null)).items.map((a) => a.id)).toEqual([1800]);
    await expect(taggedPage(db, 'uk', [2927, 2963], { start: null, end: null }, 'published', null)).rejects.toMatchObject({ status: 400 });
  });
  it('facets: one request per choice (the period in it); 2021 = 4; not recorded = an error (the screen: nothing greyed)', async () => {
    serveFixtures();
    const asked = vi.spyOn(dataSource(), 'tagFacets');
    expect((await fetchFacets('uk', [2927])).count).toBe(23);
    expect((await fetchFacets('uk', [2927, 2922])).count).toBe(13);
    expect((await fetchFacets('uk', [2927, 2922], yearPeriod(2021))).count).toBe(4);
    expect((await fetchFacets('uk', [2927, 2922], { start: '2026-01-01', end: null })).count, 'computed from the recorded list').toBe(2);
    expect(asked).toHaveBeenCalledTimes(4);
    await expect(fetchFacets('uk', [2930])).rejects.toBeTruthy();
  });
});

describe('the picker rule of several tags (A-193 (3), A-201 (1))', () => {
  const f2927 = multi.facets['uk|2927||'], fPair = multi.facets['uk|2927,2922||'];
  it('nothing chosen: every chip free; the first chosen chip fixes the section - the other sections\' chips are «other»', () => {
    expect(idx.every((t) => chipState(t, [], null) === 'free')).toBe(true);
    const chosen = [tag(2927)];
    expect(idx.filter((t) => t.kind !== 'publication').every((t) => chipState(t, chosen, f2927) === 'other')).toBe(true);
    expect(chipState(tag(2927), chosen, f2927)).toBe('chosen');
  });
  it('2927: the publication chips whose facet is 0 are «zero»; + 2922: the pair\'s 8 zeros; facets absent = nothing extra greyed', () => {
    const pubs = idx.filter((t) => t.kind === 'publication' && t.id !== 2927);
    expect(pubs.filter((t) => chipState(t, [tag(2927)], f2927) === 'zero').map((t) => t.id).sort()).toEqual(f2927.tags.filter((x) => x.count === 0).map((x) => x.id).sort());
    const pair = [tag(2927), tag(2922)];
    expect(pubs.filter((t) => chipState(t, pair, fPair) === 'zero')).toHaveLength(8);
    expect(pubs.filter((t) => t.id !== 2922).every((t) => chipState(t, pair, null) === 'free')).toBe(true);
    expect(chipCount(tag(2930), pair, fPair), 'the count the choice + that tag would give').toBe(6);
    expect(chipCount(tag(2922), pair, fPair), 'a chosen chip keeps its own index count').toBe(tag(2922).count);
    expect(chipCount(tag(2930), pair, null)).toBe(tag(2930).count);
  });
  it('at most 20 chosen: the rest of the section «cap»', () => {
    const many = Array.from({ length: TAGS_MAX }, (_, i) => ({ ...tag(2927), id: 90000 + i }));
    expect(chipState(tag(2922), many, null)).toBe('cap');
    expect(TAGS_MAX).toBe(20);
  });
  it('«Поділитися»: one tag = its page; several = only the facets\' `site_url` (R-78), else none', () => {
    expect(shareOf([2927], 'https://inok.info/articles/publications/tag/monastic-life/', fPair)).toBe('https://inok.info/articles/publications/tag/monastic-life/');
    expect(shareOf([2927, 2922], 'https://inok.info/x/', fPair), 'R-78 absent today').toBeNull();
    expect(shareOf([2927, 2922], null, { ...fPair, site_url: 'https://inok.info/articles/publications/tags/2927-2922/' })).toBe('https://inok.info/articles/publications/tags/2927-2922/');
    expect(shareOf([], 'x', null)).toBeNull();
  });
  it('the kind of a choice; the «НОВЕ» badge is ONE constant of this version', () => {
    expect(kindOfChoice([tag(2963)])).toBe('news');
    expect(kindOfChoice([])).toBe('publication');
    expect(TAGS_NEW_BADGE).toBe(true);
  });
});

describe('kept answers and offline (A-193 (5), A-130)', () => {
  it('the index is kept per language and order; «А–Я» offline = the language\'s alphabet', async () => {
    serveFixtures();
    const { db } = await freshDb();
    expect(await keptIndex(db, 'uk', false)).toBeNull();
    const uk = await fetchIndex(db, 'uk', false);
    expect(uk).toHaveLength(57);
    expect(await keptIndex(db, 'uk', false)).toEqual(uk);
    expect(await keptIndex(db, 'uk', true)).toBeNull();
    expect((await fetchIndex(db, 'ru', false)).find((t) => t.id === 2927)?.name).toBe('Монашеская жизнь');
    expect(byName(uk, 'uk').map((t) => t.name).slice(0, 2)).toEqual([...uk].map((t) => t.name).sort((a, b) => a.localeCompare(b, 'uk')).slice(0, 2));
  });
  it('offline result: the saved items with ALL the ids inside the period (Kyiv day), newest first', async () => {
    const { db } = await freshDb();
    await storeArticles(db, 'uk', multi.lists['2927|uk'].items.slice(0, 23));
    const both = (await savedTaggedAll(db, 'uk', [2927, 2922])).map((a) => a.id);
    expect(both).toEqual(multi.lists['2927,2922|uk'].items.map((a) => a.id).filter((id) => both.includes(id)));
    expect(both.length).toBeGreaterThan(0);
    expect((await savedTaggedAll(db, 'uk', [2927, 2922], { start: '2022-10-15', end: '2022-10-15' })).map((a) => a.id)).toEqual([1800]);
  });
  it('chronicle/summary kept; offline = the last value; never received = null', async () => {
    serveFixtures();
    const { db } = await freshDb();
    expect(await chronicleSummary(db, 'uk', false)).toBeNull();
    expect(await chronicleSummary(db, 'uk')).toEqual({ year: 2026, count: 252, last_date: '2026-12-04' });
    vi.stubGlobal('fetch', async () => { throw new TypeError('offline'); });
    expect((await chronicleSummary(db, 'uk'))?.count).toBe(252);
  });
});
