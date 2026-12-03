import { IonButton, IonContent, IonIcon, IonList, IonPage } from '@ionic/react';
import { swapVerticalOutline } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { ArticleRow } from '@/components/ArticleRow';
import { ArticleView } from '@/components/ArticleView';
import { HtmlLite } from '@/components/HtmlLite';
import { MoreButton } from '@/components/MoreButton';
import { NetNotice } from '@/components/NetNotice';
import { ShareFooter } from '@/components/ShareFooter';
import { SplitContent } from '@/components/SplitContent';
import { StatusNote } from '@/components/StatusNote';
import { TagFold } from '@/components/TagFold';
import { TextSizeButtons } from '@/components/TextSize';
import { ArticleStar } from '@/components/FavMark';
import { Busy } from '@/components/Busy';
import { SortStrip, useSortSheet } from '@/components/SortSheet';
import type { Article, TagInfo, TagRelated } from '@/data/api/types';
import { articleSorts, type ArticleSort } from '@/data/repo/articleOrder';
import { mergePage } from '@/data/repo/articles';
import { cachedTag, fetchTag, savedTagged, tagPage } from '@/data/repo/tags';
import { netFailure, type NetFailure } from '@/data/netFailure';
import { CHRONICLE_PATH, tagPath } from '@/app/linkRoute';
import { useReturnPlace } from '@/state/returnPlace';
import { useWide } from '@/state/useWide';
import { useApp } from '@/state/AppContext';
import { tCount } from '@/i18n';

/** THE route of a tag's related «special» (R-69): the chronicle / the catalogue / the broadcasts = the app's own screens */
const SPECIAL: Record<string, string> = { chronicle: CHRONICLE_PATH, catalogue: '/monasteries', live: '/streams' };
export const relatedRoute = (r: TagRelated): string | null => (r.type === 'tag' ? tagPath(r.id) : SPECIAL[r.key] ?? null);

/**
 * R-69 (cloud_47, T5, board 05): a tag's own screen inside the «Публікації» tab - kicker «ТЕГ · <its kind>», the name, the site's intro (its
 * links through the app's router), the count; the list = `articles?tag=<id>` in THE row / «Показати більше» / sort / return-place code of
 * the lists; «Пов'язані теми» = THE collapsed tag block at the end (a tag -> its screen; «Літопис» / the catalogue / «Трансляції» -> the
 * app's screens); «Поділитися» = the site's tag page. Offline: the saved items with this tag + the kept head (no head ever = the name only).
 */
export function TagPage() {
  const { db, t, lang, config } = useApp();
  const wide = useWide();
  const navigate = useNavigate();
  const { id: idParam } = useParams();
  const [params] = useSearchParams();
  const id = Number(idParam);
  const shownId = params.get('a') ? Number(params.get('a')) : null; // the publication opened from this list
  const nameHint = params.get('n'); // the chip's own name: the head before (or without) the server's answer
  const [info, setInfo] = useState<TagInfo | null>(null);
  const [rows, setRows] = useState<{ key: string; items: Article[]; next: string | null; offline: boolean } | null>(null);
  const [fail, setFail] = useState<NetFailure | null>(null);
  const [more, setMore] = useState(false);
  const [moreFail, setMoreFail] = useState<NetFailure | null>(null);
  const [sort, setSort] = useState<ArticleSort>('published');
  const [attempt, setAttempt] = useState(0);
  const sorts = articleSorts(config?.features);
  const kind = info?.kind ?? rows?.items[0]?.kind ?? 'publication';
  const listSort: ArticleSort = kind === 'news' && sort === 'rating' ? 'published' : sort;
  const key = `${id}|${lang}|${listSort}`;
  useEffect(() => {
    let on = true;
    void cachedTag(db, id, lang).then((k) => { if (on && k) setInfo(k); });
    fetchTag(db, id, lang).then((x) => { if (on) setInfo(x); }, () => undefined);
    return () => { on = false; };
  }, [db, id, lang, attempt]);
  useEffect(() => {
    let on = true;
    tagPage(db, lang, id, listSort, null)
      .then((p) => { if (on) { setRows({ key, items: p.items, next: p.next, offline: false }); setFail(null); } })
      .catch(async (e) => { // offline / no answer: the saved items with the tag (A-130) - none = THE «why» with «Повторити»
        const saved = await savedTagged(db, lang, id);
        if (!on) return;
        if (saved.length) setRows({ key, items: saved, next: null, offline: true }); else { setRows({ key, items: [], next: null, offline: true }); setFail(await netFailure(e)); }
      });
    return () => { on = false; };
  }, [db, id, lang, listSort, key, attempt]);
  const shown = rows?.key === key ? rows : null;
  const mark = useReturnPlace(`tag|${key}`, shownId == null && !wide && !!shown && shown.items.length > 0);
  const open = (a: number) => { if (!wide) mark(`arow-${a}`); navigate(`${tagPath(id)}?a=${a}${nameHint ? `&n=${encodeURIComponent(nameHint)}` : ''}`); };
  const loadMore = async () => {
    if (!shown?.next) return;
    setMore(true); setMoreFail(null);
    try { const p = await tagPage(db, lang, id, listSort, shown.next); setRows({ ...shown, items: mergePage(shown.items, p.items), next: p.next }); }
    catch (e) { setMoreFail(await netFailure(e)); } finally { setMore(false); }
  };
  const sortSheet = useSortSheet();
  const openSort = () => sortSheet({ sorts, news: kind === 'news', sort, onPick: setSort });
  const name = info?.name ?? nameHint ?? '';
  const related = (info?.related ?? []).flatMap((r) => { const to = relatedRoute(r); return to ? [{ key: r.type === 'tag' ? String(r.id) : r.key, label: r.name, onOpen: () => navigate(r.type === 'tag' ? `${to}?n=${encodeURIComponent(r.name)}` : to) }] : []; });
  const kindWord = t(`tags.kind_${['publication', 'video', 'news'].includes(kind) ? kind : 'publication'}`);
  const list = (
    <div className="tagpage" data-testid="tag-page" data-tag={id}>
      <div className="tagpage__head">
        <p className="tagpage__kicker" data-testid="tag-kicker">{t('tags.kicker', { kind: kindWord })}</p>
        <h1 className="tagpage__name" data-testid="tag-name">{name}</h1>
        {info?.intro && <HtmlLite html={info.intro} className="tagpage__intro" />}
        {info && <p className="tagpage__count" data-testid="tag-count">{tCount(t, lang, `tags.count_${['publication', 'video', 'news'].includes(kind) ? kind : 'publication'}`, info.count)}</p>}
      </div>
      <SortStrip sort={sort} onOpen={openSort} onReset={() => setSort('published')} />
      <StatusNote text={shown?.offline && shown.items.length > 0 ? t('tags.offline') : false} testId="tag-offline" />
      {!shown ? <div className="empty"><Busy /></div> : shown.items.length === 0 ? <NetNotice failure={fail} onRetry={() => { setFail(null); setRows(null); setAttempt((n) => n + 1); }} testId="tag-net" /> : (
        <IonList data-testid="articles">
          {shown.items.map((a) => <ArticleRow key={a.id} a={a} onSelect={open} selected={wide && a.id === shownId} mixed={false} />)}
        </IonList>
      )}
      {shown?.next && <MoreButton label={t('articles.more')} busy={more} onClick={loadMore} testId="articles-more" />}
      <NetNotice failure={moreFail} onRetry={() => void loadMore()} testId="articles-more-net" />
      <TagFold label={t('tags.related')} items={related} testId="tag-related" />
      {info && <ShareFooter title={info.name} url={info.site_url} />}
    </div>
  );
  if (shownId != null && !wide)
    return (
      <IonPage>
        <PageHeader title={t('articles.title')} fit end={<><TextSizeButtons /><ArticleStar id={shownId} /></>} />
        <IonContent><ArticleView key={shownId} id={shownId} /></IonContent>
      </IonPage>
    );
  const sortBtn = (
    <IonButton onClick={openSort} className="toolbar__sort" data-testid="sort-open" data-sort={sort} aria-label={sort === 'published' ? t('articles.sort') : `${t('articles.sort')}: ${t(`articles.sort_${sort}`)}`}>
      <IonIcon slot="icon-only" icon={swapVerticalOutline} aria-hidden="true" />
      {sort !== 'published' && <span className="toolbar__badge toolbar__badge--dot" aria-hidden="true" data-testid="sort-mark" />}
    </IonButton>
  );
  return (
    <IonPage>
      <PageHeader title={t('articles.title')} fit end={<>{sortBtn}{wide && shownId != null && <><TextSizeButtons /><ArticleStar id={shownId} /></>}</>} />
      <SplitContent wide={wide} list={list} detailKey={shownId} detail={shownId != null ? <ArticleView key={shownId} id={shownId} /> : <div className="empty">{t('articles.pick')}</div>} />
    </IonPage>
  );
}
