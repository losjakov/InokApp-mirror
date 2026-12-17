import { IonButton, IonContent, IonIcon, IonPage, useIonActionSheet, useIonAlert } from '@ionic/react';
import { addOutline, ellipsisVertical } from 'ionicons/icons';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { useToast } from '@/components/toast';
import { Ribbon, TodayMark, placeOf, useOpenBookmark, usePlaces } from '@/components/bible/Bookmarks';
import { COLORS, doneOf, optinaSet, portionOf, localDay, type Bookmark } from '@/data/bible/bookmarks';
import { tCount, pluralKey } from '@/i18n';
import { useApp } from '@/state/AppContext';
import { useBookmarks } from '@/state/bookmarks';
import { useQuoteTools } from '@/pages/Quotes';

/**
 * cloud_51 T10 (A-264 (9)(10)): «Мої закладки» - cards (ribbon, name, «далі Мф. 11», today's mark, ⋮), the scope's bar + «10 з 89 глав» (the
 * chapters BEFORE the place), the last moved first; «+ Нова закладка» -> Scripture's start page with the hint; empty = the explanation + the
 * Optina card; with bookmarks the Optina card stands UNDER the list until the rule is on. ⋯ = the copy file's two items (the quotes' own).
 */
export function BookmarksPage() {
  const { t, lang } = useApp();
  const { all, save, drop } = useBookmarks();
  const P = usePlaces();
  const navigate = useNavigate();
  const toast = useToast();
  const open = useOpenBookmark();
  const [sheet] = useIonActionSheet();
  const [alert] = useIonAlert();
  const tools = useQuoteTools(true);
  const optina = () => {
    for (const b of optinaSet(all, { gospel: t('bookmarks.name_gospel'), apostol: t('bookmarks.name_apostol') }, Date.now())) void save(b);
  };
  const rename = (b: Bookmark) => void alert({
    header: t('bookmarks.rename'), inputs: [{ name: 'n', value: b.name, attributes: { maxlength: 40, 'aria-label': t('bookmarks.name') } }],
    htmlAttributes: { 'data-testid': 'bm-rename' },
    buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t('chron.done'), handler: (v: { n?: string }) => { const n = (v.n ?? '').trim().slice(0, 40); if (n) void save({ ...b, name: n }); } }],
  });
  const pick = (head: string, opts: { text: string; on: boolean; set(): void }[]) => void sheet({
    header: head, htmlAttributes: { 'data-testid': 'bm-pick' },
    buttons: [...opts.map((o) => ({ text: `${o.on ? '✓ ' : ''}${o.text}`, handler: o.set })), { text: t('common.cancel'), role: 'cancel' }],
  });
  const menu = (b: Bookmark) => void sheet({
    header: b.name, htmlAttributes: { 'data-testid': 'bm-menu' },
    buttons: [
      { text: t('bookmarks.rename'), handler: () => rename(b) },
      { text: t('bookmarks.color'), handler: () => pick(t('bookmarks.color'), COLORS.map((c) => ({ text: t(`bookmarks.color_${c}`), on: b.color === c, set: () => void save({ ...b, color: c }) }))) },
      { text: t('bookmarks.portion'), handler: () => pick(t('bookmarks.portion'), [0, 1, 2, 3].map((n) => ({ text: t(`bookmarks.portion_${n}`), on: b.portion === n, set: () => void save({ ...b, portion: n }) }))) },
      { text: t('bookmarks.delete'), role: 'destructive', handler: () => { void drop(b.id); toast(t('bookmarks.deleted', { name: b.name }), { testId: 'bm-toast', action: { text: t('bookmarks.undo'), handler: () => void save(b) } }); } },
      { text: t('common.cancel'), role: 'cancel' },
    ],
  });
  const ruleOn = all.some((b) => b.rule === 'optina');
  const Opt = (
    <section className="bm-card bm-opt" aria-labelledby="bm-opt-h" data-testid="bm-optina">
      <h2 id="bm-opt-h">{t('bookmarks.optina_h')}</h2>
      <p>{t('bookmarks.optina')}</p>
      <IonButton fill="outline" onClick={optina} data-testid="bm-optina-go">{t('bookmarks.optina_go')}</IonButton>
    </section>
  );
  const m = P.m, today = localDay();
  return (
    <IonPage>
      <PageHeader title={t('bookmarks.title')} end={<IonButton fill="clear" onClick={tools.menu} aria-label={t('quotes.menu_a11y')} data-testid="bm-page-menu"><IonIcon slot="icon-only" icon={ellipsisVertical} aria-hidden="true" /></IonButton>} />
      <IonContent>
        <div className="bm-page" data-testid="bm-page">
          {all.length === 0 ? (
            <>
              <div className="bm-empty"><Ribbon c="cur" s={52} fill={false} /><h2>{t('bookmarks.empty_h')}</h2><p>{t('bookmarks.empty')}</p></div>
              {Opt}
              <p className="bm-note">{t('bookmarks.vs_quote')}</p>
            </>
          ) : (
            <>
              <p className="bm-note">{t('bookmarks.list_lead')}</p>
              {m && all.map((b) => {
                const d = doneOf(m, b), p = portionOf(m, b, today);
                return (
                  <div key={b.id} className="bm-card" data-testid="bm-card">
                    <div className="bm-card__top">
                      <button type="button" className="bm-card__go" onClick={() => open(b)} data-testid="bm-card-go">
                        <span className={`bm-tone--${b.color}`}><Ribbon c={b.color} s={28} /></span>
                        <span className="bm-card__t"><b>{b.name}</b><span>{t('bookmarks.next', { place: placeOf(P, b) })}</span></span>
                      </button>
                      <TodayMark b={b} />
                      <button type="button" className="bm-dots" aria-label={`${b.name}: ${t('quotes.menu_a11y')}`} onClick={() => menu(b)} data-testid="bm-dots"><IonIcon icon={ellipsisVertical} aria-hidden="true" /></button>
                    </div>
                    {d && <div className="bm-bar" aria-hidden="true"><i className={`bm-tone--${b.color}`} style={{ width: `${(d.n / d.of) * 100}%` }} /></div>}
                    <p className="bm-card__sub">{[d ? t(pluralKey(d.of, lang) === 'one' ? 'bookmarks.progress_one' : 'bookmarks.progress', { n: d.n, m: d.of }) : '',
                      p ? t('bookmarks.per_day', { chapters: tCount(t, lang, 'scripture.chapters_n', p) }) : ''].filter(Boolean).join(' · ')}</p>
                  </div>
                );
              })}
              <button type="button" className="bm-add bm-add--page" onClick={() => { navigate('/bible'); toast(t('bookmarks.pick_hint'), { testId: 'bm-hint' }); }} data-testid="bm-page-add">
                <IonIcon icon={addOutline} aria-hidden="true" />{t('bookmarks.new')}</button>
              {!ruleOn && Opt}
              <p className="bm-note">{t('bookmarks.missed')}</p>
            </>
          )}
        </div>
        {tools.node}
      </IonContent>
    </IonPage>
  );
}
