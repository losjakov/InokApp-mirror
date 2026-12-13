import { IonButton, IonContent, IonFooter, IonIcon, IonLabel, IonPage, IonSegment, IonSegmentButton } from '@ionic/react';
import { addOutline, caretDown, checkmark, close, shareSocialOutline, swapVerticalOutline } from 'ionicons/icons';
import { useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArticleView } from '@/components/ArticleView';
import { Busy } from '@/components/Busy';
import { ArticleStar } from '@/components/FavMark';
import { FormSheet } from '@/components/FormSheet';
import { Hl } from '@/components/Hl';
import { NetNotice } from '@/components/NetNotice';
import { PageHeader } from '@/components/PageHeader';
import { PeriodPanel, type PanelChip } from '@/components/PeriodPanel';
import { SearchField } from '@/components/SearchField';
import { ShareFooter } from '@/components/ShareFooter';
import { useSortSheet } from '@/components/SortSheet';
import { SplitContent } from '@/components/SplitContent';
import { TaggedListBody, useTaggedList } from '@/components/TaggedList';
import { TextSizeButtons } from '@/components/TextSize';
import { SECTIONS_PATH, TAGS_LIST_PATH, TAGS_PATH } from '@/components/SectionsLink';
import type { TagFacets, TagIndexItem } from '@/data/api/types';
import { ARTICLE_KINDS, type ArticleKind } from '@/data/source';
import { netFailure, type NetFailure } from '@/data/netFailure';
import { ALL_TIME, customPeriod, dotted, periodFromQuery, periodQuery, quickPeriod, yearPeriod, type Period } from '@/data/period';
import { articleSorts, type ArticleSort } from '@/data/repo/articleOrder';
import { byName, byTheme, chipCount, chipState, fetchFacets, fetchIndex, keptIndex, kindOfChoice, savedTaggedAll, shareOf, taggedPage, TAGS_MAX, type ChipState } from '@/data/repo/tagIndex';
import { cachedTag, fetchTag } from '@/data/repo/tags';
import { normalize } from '@/data/search/normalize';
import { shareUrl } from '@/native/intents';
import { tCount, type Translate } from '@/i18n';
import { useReturnPlace } from '@/state/returnPlace';
import { useWide } from '@/state/useWide';
import { useTagThemes } from '@/components/SectionTags';
import { useApp } from '@/state/AppContext';

/** the choice in the URL (`t=<id>,<id>`): one source for the picker, the result and «+ тема» */
/**
 * THE page's OWN address query: a page kept in Ionic's stack re-renders on every later navigation with THAT address - read blindly, the
 * result saw no `t` and redirected the person away from where they went (store ring cloud_48: «Ще → Мова» landed on «Теги»). Off its own
 * path a page keeps the last query of its own address (no redirect, no new request).
 */
function useOwnParams(path: string): [URLSearchParams, ReturnType<typeof useSearchParams>[1], boolean] {
  const { pathname, search } = useLocation();
  const [, setParams] = useSearchParams();
  const mine = pathname.replace(/\/$/, '') === path;
  const [own, setOwn] = useState(search);
  if (mine && own !== search) setOwn(search); // React's «adjust state while rendering» (no effect, no extra paint)
  return [new URLSearchParams(mine ? search : own), setParams, mine];
}
const parseIds = (v: string | null): number[] => [...new Set((v ?? '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, TAGS_MAX);
const GROUP_ORDER: ArticleKind[] = ['news', 'publication', 'video']; // frame 22: НОВИНИ / СТАТТІ / ВІДЕО under «Усі»
const FOLD_OVER = 10, FOLD_SHOW = 8;

/** the index of a language: the kept one at once, the server's in the background; `failure` only when there is none at all */
function useTagIndex(byNameOrder: boolean) {
  const { db, lang } = useApp();
  const [items, setItems] = useState<{ key: string; list: TagIndexItem[] } | null>(null);
  const [fail, setFail] = useState<{ key: string; f: NetFailure } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${lang}|${byNameOrder}|${attempt}`;
  useEffect(() => {
    let on = true, got = false;
    void keptIndex(db, lang, byNameOrder).then((k) => { if (on && k && !got) setItems({ key, list: k }); });
    fetchIndex(db, lang, byNameOrder).then((k) => { got = true; if (on) setItems({ key, list: k }); }, async (e) => {
      const kept = await keptIndex(db, lang, byNameOrder) ?? (byNameOrder ? await keptIndex(db, lang, false) : null); // «А–Я» offline: the popular list re-sorted
      if (!on) return;
      if (kept) setItems({ key, list: byNameOrder ? byName(kept, lang) : kept }); else setFail({ key, f: await netFailure(e) });
    });
    return () => { on = false; };
  }, [db, lang, byNameOrder, key, attempt]);
  const same = (k?: string) => k?.split('|').slice(0, 2).join('|') === key.split('|').slice(0, 2).join('|');
  return { list: same(items?.key) ? items!.list : null, fail: fail?.key === key ? fail.f : null, retry: () => setAttempt((n) => n + 1) };
}

/** the facets of a choice (+ period): ONE request per change, the previous one aborted; not answered = null (nothing greyed, no number) */
function useFacets(ids: number[], p: Pick<Period, 'start' | 'end'>, on = true) {
  const { lang } = useApp();
  const key = `${lang}|${ids.join(',')}|${p.start ?? ''}|${p.end ?? ''}`;
  const [got, setGot] = useState<{ key: string; f: TagFacets | null } | null>(null);
  useEffect(() => {
    if (!on || ids.length === 0) return undefined;
    const ac = new AbortController();
    fetchFacets(lang, ids, p, ac.signal).then((f) => setGot({ key, f }), () => { if (!ac.signal.aborted) setGot({ key, f: null }); });
    return () => ac.abort();
  }, [key, on]); // eslint-disable-line react-hooks/exhaustive-deps -- `key` names the choice and the period
  return got?.key === key ? got.f : null;
}

const kindWord = (t: Translate, k: string) => t(`tags.kind_${ARTICLE_KINDS.includes(k as ArticleKind) ? k : 'publication'}`);
const stateNote: Partial<Record<ChipState, string>> = { zero: 'tags.no_items', other: 'tags.other_kind', cap: 'tags.cap' };

/**
 * A-193 (2)-(3), A-201 (1) (frame 22): the «Теги» PICKER - search, the section segment, «Популярні / А–Я», the chips grouped by section with
 * their counts (a long group folded: 8 + «ще N ›»), a toggle each; the first chosen chip fixes the section (the others grey), the same
 * section's chips that would give 0 grey (`tags/facets`), at most 20; the bottom bar «Вибрано N · Очистити» + «Показати N матеріалів».
 */
export function TagsPage() {
  const { t, lang, config } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useOwnParams(TAGS_PATH);
  const ids = parseIds(params.get('t'));
  const [q, setQ] = useState('');
  const [section, setSection] = useState<'all' | ArticleKind>('all');
  const [az, setAz] = useState(false);
  const [unfolded, setUnfolded] = useState<Set<string>>(() => new Set());
  const popular = useTagIndex(false);
  const alpha = useTagIndex(az);
  const facets = useFacets(ids, ALL_TIME);
  const { themes } = useTagThemes();
  if (config && config.features.tags_multi !== true) return <Navigate to={SECTIONS_PATH} replace />;
  const all = popular.list;
  const shownList = (az ? alpha.list : all) ?? all;
  const chosen = ids.map((id) => all?.find((x) => x.id === id)).filter((x): x is TagIndexItem => !!x);
  const setIds = (next: number[]) => setParams(next.length ? { t: next.join(',') } : {}, { replace: true });
  const toggle = (tag: TagIndexItem, st: ChipState) => {
    if (st === 'chosen') setIds(ids.filter((i) => i !== tag.id));
    else if (st === 'free') setIds([...ids, tag.id]);
  };
  const nq = normalize(q).trim();
  // A-215 (cloud_49 T5): the news tags grouped Події · Випробування · Люди (site order; a tag without a theme last, no heading); inside a
  // group the chosen order and the «ще N ›» fold as before
  const foldOf = (key: string, items: TagIndexItem[]) => {
    const fold = section === 'all' && !nq && items.length > FOLD_OVER && !unfolded.has(key);
    const visible = fold ? items.filter((x, i) => i < FOLD_SHOW || ids.includes(x.id)) : items;
    return { key, items: visible, hidden: items.length - visible.length };
  };
  const groups = (section === 'all' ? GROUP_ORDER : [section]).map((k) => {
    const items = (shownList ?? []).filter((x) => x.kind === k && (!nq || normalize(x.name).includes(nq)));
    const subs = k === 'news' ? byTheme(items, themes).map((g) => ({ name: g.theme?.name ?? null, ...foldOf(`news:${g.theme?.code ?? 'none'}`, g.items) }))
      : [{ name: null, ...foldOf(k, items) }];
    return { k, subs, n: items.length };
  }).filter((g) => g.n > 0);
  const n = ids.length && facets ? facets.count : null;
  const chip = (tag: TagIndexItem) => {
    const st = chipState(tag, chosen, facets);
    const off = st === 'zero' || st === 'other' || st === 'cap';
    const count = chipCount(tag, chosen, facets);
    const note = stateNote[st] ? t(stateNote[st]!) : null;
    return (
      <button key={tag.id} type="button" className={`tagchip${st === 'chosen' ? ' tagchip--on' : ''}${off ? ' tagchip--off' : ''}`} aria-pressed={st === 'chosen'}
        aria-disabled={off ? 'true' : undefined} onClick={() => toggle(tag, st)} data-testid={`tagchip-${tag.id}`} data-state={st}>
        {/* named by its OWN visible words (axe label-in-name): «Чернече життя, 23[, немає матеріалів]» - the pauses and the note for the ear */}
        {st === 'chosen' && <IonIcon icon={checkmark} className="tagchip__check" aria-hidden="true" />}
        <span><Hl text={tag.name} q={q} /></span><span className="sr-only">, </span><span className="tagchip__n">{count}</span>
        {note && <span className="sr-only">, {note}</span>}
      </button>
    );
  };
  const show = () => navigate(`${TAGS_LIST_PATH}?t=${ids.join(',')}`);
  return (
    <IonPage>
      <PageHeader title={t('tags.title')} />
      <IonContent>
        <div className="tags" data-testid="tags-picker">
          <SearchField value={q} placeholder={t('tags.find')} debounce={0} onIonInput={(e) => setQ(e.detail.value ?? '')} inputmode="search" data-testid="tags-search" />
          <IonSegment value={section} onIonChange={(e) => setSection(e.detail.value as 'all' | ArticleKind)} className="tags__segment" aria-label={t('tags.title')} data-testid="tags-section">
            {(['all', 'publication', 'video', 'news'] as const).map((k) => (
              <IonSegmentButton key={k} value={k} data-testid={`tags-sec-${k}`}><IonLabel>{k === 'all' ? t('tags.all') : t(`tags.kind_${k}`)}</IonLabel></IonSegmentButton>
            ))}
          </IonSegment>
          <div className="tags__order" role="group" aria-label={t('tags.order')}>
            <span aria-hidden="true">{t('tags.order')}</span>
            <button type="button" className={`tagchip tagchip--small${!az ? ' tagchip--sel' : ''}`} aria-pressed={!az} onClick={() => setAz(false)} data-testid="tags-popular">{t('tags.popular')}</button>
            <button type="button" className={`tagchip tagchip--small${az ? ' tagchip--sel' : ''}`} aria-pressed={az} onClick={() => setAz(true)} data-testid="tags-az">{t('tags.az')}</button>
          </div>
          {!all ? (popular.fail ? <NetNotice failure={popular.fail} onRetry={popular.retry} testId="tags-net" /> : <div className="empty"><Busy /></div>)
            : groups.length === 0 ? <p className="empty" data-testid="tags-none">{t('articles.nothing')}</p>
            : groups.map((g) => (
              <section key={g.k} className="tags__group" aria-labelledby={`tg-${g.k}`} data-testid={`tags-group-${g.k}`}>
                <h2 id={`tg-${g.k}`} className="tags__head">{kindWord(t, g.k)}</h2>
                {g.subs.map((sg) => (
                  <div key={sg.key} className="tags__sub" data-testid={`tags-sub-${sg.key}`}>
                    {sg.name && <h3 className="tags__subhead">{sg.name}</h3>}
                    <div className="tags__chips">
                      {sg.items.map(chip)}
                      {sg.hidden > 0 && <button type="button" className="tagchip tagchip--more" onClick={() => setUnfolded(new Set([...unfolded, sg.key]))} data-testid={`tags-more-${sg.key}`}>{t('tags.more_n', { n: sg.hidden })}</button>}
                    </div>
                  </div>
                ))}
              </section>
            ))}
        </div>
      </IonContent>
      {ids.length > 0 && (
        <IonFooter className="tags__bar" data-testid="tags-bar">
          <div className="tags__bar-in">
            <div className="tags__bar-left">
              <span role="status" data-testid="tags-chosen">{t('tags.chosen_n', { n: ids.length })}</span>
              <button type="button" className="rate-link" onClick={() => setIds([])} data-testid="tags-clear">{t('tags.clear')}</button>
            </div>
            <IonButton onClick={show} className="tags__show" data-testid="tags-show">{n != null ? tCount(t, lang, 'tags.show_items', n) : t('tags.show')}</IonButton>
          </div>
        </IonFooter>
      )}
    </IonPage>
  );
}

/** the chip's words of a period: «увесь час» / «30 днів» / «12 місяців» / «2026 р.» / «01.01.2026–31.03.2026» */
export function periodWords(t: Translate, p: Period): string {
  if (p.key === 'all') return t('tags.pv_all');
  if (p.key === 'days30' || p.key === 'months12') return t(`tags.pv_${p.key}`);
  if (p.key === 'year' && p.year) return t('tags.pv_year', { year: p.year });
  return `${p.start ? dotted(p.start) : '…'}–${p.end ? dotted(p.end) : '…'}`;
}

/**
 * A-193 (4), A-201 (1)-(2) (frames 23, 24): the «Теги» RESULT - the chosen tags (× each, «+ тема»), «усі» line for two or more, «Період» +
 * the sort (NO «Розділ»), the count in ONE kind, THE list code; «Поділитися»: one tag = its page, several = only the facets' `site_url`.
 */
export function TagsResultPage() {
  const { db, t, lang, config } = useApp();
  const wide = useWide();
  const navigate = useNavigate();
  const [params, setParams, mine] = useOwnParams(TAGS_LIST_PATH);
  const ids = parseIds(params.get('t'));
  const period = periodFromQuery(params);
  const shownId = params.get('a') ? Number(params.get('a')) : null;
  const sortParam = params.get('sort') as ArticleSort | null;
  const sorts = articleSorts(config?.features);
  const sort: ArticleSort = sortParam && sorts.includes(sortParam) ? sortParam : 'published';
  const [sheet, setSheet] = useState(false);
  const [one, setOne] = useState<{ id: number; url: string } | null>(null);
  const { list: index } = useTagIndex(false);
  const chosen = ids.map((id) => index?.find((x) => x.id === id) ?? null);
  const kind = kindOfChoice(chosen.filter((x): x is TagIndexItem => !!x));
  const listSort: ArticleSort = kind === 'news' && sort === 'rating' ? 'published' : sort; // A-179: news are not rated
  const facets = useFacets(ids, period, ids.length > 0);
  const key = `${ids.join(',')}|${lang}|${listSort}|${period.start ?? ''}|${period.end ?? ''}`;
  const tl = useTaggedList(key, (c) => taggedPage(db, lang, ids, period, listSort, c), () => savedTaggedAll(db, lang, ids, period));
  useEffect(() => { // one tag: THE tag screen's share (its site page, kept offline)
    if (ids.length !== 1) return undefined;
    let on = true;
    const id = ids[0];
    void cachedTag(db, id, lang).then((k) => { if (on && k) setOne({ id, url: k.site_url }); });
    fetchTag(db, id, lang).then((x) => { if (on && x) setOne({ id, url: x.site_url }); }, () => undefined);
    return () => { on = false; };
  }, [db, lang, ids.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const shareAt = shareOf(ids, one && one.id === ids[0] ? one.url : null, facets);
  const setQuery = (patch: { t?: number[]; p?: Period; sort?: ArticleSort; a?: number | null }) => {
    const nt = patch.t ?? ids, np = patch.p ?? period, ns = patch.sort ?? sort;
    const a = patch.a === undefined ? shownId : patch.a;
    const qs = `t=${nt.join(',')}${periodQuery(np)}${ns !== 'published' ? `&sort=${ns}` : ''}${a != null ? `&a=${a}` : ''}`;
    setParams(new URLSearchParams(qs), { replace: patch.a === undefined });
  };
  const mark = useReturnPlace(`tags|${key}`, shownId == null && !wide && !!tl.shown && tl.shown.items.length > 0);
  const sortSheet = useSortSheetFor(sorts, kind === 'news', sort, (s) => setQuery({ sort: s }));
  if (config && config.features.tags_multi !== true) return <Navigate to={SECTIONS_PATH} replace />;
  if (ids.length === 0) return mine ? <Navigate to={TAGS_PATH} replace /> : null;
  const remove = (id: number) => { const rest = ids.filter((i) => i !== id); if (rest.length === 0) navigate(TAGS_PATH, { replace: true }); else setQuery({ t: rest, a: null }); };
  const open = (a: number) => { if (!wide) mark(`arow-${a}`); setQuery({ a }); };
  const names = chosen.map((c) => c?.name ?? '…');
  const title = names.join(' + ');
  const list = (
    <div className="tagres" data-testid="tags-result">
      <div className="tagres__chips">
        {ids.map((id, i) => (
          <span key={id} className="tagchip tagchip--on tagchip--x" data-testid={`tagres-${id}`}>
            <span>{names[i]}</span>
            <button type="button" className="tagchip__x" onClick={() => remove(id)} aria-label={t('tags.remove', { name: names[i] })} data-testid={`tagres-x-${id}`}><IonIcon icon={close} aria-hidden="true" /></button>
          </span>
        ))}
        <button type="button" className="tagchip tagchip--more" onClick={() => navigate(`${TAGS_PATH}?t=${ids.join(',')}`)} data-testid="tagres-add" aria-label={t('tags.add')}>
          <IonIcon icon={addOutline} aria-hidden="true" />{t('tags.add').replace(/^\+\s*/, '')}
        </button>
      </div>
      {ids.length > 1 && <p className="tagres__all" data-testid="tagres-all">{allLine(t)}</p>}
      <div className="tagres__tools">
        <button type="button" className={`tagchip tagres__period${period.key !== 'all' ? ' tagchip--sel' : ''}`} onClick={() => setSheet(true)} data-testid="tagres-period" aria-haspopup="dialog">
          {t('tags.period_chip', { value: periodWords(t, period) })}<IonIcon icon={caretDown} aria-hidden="true" />
        </button>
        <button type="button" className="tagchip tagres__sort" onClick={sortSheet} data-testid="sort-open" data-sort={sort} aria-label={`${t('articles.sort')}: ${t(`articles.sort_${listSort}`)}`}>
          <IonIcon icon={swapVerticalOutline} aria-hidden="true" />{t(`articles.sort_${listSort}`)}
        </button>
      </div>
      <p className="tagres__count" data-testid="tagres-count" role="status">{facets ? tCount(t, lang, `tags.count_${kind}`, facets.count) : ''}</p>
      <TaggedListBody list={tl} offlineNote={t('tags.offline_many')} netTestId="tagres-net" offlineTestId="tagres-offline" onSelect={open} selected={wide ? shownId : null} />
      {shareAt && <ShareFooter title={title} url={shareAt} />}
      <FormSheet open={sheet} onClose={() => setSheet(false)} title={t('chron.period')} testId="tags-period">
        {sheet && <TagsPeriodBody ids={ids} period={period} years={facets?.years ?? []} onApply={(p) => { setSheet(false); setQuery({ p, a: null }); }} />}
      </FormSheet>
    </div>
  );
  const shareBtn = shareAt ? (
    <IonButton onClick={() => void shareUrl(title, shareAt)} aria-label={t('common.share')} data-testid="tagres-share"><IonIcon slot="icon-only" icon={shareSocialOutline} aria-hidden="true" /></IonButton>
  ) : null;
  if (shownId != null && !wide)
    return (
      <IonPage>
        <PageHeader title={t('articles.title')} fit end={<><TextSizeButtons /><ArticleStar id={shownId} /></>} />
        <IonContent><ArticleView key={shownId} id={shownId} /></IonContent>
      </IonPage>
    );
  return (
    <IonPage>
      <PageHeader title={t('tags.title')} fit end={<>{shareBtn}{wide && shownId != null && <><TextSizeButtons /><ArticleStar id={shownId} /></>}</>} />
      <SplitContent wide={wide} list={list} detailKey={shownId} detail={shownId != null ? <ArticleView key={shownId} id={shownId} /> : <div className="empty">{t('articles.pick')}</div>} />
    </IonPage>
  );
}

/** «Показано матеріали, де є **усі** вибрані теми» - the word in bold, the rest plain (one key with a slot) */
function allLine(t: Translate) {
  const [a, b] = t('tags.all_line').split('{all}');
  return <>{a}<strong>{t('tags.all_word')}</strong>{b}</>;
}

function useSortSheetFor(sorts: ArticleSort[], news: boolean, sort: ArticleSort, onPick: (s: ArticleSort) => void) {
  const sheet = useSortSheet();
  return () => sheet({ sorts, news, sort, onPick });
}

/** frame 24: THE period panel with the «Теги» rows - «Увесь час / 30 днів / 12 місяців», «Рік» (the facets' years with counts), «Свій період» */
function TagsPeriodBody({ ids, period, years, onApply }: { ids: number[]; period: Period; years: { year: number; count: number }[]; onApply: (p: Period) => void }) {
  const { t } = useApp();
  const [d, setD] = useState<Period>(period);
  const n = useFacets(ids, d)?.count ?? null; // the count of the EDITED period (one aborted-and-replaced request per edit)
  const quick: PanelChip[] = (['all', 'days30', 'months12'] as const).map((k) => ({
    key: k, label: k === 'all' ? t('tags.q_all') : t(`tags.pv_${k}`), on: d.key === k, onClick: () => setD(quickPeriod(k)), testId: `tags-q-${k}` }));
  const yearChips: PanelChip[] = useMemo(() => years.map((y) => ({
    key: String(y.year), label: <>{y.year} <span className="tagchip__n">{y.count}</span></>, on: d.key === 'year' && d.year === y.year, disabled: y.count === 0,
    onClick: () => setD(yearPeriod(y.year)), testId: `tags-year-${y.year}`, aria: `${y.year}, ${y.count}` })), [years, d]);
  return (
    <PeriodPanel rows={[{ chips: quick }, ...(yearChips.length ? [{ heading: t('tags.year'), chips: yearChips }] : [])]} datesHeading={t('tags.custom')}
      start={d.start} end={d.end} prefix="tags" onStart={(v) => setD(customPeriod(v, d.end))} onEnd={(v) => setD(customPeriod(d.start, v))}
      secondary={{ label: t('tags.reset'), onClick: () => onApply(ALL_TIME), testId: 'tags-period-reset' }}
      primary={{ label: n != null ? t('tags.show_n', { n }) : t('tags.show'), onClick: () => onApply(d), testId: 'tags-period-done' }} />
  );
}
