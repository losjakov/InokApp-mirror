import { IonList } from '@ionic/react';
import { useEffect, useState } from 'react';
import type { Article, ArticlesPage } from '@/data/api/types';
import { mergePage } from '@/data/repo/articles';
import { netFailure, type NetFailure } from '@/data/netFailure';
import { useApp } from '@/state/AppContext';
import { ArticleRow } from './ArticleRow';
import { Busy } from './Busy';
import { MoreButton } from './MoreButton';
import { NetNotice } from './NetNotice';
import { StatusNote } from './StatusNote';

type Shown = { key: string; items: Article[]; next: string | null; offline: boolean };

/**
 * R-69 / R-77: THE paged list of a tag screen (one tag - TagPage; several - the «Теги» result): the first page by `load(null)`, more only on
 * «Показати більше» (a page is heavy, never prefetched); no answer = the saved items (`saved()`) under the offline note, none = THE «why»
 * with «Повторити». `key` = the list's identity (a new key = a new list).
 */
export function useTaggedList(key: string, load: (cursor: string | null) => Promise<ArticlesPage>, saved: () => Promise<Article[]>) {
  const [rows, setRows] = useState<Shown | null>(null);
  const [fail, setFail] = useState<NetFailure | null>(null);
  const [more, setMore] = useState(false);
  const [moreFail, setMoreFail] = useState<NetFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let on = true;
    load(null)
      .then((p) => { if (on) { setRows({ key, items: p.items, next: p.next, offline: false }); setFail(null); } })
      .catch(async (e) => { // offline / no answer: the saved items (A-130) - none = THE «why» with «Повторити»
        const kept = await saved();
        if (!on) return;
        if (kept.length) setRows({ key, items: kept, next: null, offline: true }); else { setRows({ key, items: [], next: null, offline: true }); setFail(await netFailure(e)); }
      });
    return () => { on = false; };
  }, [key, attempt]); // eslint-disable-line react-hooks/exhaustive-deps -- `key` names everything `load` / `saved` read
  const shown = rows?.key === key ? rows : null;
  const loadMore = async () => {
    if (!shown?.next) return;
    setMore(true); setMoreFail(null);
    try { const p = await load(shown.next); setRows({ ...shown, items: mergePage(shown.items, p.items), next: p.next }); }
    catch (e) { setMoreFail(await netFailure(e)); } finally { setMore(false); }
  };
  const retry = () => { setFail(null); setRows(null); setAttempt((n) => n + 1); };
  return { shown, fail, more, moreFail, loadMore, retry, attempt };
}

/** the list's body: the offline note, the rows (THE ArticleRow), «Показати більше», the «why» notices */
export function TaggedListBody({ list, offlineNote, netTestId, offlineTestId, onSelect, selected }: {
  list: ReturnType<typeof useTaggedList>; offlineNote: string; netTestId: string; offlineTestId: string; onSelect: (id: number) => void; selected: number | null;
}) {
  const { t } = useApp();
  const { shown, fail, more, moreFail, loadMore, retry } = list;
  return (
    <>
      <StatusNote text={shown?.offline && shown.items.length > 0 ? offlineNote : false} testId={offlineTestId} />
      {!shown ? <div className="empty"><Busy /></div> : shown.items.length === 0 ? <NetNotice failure={fail} onRetry={retry} testId={netTestId} /> : (
        <IonList data-testid="articles">
          {shown.items.map((a) => <ArticleRow key={a.id} a={a} onSelect={onSelect} selected={a.id === selected} mixed={false} />)}
        </IonList>
      )}
      {shown?.next && <MoreButton label={t('articles.more')} busy={more} onClick={loadMore} testId="articles-more" />}
      <NetNotice failure={moreFail} onRetry={() => void loadMore()} testId="articles-more-net" />
    </>
  );
}
