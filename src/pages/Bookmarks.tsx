import { IonButton, IonContent, IonIcon, IonPage, useIonAlert } from '@ionic/react';
import { addOutline, ellipsisVertical } from 'ionicons/icons';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BIBLE_PATH, OPENED_FROM } from '@/app/nav';
import { FormSheet } from '@/components/FormSheet';
import { PageHeader } from '@/components/PageHeader';
import { useToast } from '@/components/toast';
import { useBookmarkActs } from '@/components/bible/bookmarkActs';
import { BookmarkForm, draftRow, editDraft, freeScopes, newDraft, type Draft } from '@/components/bible/BookmarkForm';
import { BookmarkDots, Ribbon, TodayMark, placeOf, useOpenBookmark, usePlaces } from '@/components/bible/Bookmarks';
import { doneOf, fitsRule, localDay, optinaOff, optinaRows, portionOf, RULE, rulePair, startOf, type RuleScope } from '@/data/bible/bookmarks';
import { tCount, pluralKey } from '@/i18n';
import { useApp } from '@/state/AppContext';
import { useBookmarks } from '@/state/bookmarks';
import { useQuoteTools } from '@/pages/Quotes';

/**
 * cloud_51 T10 (A-264 (9)(10)): «Мої закладки» - cards (ribbon, name, «далі Мф. 11», today's mark, ⋮), the scope's bar + «10 з 89 глав» (the
 * chapters BEFORE the place), the last moved first. ⋯ = the copy file's two items (the quotes' own).
 * cloud_52 T1 (A-270): ONE order with 0 and with N bookmarks - the lead line, the cards, «+ Нова закладка», the Optina card, a hairline, the
 * explanation. ONE form (BookmarkForm) for a new one and for the settings. The Optina rule: the person chooses its two bookmarks, sees it is on,
 * changes them or turns it off (asked each time what becomes of the two).
 */
const now = (): number => Date.now();
export function BookmarksPage() {
  const { t, lang } = useApp();
  const { all } = useBookmarks();
  const { act, remove } = useBookmarkActs();
  const P = usePlaces();
  const m = P.m, today = localDay();
  const navigate = useNavigate();
  const toast = useToast();
  const open = useOpenBookmark();
  const [alert] = useIonAlert();
  const tools = useQuoteTools(true);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pick, setPick] = useState<Record<RuleScope, number | null> | null>(null);
  const word = (s: string) => t(`bookmarks.name_${s}`);
  const scopes = freeScopes(all);

  // «Вибрати інше місце ›» = today's way to the text, once the sheet has gone (its didDismiss)
  const next = useRef<(() => void) | null>(null);
  const closed = () => { setDraft(null); const f = next.current; next.current = null; f?.(); };
  const other = () => { next.current = () => { navigate(BIBLE_PATH, { state: OPENED_FROM }); toast(t('bookmarks.pick_hint'), { testId: 'bm-hint' }); }; setDraft(null); };
  const save = () => {
    if (!draft || !m) return;
    const b = draftRow(draft, startOf(m, draft.scope), all, word, now());
    if (!b) return;
    void act({ put: [b], after: () => setDraft(null), ...(draft.was ? {} : { say: t('bookmarks.added', { name: b.name, place: P.ch(b) }), undo: { drop: [b.id] } }) });
  };

  const pair = rulePair(all);
  const quoted = pair ? [pair.gospel, pair.apostol].map((b) => `«${b.name}»`) : [];
  const choose = () => setPick(pair ? { gospel: pair.gospel.id, apostol: pair.apostol.id }
    : { gospel: all.find((b) => b.scope === 'gospel')?.id ?? null, apostol: all.find((b) => b.scope === 'apostol')?.id ?? null });
  const begin = () => {
    if (pick && m) void act({ put: optinaRows(m, all, pick, { gospel: word('gospel'), apostol: word('apostol') }, (name) => t('bookmarks.optina_name', { name }), now()), after: () => setPick(null) });
  };
  const turnOff = () => {
    if (!pair) return;
    const rows = [pair.gospel, pair.apostol];
    void alert({
      header: t('bookmarks.off_q'), message: t('bookmarks.off_text', { names: quoted.join(', ') }), htmlAttributes: { 'data-testid': 'bm-off' },
      buttons: [
        { text: t('bookmarks.off_keep'), htmlAttributes: { 'data-testid': 'bm-off-keep' }, handler: () => void act({ put: optinaOff(all), say: t('bookmarks.off_kept'), undo: { put: rows } }) },
        { text: t('bookmarks.off_drop'), role: 'destructive', htmlAttributes: { 'data-testid': 'bm-off-drop' }, handler: () => void act({ drop: rows.map((b) => b.id), say: t('bookmarks.off_dropped'), undo: { put: rows } }) },
        { text: t('common.cancel'), role: 'cancel', htmlAttributes: { 'data-testid': 'bm-off-cancel' } },
      ],
    });
  };
  const chapters = (n: number) => tCount(t, lang, 'scripture.chapters_n', n).replace(/ /g, '\u00a0'); // C3: «1 глава» never apart
  return (
    <IonPage>
      <PageHeader title={t('bookmarks.title')} end={<IonButton fill="clear" onClick={tools.menu} aria-label={t('quotes.menu_a11y')} data-testid="bm-page-menu"><IonIcon slot="icon-only" icon={ellipsisVertical} aria-hidden="true" /></IonButton>} />
      <IonContent>
        <div className="bm-page" data-testid="bm-page">
          <p className="bm-note">{t(all.length ? 'bookmarks.list_lead' : 'bookmarks.none_yet')}</p>
          {m && all.map((b) => {
            const d = doneOf(m, b), p = portionOf(m, b, today);
            return (
              <div key={b.id} className="bm-card" data-testid="bm-card">
                <div className="bm-card__top">
                  <div className="bm-card__main">
                    <button type="button" className="bm-card__go" onClick={() => open(b)} data-testid="bm-card-go">
                      <span className={`bm-tone--${b.color}`}><Ribbon c={b.color} s={28} /></span>
                      <span className="bm-card__t"><b>{b.name}</b><span>{t('bookmarks.next', { place: placeOf(P, b) })}</span></span>
                    </button>
                    <TodayMark b={b} />
                  </div>
                  <BookmarkDots b={b} onTap={() => setDraft(editDraft(b))} />
                </div>
                {d && <div className="bm-bar" aria-hidden="true"><i className={`bm-tone--${b.color}`} style={{ width: `${(d.n / d.of) * 100}%` }} /></div>}
                {(d || p > 0) && <p className="bm-card__sub">{[d ? t(pluralKey(d.of, lang) === 'one' ? 'bookmarks.progress_one' : 'bookmarks.progress', { n: d.n, m: d.of }) : '',
                  p ? t('bookmarks.per_day', { chapters: chapters(p) }) : ''].filter(Boolean).join(' · ')}</p>}
              </div>
            );
          })}
          <button type="button" className="bm-add bm-add--page" onClick={() => setDraft(newDraft(all, scopes))} data-testid="bm-page-add"><IonIcon icon={addOutline} aria-hidden="true" />{t('bookmarks.new')}</button>
          <section className="bm-card bm-opt" aria-labelledby="bm-opt-h" data-testid="bm-optina">
            <h2 id="bm-opt-h">{t(pair ? 'bookmarks.optina_on' : 'bookmarks.optina_h')}</h2>
            <p>{pair && m ? t('bookmarks.optina_day', { list: [pair.gospel, pair.apostol].map((b, i) => `${quoted[i]}: ${chapters(portionOf(m, b, today))}`).join(', ') }) : t('bookmarks.optina')}</p>
            <div className="bm-opt__acts">
              <IonButton fill="outline" onClick={choose} data-testid="bm-optina-pick">{t(pair ? 'bookmarks.optina_change' : 'bookmarks.optina_pick')}</IonButton>
              {pair && <IonButton fill="clear" onClick={turnOff} data-testid="bm-optina-off">{t('bookmarks.optina_off')}</IonButton>}
            </div>
          </section>
          <section className="bm-about" aria-labelledby="bm-about-h" data-testid="bm-about">
            <h2 id="bm-about-h"><Ribbon c="cur" s={24} fill={false} /><span>{t('bookmarks.empty_h')}</span></h2>
            <p>{t('bookmarks.empty')}</p><p>{t('bookmarks.vs_quote')}</p><p>{t('bookmarks.missed')}</p>
          </section>
        </div>
        {tools.node}
        <FormSheet open={!!draft} onClose={closed} onDone={save} title={t(draft?.was ? 'bookmarks.edit' : 'bookmarks.new')} testId={draft?.was ? 'bm-edit' : 'bm-new'} done={t('chron.done')} cancel={t('common.cancel')}>
          {draft && <BookmarkForm d={draft} set={setDraft} scopes={scopes} all={all} onDelete={(b) => void remove(b, () => setDraft(null))}
            start={!draft.was && m && <p className="bm-sub bm-start-at" data-testid="bm-start-at">{t('bookmarks.starts_at', { place: placeOf(P, startOf(m, draft.scope)) })}{' '}
              <button type="button" className="bm-link" onClick={other} data-testid="bm-other-place">{t('bookmarks.other_place')}</button></p>} />}
        </FormSheet>
        <FormSheet open={!!pick} onClose={() => setPick(null)} onDone={begin} title={t('bookmarks.optina_title')} testId="bm-opt" done={t(pair ? 'chron.done' : 'bookmarks.optina_start')} cancel={t('common.cancel')}>
          {pick && m && <>
            <p className="bm-sub">{t('bookmarks.optina_lead')}</p>
            {RULE.map(([s]) => (
              <div key={s} role="radiogroup" aria-labelledby={`bm-opt-${s}`}>
                <span className="rpanel__label bm-lab" id={`bm-opt-${s}`}>{t(s === 'gospel' ? 'bookmarks.optina_g' : 'bookmarks.optina_a')}</span>
                {[...all.filter((b) => fitsRule(m, b, s)), null].map((b, i) => (
                  <button key={b?.id ?? 0} type="button" role="radio" aria-checked={pick[s] === (b?.id ?? null)} className="bm-pickrow" onClick={() => setPick({ ...pick, [s]: b?.id ?? null })}
                    data-testid={`bm-opt-${s}-${b ? i : 'new'}`}>
                    <i aria-hidden="true" />{b && <Ribbon c={b.color} s={24} />}
                    <span><b>{b ? b.name : t('bookmarks.new')}</b><small>{t(b ? 'bookmarks.go_on' : 'bookmarks.from_start', { place: placeOf(P, b ?? startOf(m, s)) })}</small></span>
                  </button>
                ))}
              </div>
            ))}
          </>}
        </FormSheet>
      </IonContent>
    </IonPage>
  );
}
