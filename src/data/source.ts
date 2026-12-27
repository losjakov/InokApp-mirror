import { ApiError, apiBytes, apiJson, MIRROR_BASE, readJson, type FetchOptions } from './api/client';
import { decodeExport, manifestFile } from './api/exportLoader';
import type { BibleManifest, ChapterAnswer, ListKey, Pack, TextKey } from './bible/types';
import { ungzip } from 'pako';
import type { AppConfig, Article, CalDay, CalMonth, CalYear, ArticlesPage, TagFacets, TagIndexItem, TagInfo, NewsTheme, Comment, Comments, Directory, LiveStatus, Manifest, MonasteryPhotos, RatingAnswer, ReportAnswer, ViewsAnswer, VoteAnswer, VoteValue } from './api/types';
import type { Lang } from '@/i18n';
import { isNative } from '@/native/platform';
import { sortArticles, type ArticleSort } from '@/data/repo/articleOrder';
import type { Chronicle, PlaceFacet } from '@/data/repo/chronicle';
import { inPeriod } from '@/data/period';

/** Contract §3: what every cast carries beside its own fields - Android's Play Integrity token, or iOS's App Attest fields (R-53). */
export type CastBody = { install_id: string; integrity_token?: string; platform?: 'ios'; key_id?: string; assertion?: string };
/** R-71: the comment write's own fields (the text and the name trimmed; `parent` = an approved top-level comment) */
export type CommentBody = { text: string; name: string; parent?: number; lang: Lang; app_version: string; platform?: 'android' | 'ios' };
/** R-70: the rating write's own fields */
export type RateBody = { op?: 'change' | 'remove'; value?: number; reason?: string; lang?: Lang; app_version: string };

/**
 * Where the data comes from. Native builds talk to the live API (contract §2–§3). The browser build (Playwright
 * screens, `npm run dev`) reads fixtures/ served by vite (no CORS, no network, reproducible). Override with
 * VITE_DATA=live|fixtures.
 */
export type DataSource = {
  manifest(): Promise<Manifest>;
  directory(m: Manifest): Promise<Directory>;
  /** A-144: the same pair from the GitHub mirror (the site failed); the gz checked against the MIRROR's manifest */
  mirrorManifest(): Promise<Manifest>;
  mirrorDirectory(m: Manifest): Promise<Directory>;
  /** A-144: the pair the release build put INTO the app (`public/bundled/`, scripts/bundle_export.mjs); null = this build carries none */
  bundled(): Promise<{ man: Manifest; dir: Directory } | null>;
  config(): Promise<AppConfig>;
  /** A-162 (2): the small settings file (contract § «ui-config», PLANNED - 404 until the site's ruling); the raw JSON, checked by uiConfig.ts */
  uiConfig(): Promise<unknown>;
  liveStatus(): Promise<LiveStatus>;
  /** the feed (no filter), a card's block (R-17: monastery + kind, 5 per page); R-44: `q` / `sort`; `signal` cancels it (A-97) */
  articles(lang: Lang, since?: string | null, f?: ArticleFilter, signal?: AbortSignal): Promise<ArticlesPage>;
  /** R-35 (A-51): ONE item by id in that language - the feed's own bytes; 404 = not shown */
  article(id: number, lang: Lang): Promise<Article>;
  /** R-27: with the install id the answer carries this install's vote on every comment and reply; R-55 `ranked`: by likes minus
   *  dislikes (a tie: the newer first), 5 top-level comments a page from `since` (null = the first page) */
  comments(id: number, installId: string, ranked?: { since: string | null }): Promise<Comments>;
  /** R-70 (cloud_47): `op` absent = a cast (old builds' body); `change` + value / `remove` act on the install's OWN rating; `app_version` in
   *  every body from 1.0.20; `reason` (+ `lang`) with a cast or a change to 1 or 2. 409 (`already` / `none`) answers with its body. */
  rate(id: number, body: RateBody & CastBody): Promise<RatingAnswer>;
  /** R-72 (cloud_47): «Літопис випробувань» - `qs` = THE request (chronicle.ts `chronicleQs`) */
  chronicle(qs: string): Promise<Chronicle>;
  /** R-73 (cloud_47): the news place facets (the counts under the OTHER place filter) */
  newsFacets(lang: Lang, f: { epa?: number | null; mon?: number | null; theme?: string | null }): Promise<{ eparchies: PlaceFacet[]; monasteries: PlaceFacet[] }>;
  /** R-69 (cloud_47): the tag page's head; 404 = an unknown / inactive tag */
  tag(id: number, lang: Lang): Promise<TagInfo>;
  /** R-77 (cloud_48): the tag index of a language (default order = count descending; `name` = the language's alphabet) */
  /** R-81 (cloud_49 T9): a file the build put INTO the app (scripts/bundle_bible.mjs): the manifest (JSON text) or a pack (gz bytes) */
  bibleBundled(name: 'manifest' | TextKey | 'intro' | ListKey): Promise<Uint8Array>;
  /** R-81: the live manifest (asked at most once per 6 h), one chapter (a correction), a whole pack (more than 40 changed chapters) */
  bibleManifest(): Promise<BibleManifest>;
  bibleChapter(text: TextKey, book: string, ch: number): Promise<ChapterAnswer>;
  biblePack(text: TextKey | 'intro' | ListKey): Promise<Uint8Array>;
  tagIndex(lang: Lang, byName: boolean): Promise<{ items: TagIndexItem[]; themes?: NewsTheme[] }>;
  /** R-77: the counts of a choice (THE query: `tagFacetsQuery`); `signal` = the previous one aborted */
  tagFacets(qs: string, signal?: AbortSignal): Promise<TagFacets>;
  /** R-71 (cloud_47): ONE comment to the site's moderation - 202 `{ok, status:'pending'}`; nothing is shown before an administrator approves it */
  comment(id: number, body: CommentBody & CastBody): Promise<{ ok: boolean; status?: string }>;
  /** R-70: the install's own value as the server knows it (0 = none), no-store */
  myRating(id: number, installId: string): Promise<RatingAnswer>;
  /** R-27: a comment's like / dislike — the DESIRED state (`none` withdraws) */
  vote(id: number, cid: number, body: { value: VoteValue } & CastBody): Promise<VoteAnswer>;
  /** R-32 (A-49): ONE comment to the site's moderation */
  report(id: number, cid: number, body: CastBody): Promise<ReportAnswer>;
  /** R-80 (cloud_49 T6): a calendar day / month / year - `qs` = THE request (`calendarQs`); 404 outside the stored range */
  calendar<T extends CalDay | CalMonth | CalYear>(qs: string): Promise<T>;
  /** R-38 (A-65): the page's eye - `articles/<id>/views` | `monasteries/<code>/views` | `calendar/<date>/views` (no-store) */
  views(path: string): Promise<ViewsAnswer>;
  /** R-38: ONE view of that page (202, the same whether counted or not) */
  view(path: string, body: { token: string } & CastBody): Promise<ReportAnswer>;
  /** R-53 step 1: a one-use challenge for THIS install's App Attest registration (300 s) */
  attestChallenge(body: { platform: 'ios'; install_id: string }): Promise<{ challenge: string; expires_in: number }>;
  /** R-53 step 3: the attested key becomes the install's key (200 `{ ok: true }`) */
  attestKey(body: { platform: 'ios'; install_id: string; key_id: string; attestation: string; challenge: string }): Promise<ReportAnswer>;
  /** R-49 (A-109): a card's gallery, asked on a tap only (online); 404 = unknown / inactive card */
  monasteryPhotos(code: number): Promise<MonasteryPhotos>;
  /** R-54 (A-130): «Читайте також» / «Дивіться також» - items of the opened item's kind (3; news 4 of the last 30 days), the feed's bytes */
  related(id: number, lang: Lang, withSimilar?: boolean): Promise<{ items: Article[] }>;
  /** R-74 (cloud_47): «Схожі матеріали» - up to 3 items of the item's own kind (an empty list = no block), `max-age=3600` */
  similar(id: number, lang: Lang): Promise<{ items: Article[] }>;
};

export type ArticleKind = 'publication' | 'video' | 'news';
export const ARTICLE_KINDS: ArticleKind[] = ['publication', 'video', 'news'];
/** R-17: a card's block (monastery + kind, 5 per page); R-19: a section list (kind alone = /articles/<section>/, 30 per page); the feed = no kind.
 *  R-44: `q` (2..64 characters after trim) and `sort` on any of them. */
export interface ArticleFilter { monastery?: number; kind?: ArticleKind; limit?: number; q?: string; sort?: ArticleSort;
  /** R-69 (cloud_47): the tag page's list (never with `kind` / `monastery`: 400); R-73: the news place filters (element ids) */
  tag?: number; epa?: number; mon?: number;
  /** R-79 (cloud_49 T5): a news theme's list (kind news implied; with epa / mon; never with tag / tags) */
  theme?: string;
  /** R-77 (cloud_48): items carrying ALL these ids (ONE section - two sections answer 400); `start` / `end` = the Kyiv day, both included */
  tags?: number[]; start?: string | null; end?: string | null }
/** Contract §3: the ONE query string of `GET articles` (feed page 30; a card block 5 — R-17). Without q / sort = byte for byte 1.0.5's. */
export const articlesQuery = (lang: Lang, since?: string | null, f?: ArticleFilter): string =>
  `articles?lang=${lang}${f?.monastery != null ? `&monastery=${f.monastery}` : ''}${f?.kind ? `&kind=${f.kind}` : ''}&limit=${f?.limit ?? (f?.monastery != null ? RELATED_PAGE : ARTICLES_PAGE)}${since ? `&since=${encodeURIComponent(since)}` : ''}`
  + `${f?.q ? `&q=${encodeURIComponent(f.q)}` : ''}${f?.sort && f.sort !== 'published' ? `&sort=${f.sort}` : ''}`
  + `${f?.theme ? `&theme=${f.theme}` : ''}${f?.tag != null ? `&tag=${f.tag}` : ''}${f?.epa != null ? `&epa=${f.epa}` : ''}${f?.mon != null ? `&mon=${f.mon}` : ''}`
  + `${f?.tags?.length ? `&tags=${f.tags.join(',')}` : ''}${f?.start ? `&start=${f.start}` : ''}${f?.end ? `&end=${f.end}` : ''}`;
/** R-73 / R-79: THE query of `news/facets` (the place rows; + `theme` = that theme page's rows) */
export const newsFacetsQuery = (lang: Lang, f: { epa?: number | null; mon?: number | null; theme?: string | null }): string =>
  `news/facets?lang=${lang}${f.theme ? `&theme=${f.theme}` : ''}${f.epa != null ? `&epa=${f.epa}` : ''}${f.mon != null ? `&mon=${f.mon}` : ''}`;
/** R-77: THE query of `tags/facets` (no ids = every tag; the period optional) */
export const tagFacetsQuery = (lang: Lang, ids: number[], start?: string | null, end?: string | null): string =>
  `tags/facets?lang=${lang}${ids.length ? `&tags=${ids.join(',')}` : ''}${start ? `&start=${start}` : ''}${end ? `&end=${end}` : ''}`;

/** R-44's own fold since 27.12.2026 (T-1881): letters and digits only, other signs = one space; apostrophes, U+0301, U+00AD drop out */
const serverFold = (s: string): string => s.toLowerCase().replace(/['‘’ʼ`\u0301\u00ad]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** R-44 / R-48 in fixtures mode, as the server answers it: `q` in title / subtitle (case-insensitive), the order of `sort` (THE comparator of the
 *  app, `articleOrder`), every item with `created_at` (the fixture's published_at), `views` (fixtures/views.json) and `views_week`
 *  (views.json `__week`, absent = 0); pages of 4 by an index cursor,
 *  so «Показати більше» of a found list is exercised; a cursor of another list -> 400 as the server does. */
async function fixtureQuery(f: ArticleFilter, since: string | null | undefined, lang: Lang): Promise<ArticlesPage> {
  const key = `${f.kind ?? ''}|${f.q ?? ''}|${f.sort ?? ''}|${lang}|${f.limit ?? ''}`;
  const [all, video, views] = await Promise.all([fx<ArticlesPage>(`articles.json?q=${encodeURIComponent(f.q ?? '')}&sort=${f.sort ?? ''}`), fx<ArticlesPage>('articles_video.json'),
    fx<Record<string, number | null> & { __week?: Record<string, number> }>('views.json')]);
  const q = serverFold(f.q ?? '');
  // R-64 (A-179): C = the mean of ALL ratings of the rated items (the site: of the rated sections), 4 decimals; m = 5 - sent with every answer
  const rated = [...all.items, ...video.items].filter((a) => (a.rating?.count ?? 0) > 0);
  const n = rated.reduce((t, a) => t + a.rating!.count, 0);
  const prior = n ? { mean: Math.round((rated.reduce((t, a) => t + a.rating!.value * a.rating!.count, 0) / n) * 10000) / 10000, weight: 5 } : undefined;
  const items = sortArticles([...all.items, ...video.items].filter((a) => (!f.kind || a.kind === f.kind) && (!q || [a.title, a.subtitle ?? ''].some((s) => serverFold(s).includes(q))))
    .map((a) => ({ ...a, created_at: a.published_at, views: views?.[`articles/${a.id}/views`] ?? null, views_week: views?.__week?.[String(a.id)] ?? 0 })), f.sort ?? 'published', prior);
  const [ck, at] = since ? since.split('#') : [key, '0'];
  if (ck !== key) throw new ApiError(400, 'bad_request');
  const size = Math.min(f.limit ?? 4, 4); // a home block's `limit` 1 / 2 (A-128); else pages of 4
  const from = Number(at); const page = items.slice(from, from + size);
  return { items: page, next: from + size < items.length ? `${key}#${from + size}` : null, ...(prior ? { rating_prior: prior } : {}) };
}

/** R-69 in fixtures mode: the live list of 2922 (uk), else the pool's items that carry the tag; the order as THE comparator; pages of 4 */
async function fixtureTagList(f: ArticleFilter, since: string | null | undefined, lang: Lang): Promise<ArticlesPage> {
  const [file, all, video] = await Promise.all([fx<{ lists: Record<string, ArticlesPage> }>(`tags.json?list=${f.tag}&sort=${f.sort ?? ''}`), fx<ArticlesPage>('articles.json'), fx<ArticlesPage>('articles_video.json')]);
  const base = file.lists[`${f.tag}|${lang}`]?.items ?? [...all.items, ...video.items].filter((a) => a.tags?.some((t) => t.id === f.tag));
  const items = sortArticles(base, f.sort ?? 'published');
  const from = Number(since ?? 0), size = Math.min(f.limit ?? 4, 4);
  return { items: items.slice(from, from + size), next: from + size < items.length ? String(from + size) : null };
}

/** R-77 in fixtures mode (fixtures/tags_multi.json = the live answers of 05.12.2026): the recorded list of the choice, else the pool's items
 *  carrying ALL the ids; the period by THE Kyiv day rule; the order as THE comparator; pages of 4; tags of two kinds -> 400 as the server */
type TagsMulti = { index: Record<string, { items: TagIndexItem[]; themes?: NewsTheme[] }>; facets: Record<string, TagFacets>; lists: Record<string, ArticlesPage> };
const tagsMulti = (q: string) => fx<TagsMulti>(`tags_multi.json?${q}`);
async function fixtureTagsList(f: ArticleFilter, since: string | null | undefined, lang: Lang): Promise<ArticlesPage> {
  const ids = f.tags ?? [];
  const [file, all, video] = await Promise.all([tagsMulti(`list=${ids.join(',')}&sort=${f.sort ?? ''}&start=${f.start ?? ''}&end=${f.end ?? ''}`), fx<ArticlesPage>('articles.json'), fx<ArticlesPage>('articles_video.json')]);
  const kinds = new Set(ids.map((id) => file.index[`${lang}|`]?.items.find((t) => t.id === id)?.kind).filter(Boolean));
  if (kinds.size > 1) throw new ApiError(400, 'bad_request');
  const base = file.lists[`${ids.join(',')}|${lang}`]?.items ?? [...all.items, ...video.items].filter((a) => ids.every((id) => a.tags?.some((t) => t.id === id)));
  const items = sortArticles(base.filter((a) => inPeriod(a.published_at, { start: f.start ?? null, end: f.end ?? null })), f.sort ?? 'published');
  const from = Number(since ?? 0), size = Math.min(f.limit ?? 4, 4);
  return { items: items.slice(from, from + size), next: from + size < items.length ? String(from + size) : null };
}

const mode = (): 'live' | 'fixtures' => {
  const env = import.meta.env.VITE_DATA as string | undefined;
  if (env === 'live' || env === 'fixtures') return env;
  return isNative() ? 'live' : 'fixtures';
};

/** A POST of the API. An App Attest assertion is single-use (its counter): such a cast is sent ONCE - the cast code retries with a new one. */
const post = (body: object): FetchOptions => ({ method: 'POST', body, ...('assertion' in body ? { once: true } : {}) });

/** A-144: the bundled pair is a file of the app itself (a RELATIVE address: the WebView serves it from the APK / the app bundle; Capacitor's
 *  http patch leaves relative addresses alone). Absent (a build without the step, the browser ring) = null; a bad sha = an error. */
/** Android's asset packer unpacks `*.gz` assets and drops the suffix - the bundled gzip carries `.bin` (scripts/bundle_export.mjs) */
export const BUNDLED_SUFFIX = '.bin';
/** cloud_50: the app's own files from the ROOT - a relative path resolves against the ROUTE (a cold start on /bible/mt/5 asked
 *  /bible/mt/bundled/... -> the iOS simulator's chapter spun for ever, mirror run 49236224678); ONE root for every bundled file */
export const BUNDLED_ROOT = '/bundled/';
/** R-81 (cloud_49 T9): one file of the app itself (relative = the APK / the app bundle), its bytes; absent = an error (the build carries the
 *  Scripture always - scripts/bundle_bible.mjs is a build step of every platform) */
async function bundledFile(path: string): Promise<Uint8Array> {
  const r = await fetch(path);
  if (!r.ok) throw new ApiError(r.status, `http_${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}
async function bundledPair(prefix: string): Promise<{ man: Manifest; dir: Directory } | null> {
  const r = await fetch(`${prefix}manifest.json`).catch(() => null);
  if (!r || !r.ok) return null;
  let man: Manifest;
  try { man = (await r.json()) as Manifest; } catch { return null; } // a dev server's index.html for a missing file
  const f = manifestFile(man);
  const g = await fetch(`${prefix}${f.name}${BUNDLED_SUFFIX}`);
  if (!g.ok) return null;
  return { man, dir: await decodeExport(new Uint8Array(await g.arrayBuffer()), f.sha256) };
}

const live: DataSource = {
  manifest: () => apiJson<Manifest>('export/manifest.json'),
  async directory(m) {
    const f = manifestFile(m);
    return decodeExport(await apiBytes(`export/${f.name}`), f.sha256);
  },
  mirrorManifest: () => apiJson<Manifest>(`${MIRROR_BASE}manifest.json`),
  async mirrorDirectory(m) {
    const f = manifestFile(m);
    return decodeExport(await apiBytes(`${MIRROR_BASE}${f.name}`), f.sha256);
  },
  bundled: () => bundledPair(BUNDLED_ROOT),
  bibleBundled: (name) => bundledFile(name === 'manifest' ? `${BUNDLED_ROOT}bible/manifest.json` : `${BUNDLED_ROOT}bible/${name}.json.gz${BUNDLED_SUFFIX}`),
  bibleManifest: () => apiJson<BibleManifest>('bible/manifest'),
  bibleChapter: (text, book, ch) => apiJson<ChapterAnswer>(`bible/chapter?text=${text}&book=${book}&ch=${ch}`),
  biblePack: (text) => apiBytes(`bible/pack?text=${text}`),
  config: () => apiJson<AppConfig>('config'),
  uiConfig: () => apiJson<unknown>('ui-config'),
  liveStatus: () => apiJson<LiveStatus>('live-status?all=1'), // A-294: every broadcast of a channel; a site that does not know `all` answers as before
  articles: (lang, since, f, signal) => apiJson<ArticlesPage>(articlesQuery(lang, since, f), signal ? { signal } : undefined),
  article: (id, lang) => apiJson<Article>(`articles/${id}?lang=${lang}`),
  comments: (id, install, ranked) => apiJson<Comments>(`articles/${id}/comments?install_id=${encodeURIComponent(install)}${ranked ? rankedQuery(ranked.since) : ''}`),
  vote: (id, cid, body) => apiJson<VoteAnswer>(`articles/${id}/comments/${cid}/vote`, post(body)),
  report: (id, cid, body) => apiJson<ReportAnswer>(`articles/${id}/comments/${cid}/report`, post(body)),
  views: (path) => apiJson<ViewsAnswer>(path),
  view: (path, body) => apiJson<ReportAnswer>(path, post(body)),
  attestChallenge: (body) => apiJson<{ challenge: string; expires_in: number }>('app-attest/challenge', post(body)),
  attestKey: (body) => apiJson<ReportAnswer>('app-attest/key', post(body)),
  monasteryPhotos: (code) => apiJson<MonasteryPhotos>(`monasteries/${code}/photos`),
  related: (id, lang, ws) => apiJson<{ items: Article[] }>(`articles/${id}/related?lang=${lang}${ws ? '&with_similar=1' : ''}`),
  similar: (id, lang) => apiJson<{ items: Article[] }>(`articles/${id}/similar?lang=${lang}`),
  myRating: (id, install) => apiJson<RatingAnswer>(`articles/${id}/rating?install_id=${encodeURIComponent(install)}`),
  comment: (id, body) => apiJson<{ ok: boolean; status?: string }>(`articles/${id}/comments`, post(body)),
  tag: (id, lang) => apiJson<TagInfo>(`tags/${id}?lang=${lang}`),
  tagIndex: (lang, byName) => apiJson<{ items: TagIndexItem[] }>(`tags?lang=${lang}${byName ? '&sort=name' : ''}`),
  tagFacets: (qs, signal) => apiJson<TagFacets>(qs, signal ? { signal } : undefined),
  chronicle: (qs) => apiJson<Chronicle>(qs),
  calendar: <T extends CalDay | CalMonth | CalYear>(qs: string) => apiJson<T>(qs),
  newsFacets: (lang, f) => apiJson<{ eparchies: PlaceFacet[]; monasteries: PlaceFacet[] }>(newsFacetsQuery(lang, f)),
  async rate(id, body) {
    try {
      return await apiJson<RatingAnswer>(`articles/${id}/rating`, post(body));
    } catch (e) {
      // 409 «already» (a cast when the install rated) / «none» (R-70: change / remove with no own rating) - the answer carries the rating and `mine`
      if (e instanceof ApiError && e.status === 409 && e.body) return e.body as unknown as RatingAnswer;
      throw e;
    }
  },
};
/** Contract §3: `limit` 1..50; the first page = the offline cache (A-19: 30), «Показати більше» pages further online. */
export const ARTICLES_PAGE = 30;
/** R-17: a card's block shows 5 rows and pages by 5 («Показати більше»), as the card page. */
export const RELATED_PAGE = 5;
/** R-55 (A-130 3): the first FIVE comments by score, then pages of five («Показати більше»). */
export const COMMENTS_PAGE = 5;
const rankedQuery = (since: string | null): string => `&sort=score&limit=${COMMENTS_PAGE}${since ? `&since=${encodeURIComponent(since)}` : ''}`;
/** R-55: THE order (the server's; the fixtures play it): likes minus dislikes, highest first; equal -> the newer first, then the higher id. */
export const scoreOrder = (a: Comment, b: Comment): number =>
  ((b.votes?.likes ?? 0) - (b.votes?.dislikes ?? 0)) - ((a.votes?.likes ?? 0) - (a.votes?.dislikes ?? 0)) || b.at.localeCompare(a.at) || b.id - a.id;

const fx = async <T>(name: string): Promise<T> => {
  const r = await fetch(`/fixtures/${name}`);
  if (!r.ok) throw new ApiError(r.status, `http_${r.status}`); // the same error as the live client's (A-46: the first-run cause)
  return readJson<T>(r); // D72: the same reading as the live client's
};

/** R-70 in fixtures mode: the install's own rating per item, as the server keeps it (a screen may seed it: `__inokMine`) */
const fixtureMine = new Map<number, number>(Object.entries((globalThis as { __inokMine?: Record<string, number> }).__inokMine ?? {}).map(([k, v]) => [Number(k), v]));
const fixtures: DataSource = {
  manifest: () => fx<Manifest>('manifest.json'),
  async directory(m) {
    const r = await fetch('/fixtures/directory_v1.json.gz');
    return decodeExport(new Uint8Array(await r.arrayBuffer()), manifestFile(m).sha256);
  },
  mirrorManifest: () => fx<Manifest>('manifest.json'),
  async mirrorDirectory(m) {
    const r = await fetch('/fixtures/directory_v1.json.gz');
    return decodeExport(new Uint8Array(await r.arrayBuffer()), manifestFile(m).sha256);
  },
  bundled: () => bundledPair(BUNDLED_ROOT),
  // R-81 (cloud_49 T9): the live answers of 13.12.2026 (scripts/bundle_bible.mjs --fixtures): the bundled copy AND the server's are the same files
  bibleBundled: (name) => bundledFile(name === 'manifest' ? '/fixtures/bible_manifest.json' : `/fixtures/bible_${name}.json.gz`),
  bibleManifest: () => fx<BibleManifest>('bible_manifest.json'),
  async bibleChapter(text, book, ch) {
    const pack = JSON.parse(ungzip(await bundledFile(`/fixtures/bible_${text}.json.gz`), { to: 'string' })) as Pack;
    const c = pack.books[book]?.[String(ch)];
    if (!c) throw new ApiError(404, 'not_found');
    const m = await fx<BibleManifest>('bible_manifest.json');
    const slug = m.books.find((b) => b.code === book)?.slug ?? book.toLowerCase();
    return { ...c, text, book, chapter: ch, hash: m.texts.find((t) => t.key === text)?.chapters[`${book}.${ch}`] ?? '', site_url: `https://inok.info/bible/${slug}/${ch}/` };
  },
  biblePack: (text) => bundledFile(`/fixtures/bible_${text}.json.gz`),
  config: async () => ({
    contract_version: 1,
    min_app_version: '0.0.0',
    map_style_url: 'https://tiles.openfreemap.org/styles/liberty',
    export_poll_hours: 24,
    live_poll_seconds: 120,
    features: { comments_write: false, embedded_player: false, articles_query: true, articles_sort_v2: true, monastery_photos: true, articles_related: true, comments_ranked: true, photo_links: true,
      tags_api: true, chronicle: true, news_filters: true, tags_multi: true }, // R-77: 05.12 (cloud_48); R-44: live 13.11.2026; R-48 + R-49: 14.11; R-54 ... R-56: 17.11; R-69 / R-72 / R-73: 03.12 (comments_write: a screen turns it on)
    donate_url: 'https://inok.info/donate/',
    privacy_url: 'https://inok.info/app/privacy/',
    rights_url: 'https://inok.info/about/rightsholders/', photo_add_hash: 'skm-cta-photo', // R-56 (contract §3, 17.11.2026)
    ...(globalThis as { __inokConfig?: object }).__inokConfig, // a screen's stand-in for the site's answer (R-41's switch)
  }),
  uiConfig: () => fx<unknown>('ui-config.json'), // absent in fixtures/ = 404, as the site today (a screen test routes its own)
  liveStatus: () => fx<LiveStatus>('live-status.json'),
  // R-72: fixtures/chronicle.json = the live answers (2026 / 2025 desc, two kinds off, a period + an eparchy); the order turned here, any
  // other combination = the year's answer; a period over 3 years or upside down = `bad` (the year shown) as the site does
  async chronicle(qs) {
    const all = await fx<Record<string, Chronicle>>(`chronicle.json?${qs.split('?')[1]}`);
    const p = new URLSearchParams(qs.split('?')[1]);
    const lang = p.get('lang') ?? 'uk';
    const hide = p.get('hide'), start = p.get('start'), end = p.get('end');
    const year = p.get('year') ?? '2026';
    if (!all[`${year}|${lang}`] && !hide && !start) throw new ApiError(404, 'not_found');
    let c = hide === '2947,2948' ? all[`hide=2947,2948|${lang}`] : start === '2026-09-01' && end === '2026-11-30' && p.get('epa') === '27' ? all[`period+epa27|${lang}`] : all[`${year}|${lang}`] ?? all[`2026|${lang}`];
    if (!c) throw new ApiError(404, 'not_found');
    const bad = !!(start && end && (start > end || (Date.parse(end) - Date.parse(start)) / 864e5 > c.bounds.max_days));
    if (bad) c = { ...all[`2026|${lang}`], bad: true };
    const sort = p.get('sort') === 'asc' ? 'asc' : 'desc';
    return c.sort === sort ? c : { ...c, sort, entries: [...c.entries].reverse() };
  },
  async newsFacets(lang, f) {
    const all = await fx<Record<string, { eparchies: PlaceFacet[]; monasteries: PlaceFacet[] }>>(`chronicle.json?facets=${f.epa ?? ''}|${f.mon ?? ''}`);
    return (f.epa === 27 ? all[`facets_epa27|${lang}`] : undefined) ?? all[`facets|${lang}`] ?? { eparchies: [], monasteries: [] };
  },
  async tagIndex(lang, byName) { const r = (await tagsMulti(`index=${lang}&sort=${byName ? 'name' : ''}`)).index[`${lang}|${byName ? 'name' : ''}`]; if (!r) throw new ApiError(404, 'not_found'); return r; },
  // R-77: the recorded facets of a choice (+ period); a period not recorded = the recorded answer's tags / years with the count of the
  // recorded list in that period (THE Kyiv day rule); nothing recorded = 404 (the screen: «not answered» - nothing greyed, no number)
  async tagFacets(qs) {
    const q = new URLSearchParams(qs.split('?')[1]);
    const lang = q.get('lang') ?? 'uk', ids = q.get('tags') ?? '', start = q.get('start') ?? '', end = q.get('end') ?? '';
    const file = await tagsMulti(`facets=${ids}&start=${start}&end=${end}`);
    const exact = file.facets[`${lang}|${ids}|${start}|${end}`];
    if (exact) return exact;
    const base = file.facets[`${lang}|${ids}||`], list = file.lists[`${ids}|${lang}`];
    if (!base || !list) throw new ApiError(404, 'not_found');
    return { ...base, count: list.items.filter((a) => inPeriod(a.published_at, { start: start || null, end: end || null })).length };
  },
  async tag(id, lang) {
    const t = (await fx<{ tags: Record<string, TagInfo> }>(`tags.json?tag=${id}`)).tags[`${id}|${lang}`];
    if (!t) throw new ApiError(404, 'not_found');
    return t;
  },
  async articles(lang, since, f) {
    if (f?.tag != null) return fixtureTagList(f, since, lang); // R-69 (`tags.json?list=` lets a screen count / refuse it)
    if (f?.theme) { // R-79 (cloud_49 T5): the feed's news whose tags carry the theme (fixtures: the live theme codes on the recorded tags)
      if (since) return { items: [], next: null };
      const all = await fx<ArticlesPage>(`articles.json?theme=${f.theme}`);
      return { items: all.items.filter((a) => a.kind === 'news' && a.tags?.some((t) => t.theme === f.theme)), next: null };
    }
    if (f?.tags?.length) return fixtureTagsList(f, since, lang); // R-77 (`tags_multi.json?list=` lets a screen count / refuse it)
    if (f?.epa != null || f?.mon != null) { // R-73: the live news page of eparchy element 27; any other place = its pool news that ... none here
      const all = await fx<Record<string, ArticlesPage>>(`chronicle.json?news=${f.epa ?? ''}|${f.mon ?? ''}`);
      return since ? { items: [], next: null } : (f.epa === 27 && f.mon == null ? all[`news_epa27|${lang}`] : undefined) ?? { items: [], next: null };
    }
    if (f?.q || (f?.sort && f.sort !== 'published')) return fixtureQuery(f, since, lang); // R-44 (`articles.json?q=` lets a screen count / refuse them)
    if (!f || (!f.kind && f.monastery == null)) return since ? { items: [] as Article[], next: null } : fx<ArticlesPage>('articles.json');
    if (f.monastery == null) { // R-19: the section list = the feed of that kind (the fixture holds one page)
      if (since) return { items: [] as Article[], next: null };
      // the live feed's 30 newest hold no video (measured 01.11): a live sample of the video section rides along
      const [all, video] = await Promise.all([fx<ArticlesPage>('articles.json'), fx<ArticlesPage>('articles_video.json')]);
      const items = [...all.items, ...video.items].filter((a) => a.kind === f.kind);
      return { items: f.limit ? items.slice(0, f.limit) : items, next: null };
    }
    // fixtures/related.json: a live sample of the card 242's blocks, keyed `lang|kind|since`; any other card has none
    const all = await fx<Record<string, Record<string, ArticlesPage>>>('related.json');
    return all[String(f.monastery)]?.[`${lang}|${f.kind}|${since ?? ''}`] ?? { items: [], next: null };
  },
  // R-35: the feed's own item (the feed + the video sample); `?item=` lets a screen answer it apart from the feed (A-51 test)
  // fixtures/articles_links.json: the live R-39 pair 1832 <-> 1833 per language (each body links the other)
  // fixtures/article_gallery.json: the live 1714 per language (13.11.2026), its body with ONE R-45 `div.gallery` of 5 pictures
  // fixtures/articles_video_r47.json: the live 1682 (Facebook video, body + gallery) and 1892 (YouTube, body null) per language (R-47, 14.11.2026);
  // they come FIRST: articles_video.json keeps the 1.0.6 shape of 1892 (no `video`) = the saved copy the server's answer replaces (P1)
  async article(id, lang) {
    const byLang = ['articles_video_r47.json', 'articles_links.json', 'article_gallery.json'].map((f) => fx<Record<string, ArticlesPage>>(f).then((x) => x?.[lang] ?? { items: [], next: null }));
    const pages = await Promise.all([fx<ArticlesPage>(`articles.json?item=${id}`), ...byLang, fx<ArticlesPage>('articles_video.json')]);
    const a = pages.flatMap((p) => p.items).find((x) => x.id === id);
    if (!a) throw new ApiError(404, 'not_found');
    return a;
  },
  // fixtures/comments.json: live answers (with `?install_id=`) keyed by the item's id; news has none (the API answers 404).
  // fixtures/comments_ranked.json (cloud_40, R-55): 7 MADE-UP comments of 2868 with equal sums (no live publication has more than five) -
  // ranked, the cursor = the offset (the server's is opaque); `comments.json?sort=score&since=` lets a screen refuse / hold a page
  async comments(id, _install, ranked) {
    const all = { ...(await fx<Record<string, Comments>>('comments.json')), ...(await fx<Record<string, Comments>>('comments_ranked.json')) };
    const c = all[String(id)];
    if (ranked) await fx<unknown>(`comments.json?sort=score&since=${ranked.since ?? ''}`);
    if (!c) throw new ApiError(404, 'not_found');
    if (!ranked) return c;
    const from = Number(ranked.since ?? 0);
    const items = [...c.items].sort(scoreOrder);
    return { ...c, items: items.slice(from, from + COMMENTS_PAGE), next: from + COMMENTS_PAGE < items.length ? String(from + COMMENTS_PAGE) : null };
  },
  // the cast goes over the network as the live one does (`?rate=` lets a screen refuse it - D73's message on an article); the answer is local.
  // R-70: the install's own value per item lives here (a page session), as the server keeps it; `?rate=<id>&op=` lets a screen refuse a change /
  // a removal; a 1 or 2 without a reason = 400 `reason` as the server answers it (from 1.0.20)
  async rate(id, body) {
    await fx<unknown>(`articles.json?rate=${id}${body.op ? `&op=${body.op}` : ''}`);
    const had = fixtureMine.get(id) ?? 0;
    if (body.op && !had) throw new ApiError(409, 'none', undefined, { error: 'none', message: '', rating: null, mine: 0 });
    if (body.op !== 'remove' && (body.value ?? 0) <= 2 && body.app_version && Array.from((body.reason ?? '').trim()).length < 10)
      throw new ApiError(400, 'reason', undefined, { error: 'reason', message: 'reason' });
    const mine = body.op === 'remove' ? 0 : body.value ?? 0;
    fixtureMine.set(id, mine);
    return { rating: mine ? { value: mine, count: 1 } : { value: 0, count: 0 }, mine };
  },
  myRating: async (id) => { await fx<unknown>(`articles.json?mine=${id}`); return { rating: null, mine: fixtureMine.get(id) ?? 0 }; },
  // R-71: the request goes over the network (`comments.json?add=<id>` lets a screen refuse / count it); the site's own checks played here
  // (name 2-50, text 10-1000, a link refused - with the site's words in `message`); 202 pending
  async comment(id, body) {
    await fx<unknown>(`comments.json?add=${id}${body.parent ? `&parent=${body.parent}` : ''}`);
    const forced = (globalThis as { __inokCommentAnswer?: { status: number; error: string; message: string } }).__inokCommentAnswer; // a screen's stand-in for a refusal
    if (forced) throw new ApiError(forced.status, forced.error, undefined, { error: forced.error, message: forced.message });
    const n = (s: string) => Array.from(s).length;
    const bad = (error: string, message: string) => new ApiError(400, error, undefined, { error, message });
    if (n(body.name) < 2 || n(body.name) > 50) throw bad('name', 'Вкажіть ім’я від 2 до 50 символів.');
    if (n(body.text) < 10) throw bad('short', 'Коментар закороткий.');
    if (n(body.text) > 1000) throw bad('long', 'Коментар задовгий.');
    if (/https?:|www\./i.test(body.text)) throw bad('links', 'Посилання в коментарях не допускаються.');
    return { ok: true, status: 'pending' };
  },
  // the live state until the Play release (contract §3): every vote is refused with 503 `vote_closed`
  vote: async () => { throw new ApiError(503, 'vote_closed'); },
  // R-32: the live server takes a report (202) while its switch is on; the fixtures answer the same
  report: async () => ({ ok: true }),
  // fixtures/views.json: live answers of R-38 keyed by the path (2869: 42 on 08.11.2026); a page without one is below 40 (null)
  async views(path) {
    const all = await fx<Record<string, number | null> & { __dwell?: [number, number] }>('views.json');
    const [gi, gn] = all.__dwell ?? [10, 30]; // a screen may shorten the dwell (screens.spec.ts `dwell`)
    return { views: all[path] ?? null, token: 'fixture.dwell', gi, gn };
  },
  view: async (path) => { await fx<unknown>(`views.json?view=${encodeURIComponent(path)}`); return { ok: true }; },
  // fixtures/calendar.json: live R-80 answers (13.12.2026); outside the stored range = the server's 404; a day the file lacks = no network
  async calendar<T extends CalDay | CalMonth | CalYear>(qs: string) {
    const all = await fx<Record<string, unknown> & { '404': { error: string; message: string } }>(`calendar.json?${qs.replace(/^calendar\//, '')}`);
    const q = new URLSearchParams(qs.split('?')[1] ?? '');
    const [kind, key] = qs.startsWith('calendar/day') ? ['day', q.get('date')] : qs.startsWith('calendar/month') ? ['month', q.get('ym')] : ['year', q.get('y')];
    const hit = all[`${kind}|${key}|${q.get('lang')}`];
    if (hit) return hit as T;
    if (String(key) < '2025' || String(key) > '2027-12-31') throw new ApiError(404, all['404'].error, all['404'].message, all['404']);
    throw new TypeError('Failed to fetch (fixtures: no such day)');
  },
  // R-53: no browser attests (no App Attest outside an iPhone); the answers keep the contract's shape for a stand-in device
  attestChallenge: async () => ({ challenge: 'fixture-challenge-0123456789abcdefghijklmnopqrstu', expires_in: 300 }),
  attestKey: async () => ({ ok: true }),
  // fixtures/monastery_photos.json: the live R-49 answers of 242 (40), 16 / 275 (one), 47 (none), 14.11.2026, keyed by code; any other
  // code = 404 as the server answers an unknown card (`?code=` lets a screen count / refuse the request)
  async monasteryPhotos(code) {
    const a = (await fx<Record<string, MonasteryPhotos>>(`monastery_photos.json?code=${code}`))[String(code)];
    if (!a) throw new ApiError(404, 'not_found');
    return a;
  },
  // R-54: drawn from the fixtures' own items (the feed, the video sample, the R-39 pair, 1714, the R-47 pair) - the opened item's kind, never
  // itself, 3 (news 4), in the lists' order (the live set is a seeded shuffle per hour); `articles.json?related=<id>` lets a screen refuse /
  // hold / empty the request
  // R-74: fixtures/similar.json = the live answers of 2869 / 2871 / 1892 (uk); any other item = an empty list (200 - no block);
  // `articles.json?similar=<id>` lets a screen refuse / hold it
  async similar(id, lang) {
    await fx<unknown>(`articles.json?similar=${id}`);
    return (await fx<{ similar: Record<string, { items: Article[] }> }>('similar.json')).similar[`${id}|${lang}`] ?? { items: [] };
  },
  async related(id, lang, ws) {
    await fx<unknown>(`articles.json?related=${id}${ws ? '&with_similar=1' : ''}`);
    const live = ws ? (await fx<{ related_ws: Record<string, { items: Article[] }> }>('similar.json')).related_ws[`${id}|${lang}`] : undefined;
    if (live) return live; // R-74: the live «Читайте також» without the similar ids
    const byLang = ['articles_links.json', 'article_gallery.json', 'articles_video_r47.json'].map((f) => fx<Record<string, ArticlesPage>>(f).then((x) => x?.[lang] ?? { items: [], next: null }));
    const pool = (await Promise.all([fx<ArticlesPage>('articles.json'), fx<ArticlesPage>('articles_video.json'), ...byLang])).flatMap((p) => p.items);
    const self = pool.find((a) => a.id === id);
    if (!self) throw new ApiError(404, 'not_found');
    const seen = new Set<number>([id]);
    const items = pool.filter((a) => a.kind === self.kind && !seen.has(a.id) && seen.add(a.id));
    return { items: items.slice(0, self.kind === 'news' ? 4 : 3) };
  },
};

export const dataSource = (): DataSource => (mode() === 'live' ? live : fixtures);
export const dataMode = mode;
