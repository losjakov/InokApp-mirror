import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { freshDb, serveFixtures } from './helpers';
import { dataSource, articlesQuery } from '@/data/source';
import { linkTarget } from '@/data/links/router';
import { linkRoute, tagPath, CHRONICLE_PATH, CONTACTS_PATH } from '@/app/linkRoute';
import { fetchTag, savedTagged, tagIdOf, tagPage, tagRefs } from '@/data/repo/tags';
import { parseArticles, storeArticles } from '@/data/repo/articles';
import { relatedRoute } from '@/pages/TagPage';

// R-66 / R-69 (cloud_47, T5): tags
const feed = () => parseArticles(JSON.parse(readFileSync('fixtures/articles.json', 'utf8'))).items;
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('tag links and routes', () => {
  beforeEach(() => { serveFixtures(); });
  it('a site tag page names the tag by kind + slug (any language prefix / ?lang=); the chronicle page names the app\'s screen', () => {
    expect(linkTarget('https://inok.info/articles/publications/tag/interviews/')).toEqual({ kind: 'tag', of: 'publication', slug: 'interviews' });
    expect(linkTarget('https://inok.info/ru/articles/news/tag/court-cases/?lang=ru')).toEqual({ kind: 'tag', of: 'news', slug: 'court-cases' });
    expect(linkTarget('/articles/video/tag/documentaries')).toEqual({ kind: 'tag', of: 'video', slug: 'documentaries' });
    expect(linkTarget('https://inok.info/articles/news/chronicle/?sort=desc')).toEqual({ kind: 'chronicle' });
    expect(linkTarget('https://inok.info/articles/news/tag/')).toBeNull();
  });
  it('a KNOWN slug (a saved item carries it) -> the tag screen by id; unknown -> null (the browser); never a slug to the API', async () => {
    const { db } = await freshDb();
    await storeArticles(db, 'uk', feed());
    expect(await linkRoute(db, 'https://inok.info/articles/publications/tag/interviews/')).toEqual({ to: tagPath(2922) });
    expect(await linkRoute(db, 'https://inok.info/articles/news/tag/interviews/'), 'the same slug in another kind = unknown').toBeNull();
    expect(await linkRoute(db, 'https://inok.info/articles/publications/tag/no-such-tag/')).toBeNull();
    expect(await linkRoute(db, 'https://inok.info/articles/news/chronicle/')).toEqual({ to: CHRONICLE_PATH });
  });
  it('a slug learnt from a kept tag answer\'s «Пов\'язані теми» (no saved item carries it)', async () => {
    const { db } = await freshDb();
    await fetchTag(db, 2947, 'uk');
    expect(await tagIdOf(db, 'news', 'criminal-cases')).toBe(2949);
  });
  it('the list asks `articles?tag=<id>` (no kind, no monastery); the related specials go to the app\'s screens', async () => {
    expect(articlesQuery('uk', null, { tag: 2922, limit: 30 })).toBe('articles?lang=uk&limit=30&tag=2922');
    expect(articlesQuery('uk', 'c', { tag: 2922, sort: 'rating', limit: 30 })).toBe('articles?lang=uk&limit=30&since=c&sort=rating&tag=2922');
    const { db } = await freshDb();
    const asked = vi.spyOn(dataSource(), 'articles');
    const p = await tagPage(db, 'uk', 2922, 'published', null);
    expect(asked.mock.calls[0][2]).toEqual({ tag: 2922 });
    expect(p.items.map((a) => a.id)).toEqual([2869, 1806, 1834, 1835]);
    expect(relatedRoute({ type: 'special', key: 'chronicle', name: 'Літопис' })).toBe(CHRONICLE_PATH);
    expect(relatedRoute({ type: 'special', key: 'catalogue', name: 'x' })).toBe('/monasteries');
    expect(relatedRoute({ type: 'special', key: 'live', name: 'x' })).toBe('/streams');
    expect(relatedRoute({ type: 'tag', id: 2949, slug: 'x', kind: 'news', name: 'x' })).toBe(tagPath(2949));
    expect(relatedRoute({ type: 'special', key: 'unknown', name: 'x' })).toBeNull();
  });
  it('offline: the saved items that carry the tag; the kept head per id + language', async () => {
    const { db } = await freshDb();
    await storeArticles(db, 'uk', feed());
    expect((await savedTagged(db, 'uk', 2922)).map((a) => a.id)).toEqual([2869]);
    const t = await fetchTag(db, 2922, 'uk');
    vi.stubGlobal('fetch', async () => { throw new TypeError('offline'); });
    expect(await fetchTag(db, 2922, 'uk')).toEqual(t);
    await expect(fetchTag(db, 2922, 'ru')).rejects.toThrow();
  });
  it('the item\'s tags read defensively (absent in a 1.0.19 copy = none)', () => {
    expect(tagRefs({})).toEqual([]);
    expect(tagRefs({ tags: [{ id: 1, slug: 'a', name: 'A' }, null as never, { id: 'x', slug: 'b', name: 'B' } as never] })).toEqual([{ id: 1, slug: 'a', name: 'A' }]);
  });
});

// T13 (cloud_47, 602 (2)): the site's «Про Комісію» and its contacts = the app's commission screen (at «Контакти»)
describe('about links', () => {
  it('/about/ -> «Про Комісію»; /about/contacts/ (any language) -> the same screen at «Контакти»; rightsholders stays the browser', async () => {
    serveFixtures();
    const { db } = await freshDb();
    expect(linkTarget('https://inok.info/about/')).toEqual({ kind: 'about', contacts: false });
    expect(await linkRoute(db, 'https://inok.info/ru/about/contacts/?lang=ru')).toEqual({ to: CONTACTS_PATH });
    expect(await linkRoute(db, 'https://inok.info/about/')).toEqual({ to: '/more/commission' });
    expect(linkTarget('https://inok.info/about/rightsholders/')).toBeNull();
    expect(CONTACTS_PATH).toBe('/more/commission?at=contacts');
  });
});
