import { IonButton } from '@ionic/react';
import { Busy } from '@/components/Busy';
import { globeOutline } from 'ionicons/icons';
import { ExternalLinkRow } from './InfoRow';
import { MetaLine } from './MetaLine';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useViewsEye } from './ViewsEye';
import { CoverImage, LoadAllPhotos, PhotoScope } from './CoverImage';
import { HtmlLite } from './HtmlLite';
import { articleScaleStyle } from './TextSize';
import { longDate } from '@/i18n/date';
import type { Article, Comments, TagRef } from '@/data/api/types';
import { articleHeader, articleLead, fetchArticle, getArticle, myRating, readMyRating, readOnSite, videoLink } from '@/data/repo/articles';
import { loadComments, withCounts, type CommentsRead } from '@/data/repo/comments';
import { NetNotice } from './NetNotice';
import { netFailure, type NetFailure } from '@/data/netFailure';
import { CommentsBlock } from './CommentsBlock';
import { openLink, openOnSite, siteUrl } from '@/native/intents';
import { TagFold } from './TagFold';
import { useTagThemes } from './SectionTags';
import { itemThemes } from '@/data/repo/tagIndex';
import { tagRefs } from '@/data/repo/tags';
import { tagPath } from '@/app/linkRoute';
import { SITE_URL } from '@/data/api/client';
import { ARTICLE_SECTIONS } from '@/data/links/sitePages';
import type { ArticleKind } from '@/data/source';
import { useNavigate } from 'react-router-dom';
import { VideoButton } from './VideoButton';
import { ShareFooter } from './ShareFooter';
import { ReadAlso } from './ReadAlso';
import { SoftAsk } from './SoftAsk';
import { ScrollArrows } from './ScrollArrows';
import { RatingLine } from './RatingLine';
import { useApp } from '@/state/AppContext';
import { consumedArticles } from '@/native/push';
import { PILL_MS, useReadingPlace } from './ReadingPlace';
import { ListenButton, useReadable } from './ReadAloud';
import { readableBlocks } from '@/state/readAloudText';
import { quoteNavOf, useArticleQuotes, type QuoteNav } from './articleQuotes';
import { markRemoved } from '@/data/repo/quotes';
import { QUOTES_PATH, useQuotes } from '@/state/quotes';
import { useLocation } from 'react-router-dom';
import { useManifestQuiet } from '@/components/bible/useBible';
import { bookNames, unsaidRefs } from '@/state/readAloudRefs';
import { useReadAloud, type ReadDoc } from '@/state/readAloud';
import { useAwake } from '@/state/useAwake';
import { getSaved, refreshSaved } from '@/data/repo/reading';

/** R-29 (D52): a read's fresh numbers onto the shown article (stars, votes, «Коментарі · N»). */
const fresh = (r: CommentsRead) => (cur: Article | null | undefined) => (cur ? withCounts(cur, r) : cur);

/** One item of ANY kind, readable offline from the cache (stage 4), ONE order for the three (A-101): cover, heading, subtitle, «kind · date · eye»,
 *  the video button (R-47, any host), the lead (A-40), the full body (pictures, R-45 gallery); the rating (cast once) and comments read-only
 *  (A-4) - not for news. «Read in full on inok.info» only for an item with neither body nor video (`readOnSite`). */
export function ArticleView({ id }: { id: number }) {
  const { db, t, lang, articlesVersion, settings, config } = useApp();
  const navigate = useNavigate();
  const { themes } = useTagThemes(); // A-214: the names of the item's themes (the kept `tags` answer)
  const [a, setA] = useState<Article | null | undefined>(undefined);
  const [mine, setMine] = useState<number | null>(null);
  const [comments, setComments] = useState<Comments | null>(null);
  const [commentsFail, setCommentsFail] = useState<unknown>(null);
  const [fail, setFail] = useState<NetFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [gone, setGone] = useState(false); // A-141 (1): the site removed a SAVED article - its copy shows with a quiet note
  const root = useRef<HTMLElement>(null);
  const eye = useViewsEye({ kind: 'article', id }, root); // A-65: beside the date, as on the site; one view by the site's rules
  useEffect(() => { void consumedArticles([String(id)]); }, [id]); // A-84 (b): the article opened -> its notification goes
  useEffect(() => {
    let on = true;
    let read: CommentsRead | null = null; // R-29: the comments answer's numbers are fresher than any copy of the item (2 min vs 5)
    const show = (x: Article) => setA((cur) => { const n = read ? withCounts(x, read) : x; return cur && JSON.stringify(cur) === JSON.stringify(n) ? cur : n; });
    // D52: always asked (a feed's «0» may be stale); a live answer also brings the item's rating and comments_count (R-29)
    const comments = (x: Article) => { if (x.kind !== 'news') loadComments(db, id).then((r) => { if (on) { read = r; setComments(r.comments); setCommentsFail(r.failure ?? null); setA(fresh(r)); } }); };
    (async () => {
      const x = await getArticle(db, id, lang);
      const m = await myRating(db, id);
      if (!on) return;
      setMine(m);
      if (x) { show(x); comments(x); }
      // A-51 (R-35): online, the server's own copy replaces the cached one (an admin's edit shows without a restart); D69: an id the
      // cache lacks (a push tap on a warm app) is asked, then shown. Offline / busy: the cache, as before; 404 with no copy = not found.
      let err: unknown = null;
      const srv = await fetchArticle(db, id, lang).catch((e: unknown) => { err = e; return undefined; });
      if (!on) return;
      if (srv) { show(srv); if (!x) comments(srv); setFail(null); void refreshSaved(db, srv, lang);
        // R-70: the server's own record of this install's rating (no-store), trusted over the device's memory (another device's install = none)
        if (srv.kind !== 'news') void readMyRating(db, srv).then((m2) => { if (on) setMine(m2); }); }
      else if (srv === null && x && (await getSaved(db, id))) { if (on) setGone(true); }
      // A-125 (cloud_38): no copy and no answer = WHY in place with «Повторити» (1.0.11: an endless spinner on a cold start offline, else a
      // false «not found»); a real 404 (null) stays «not found»
      else if (!x && err) { const f = await netFailure(err); if (on) { setFail(f); setA(null); } }
      else if (!x) setA(null);
    })();
    return () => { on = false; };
  }, [db, id, lang, articlesVersion, attempt]);
  // A-141 (2): the place (hooks before any early return)
  const qnav = quoteNavOf(useLocation().state);
  const home = `/articles?id=${id}`;
  const ra = useReadAloud();
  const place = useReadingPlace(a, root, settings.articleScale, ra.follow && ra.cur?.doc.home === home); // A-283 (7): the voice's place wins
  // cloud_49 T14 / T15: the text offered to «Слухати» (the title + the lead + the body after the reading filter; the language = the text's)
  const bible = useManifestQuiet(); // A-273: the books' full names
  const unsaid = useMemo(() => unsaidRefs(bookNames(bible)), [bible]);
  const [doc, setDoc] = useState<ReadDoc | null>(null);
  useEffect(() => {
    if (!a || !root.current) { setDoc(null); return; }
    const bl = readableBlocks(root.current, 'h1.card__title, .aview__subtitle, .aview__lead > *, .aview__body > *', unsaid);
    setDoc(bl.length > 1 ? { key: `a${a.id}`, home: `/articles?id=${a.id}`, title: a.title, lang, paras: bl.map((x) => x.text), unit: 'para' } : null);
  }, [a, lang, unsaid]);
  useReadable(doc, root, home, () => !!qnav);
  useAwake(home); // A-309: the screen stays on while the publication is read or listened to
  useArticleQuotes(a, root); // cloud_49 T19 / T21
  if (a === undefined) return <div className="empty"><Busy /></div>;
  if (!a && fail) return (
    <div className="empty"><NetNotice failure={fail} onRetry={() => { setFail(null); setA(undefined); setAttempt((n) => n + 1); }} testId="article-net" />
      {qnav && <QuoteMeanwhile nav={qnav} />}</div>
  );
  if (!a && qnav) return <QuoteGone nav={qnav} />;
  if (!a) return <div className="empty" data-testid="article-missing">{t('articles.not_found')}</div>;
  const site = () => void openOnSite(a.site_url, lang);
  // R-69: the app's tag screen when the site answers tags (`tags_api`; the config not read yet = the app's screen, as live); an old config = the site's tag page
  const openTag = (g: TagRef) => (!config || config.features.tags_api ? navigate(`${tagPath(g.id)}?n=${encodeURIComponent(g.name)}`)
    : void openLink(`${SITE_URL}${ARTICLE_SECTIONS[a.kind as ArticleKind] ?? ARTICLE_SECTIONS.publication}tag/${g.slug}/`, lang));
  const lead = articleLead(a);
  const video = videoLink(a); // R-47: ONE button, any kind (P5)
  const header = articleHeader(a); // A-30: the page's large picture (R-26), cached by the A-19 / A-20 rule
  return (
    <PhotoScope>
    <article ref={root} className="aview arrows-host" data-testid="article" style={articleScaleStyle(settings.articleScale)} data-scale={settings.articleScale}>
      {header && <CoverImage code={`a${a.id}`} url={header.url} alt={a.title} className="aview__cover" full openable />}
      <h1 className="card__title selectable">{a.title}</h1>
      {gone && <p className="aview__gone" role="note" data-testid="article-gone">{t('articles.saved_gone')}</p>}
      {a.subtitle && <p className="aview__subtitle selectable">{a.subtitle}</p>}
      <MetaLine className="card__sub" groups={[t(`kind1.${a.kind}`), longDate(a.published_at, lang), eye]} stickyLast />
      <LoadAllPhotos />
      {video && <VideoButton video={video} />}
      <ListenButton doc={doc} />{/* T15: at the start of the text */}
      {/* A-40: the lead (анонс) after the date and before the text, one block as on the site; the body alone below it */}
      {lead && <HtmlLite blocks html={lead} className="aview__lead selectable" photoKey={`a${a.id}`} />}
      {a.body && <HtmlLite blocks html={a.body} className="history aview__body selectable" photoKey={`a${a.id}`} />}
      {readOnSite(a) && <IonButton fill="outline" expand="block" onClick={site} data-testid="read-site">{t('articles.read_site')}</IonButton>}
      {/* cloud_47 (T5, boards 01 / 04): the item's tags - THE collapsed block, after the text and before the rating; a chip = the tag screen */}
      {/* A-214 (cloud_49 T5): a news item's theme chip(s) after its tags and a divider, grey, derived; a tap = «Новини» with «Тема: … ✕» */}
      <TagFold label={t('tags.title')} items={tagRefs(a).map((g) => ({ key: String(g.id), label: g.name, onOpen: () => openTag(g) }))} testId="article-tags"
        extra={a.kind === 'news' ? itemThemes(tagRefs(a), themes).map((th) => ({ key: `theme-${th.code}`, label: th.name, theme: true,
          onOpen: () => navigate('/articles', { state: { reset: Date.now(), kind: 'news', theme: th.code } }) })) : []} />
      {a.kind !== 'news' && <RatingLine a={a} mine={mine} setMine={setMine} onRating={(rating) => setA((cur) => (cur ? { ...cur, rating } : cur))} />}
      {a.kind !== 'news' && <ReadAlso a={a} />}{/* A-130 (1): after the stars, before the comments */}
      {a.kind !== 'news' && <CommentsBlock key={comments ? 'read' : commentsFail ? 'failed' : 'none'} a={a} initial={comments} failure={commentsFail} onRead={(r) => setA(fresh(r))} />}
      <div className="card__site"><ExternalLinkRow lead={globeOutline} url={siteUrl(a.site_url, lang)} title={t('card.open_site')} testId="open-site" /></div>
    </article>
    <ShareFooter title={a.title} url={siteUrl(a.site_url, lang)} />
    {a.kind === 'news' && <ReadAlso a={a} />}{/* A-130 (1): a news item's «Читайте також» after «Поділитися» */}
    <SoftAsk kind="articles" />
    <ScrollArrows root={root} />
    {place.resumed && <ResumePill onStart={place.fromStart} />}
    </PhotoScope>
  );
}

/** A-141 (2) + A-154 (3): «↺ Продовжено · З початку» - over the text after a jump to the place; it fades after a few seconds (polite:
 *  the reader hears it once); «З початку» = the top of the article. */
function ResumePill({ onStart }: { onStart: () => void }) {
  const { t } = useApp();
  const [gone, setGone] = useState(false);
  useEffect(() => { const h = window.setTimeout(() => setGone(true), PILL_MS); return () => window.clearTimeout(h); }, []);
  return (
    <div className={`resume-pill${gone ? ' resume-pill--gone' : ''}`} role="status" data-testid="resume-pill" aria-hidden={gone ? 'true' : undefined}>
      {/* NOTE 4 (A-154 (3)): the short word on the pill (one line at 360 px), the reader hears the full sentence (WCAG 2.5.3: it holds the word) */}
      <span data-testid="resume-word"><span aria-hidden="true">↺ {t('reading.resumed')}</span><span className="sr-only">{t('reading.resumed_full')}</span></span><span aria-hidden="true">·</span>
      <button type="button" className="resume-pill__btn" onClick={onStart} tabIndex={gone ? -1 : undefined} data-testid="resume-start">{t('reading.from_start')}</button>
    </div>
  );
}

/** cloud_49 T21 (A-232 (5)): offline and no copy - under the network notice, the quote itself («Поки що — ваша цитата:») */
function QuoteMeanwhile({ nav }: { nav: QuoteNav }) {
  const { t } = useApp();
  return <div className="q-meanwhile" data-testid="quote-meanwhile"><p>{t('quotes.meanwhile')}</p><blockquote className="q-quote">{nav.text}</blockquote></div>;
}

/** cloud_49 T21: the site answered 404 for a quoted publication - said plainly, the quote marked «джерело прибрано з сайту» (list + PDF) */
function QuoteGone({ nav }: { nav: QuoteNav }) {
  const { t, db } = useApp();
  const { reload } = useQuotes();
  const navigate = useNavigate();
  useEffect(() => { void markRemoved(db, nav.id).then(reload); }, [db, nav.id, reload]);
  return (
    <div className="q-gone" role="status" data-testid="quote-gone">
      <h2 className="q-gone__h">{t('quotes.gone')}</h2>
      <p>{t('quotes.gone_text')}</p>
      <blockquote className="q-quote">{nav.text}</blockquote>
      <IonButton expand="block" onClick={() => navigate('/articles', { state: { find: nav.place, mark: Date.now() } })} data-testid="quote-similar">{t('quotes.similar')}</IonButton>
      <IonButton expand="block" fill="outline" onClick={() => navigate(QUOTES_PATH)} data-testid="quote-back">{t('quotes.back')}</IonButton>
    </div>
  );
}
