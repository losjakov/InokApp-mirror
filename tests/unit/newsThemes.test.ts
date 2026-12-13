import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { freshDb, serveFixtures } from './helpers';
import { articlesQuery, dataSource, newsFacetsQuery } from '@/data/source';
import { linkTarget } from '@/data/links/router';
import { linkRoute } from '@/app/linkRoute';
import { byTheme, fetchIndex, itemThemes, keptThemes } from '@/data/repo/tagIndex';
import { fetchQuery, ofTheme, parseArticles } from '@/data/repo/articles';
import type { NewsTheme } from '@/data/api/types';

// R-79 (cloud_49 T5, A-213 ... A-215): the news themes Події · Випробування · Люди
afterEach(() => { vi.restoreAllMocks(); });
const multi = JSON.parse(readFileSync('fixtures/tags_multi.json', 'utf8'));
const THEMES: NewsTheme[] = multi.index['uk|'].themes;

describe('R-79 news themes', () => {
  beforeEach(() => { serveFixtures(); });
  it('the fixtures carry the live answer: three themes in the site order, each news tag of the index with its theme', () => {
    expect(THEMES.map((x) => x.code)).toEqual(['events', 'challenges', 'people']);
    expect(THEMES.map((x) => x.name)).toEqual(['Події', 'Випробування', 'Люди']);
    expect(multi.index['ru|name'].themes[0].site_url).toBe('https://inok.info/articles/news/theme/events/?lang=ru');
    const news = multi.index['uk|'].items.filter((x: { kind: string }) => x.kind === 'news');
    expect(news.every((x: { theme?: string }) => ['events', 'challenges', 'people'].includes(x.theme ?? ''))).toBe(true);
  });
  it('the index answer keeps its themes per language (offline = the kept ones); an answer without themes keeps the last', async () => {
    const { db } = await freshDb();
    expect(await keptThemes(db, 'uk')).toBeNull();
    await fetchIndex(db, 'uk', false);
    expect((await keptThemes(db, 'uk'))?.map((x) => x.count)).toEqual(THEMES.map((x) => x.count));
    vi.spyOn(dataSource(), 'tagIndex').mockResolvedValue({ items: [] });
    await fetchIndex(db, 'uk', false);
    expect((await keptThemes(db, 'uk'))?.length, 'an old server without `themes`').toBe(3);
  });
  it('A-215: grouped in the site order, each group keeps the given order; no theme = the last group without a heading', () => {
    const items = [{ id: 1, theme: 'people' }, { id: 2, theme: 'events' }, { id: 3, theme: null }, { id: 4, theme: 'people' }, { id: 5, theme: 'events' }];
    expect(byTheme(items, THEMES).map((g) => [g.theme?.code ?? null, g.items.map((x) => x.id)])).toEqual([['events', [2, 5]], ['people', [1, 4]], [null, [3]]]);
    expect(byTheme(items, null).map((g) => g.theme), 'themes never received = one plain group').toEqual([null]);
  });
  it('A-214: an item\'s themes = its tags\' themes, site order, each once', () => {
    expect(itemThemes([{ theme: 'people' }, { theme: 'challenges' }, { theme: 'people' }, {}], THEMES).map((x) => x.code)).toEqual(['challenges', 'people']);
    expect(itemThemes([{ theme: 'people' }], null)).toEqual([]);
  });
  it('the theme list request = `articles?...&kind=news&theme=` (with the place filters); offline = the kept items carrying the theme', async () => {
    expect(articlesQuery('uk', null, { kind: 'news', theme: 'challenges', epa: 27 })).toBe('articles?lang=uk&kind=news&limit=30&theme=challenges&epa=27');
    const { db } = await freshDb();
    const spy = vi.spyOn(dataSource(), 'articles');
    await fetchQuery(db, 'uk', 'news', '', 'published', null, undefined, { epa: null, mon: null }, 'people');
    expect(spy.mock.calls[0][2]).toMatchObject({ kind: 'news', theme: 'people' });
    const feed = parseArticles(JSON.parse(readFileSync('fixtures/articles.json', 'utf8'))).items;
    const kept = ofTheme(feed, 'challenges');
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((a) => a.tags?.some((t) => t.theme === 'challenges'))).toBe(true);
    expect(ofTheme(feed, null)).toBe(feed);
  });
  it('the facets of a theme: `news/facets?theme=`', () => {
    expect(newsFacetsQuery('uk', { theme: 'people', epa: 27 })).toBe('news/facets?lang=uk&theme=people&epa=27');
    expect(newsFacetsQuery('ru', { epa: null, mon: 5 }), 'without a theme = byte for byte 1.0.21').toBe('news/facets?lang=ru&mon=5');
  });
  it('a site theme page `/articles/news/theme/<code>/` = «Новини» with the theme chip (a list entry)', async () => {
    expect(linkTarget('https://inok.info/articles/news/theme/challenges/?lang=ru')).toEqual({ kind: 'theme', code: 'challenges' });
    expect(linkTarget('https://inok.info/ru/articles/news/theme/people')).toEqual({ kind: 'theme', code: 'people' });
    const { db } = await freshDb();
    expect(await linkRoute(db, 'https://inok.info/articles/news/theme/events/', () => 7)).toEqual({ to: '/articles', entry: { reset: 7, kind: 'news', theme: 'events' } });
  });
});
