import { IonIcon } from '@ionic/react';
import { star, starOutline } from 'ionicons/icons';
import { useRef, useState } from 'react';
import type { Article, RatingAnswer } from '@/data/api/types';
import { ApiError } from '@/data/api/client';
import { LOW_RATING, changeRating, rateArticle, removeRating } from '@/data/repo/articles';
import { castFailureNow, castMessage } from '@/data/repo/cast';
import { online } from '@/native/network';
import { useApp } from '@/state/AppContext';
import { useToast } from './toast';
import { Spoken } from './Spoken';
import { ReasonSheet } from './ReasonSheet';

type Mode = 'idle' | 'change' | 'confirm';

/**
 * The article's rating line (A-66 the reader's own stars lit, A-78 the star token) + R-70 (cloud_47, InokSite 553 / 530 (4), boards 02 / 03):
 * with an own rating - «Ваша оцінка: 4», the lit stars, the average, and «Змінити» · «Прибрати». «Змінити» = the stars active again («Оберіть
 * нову оцінку», «Скасувати»; the same value = nothing sent); «Прибрати» = the inline question «Прибрати вашу оцінку? Так · Ні» (no system
 * dialog). A 1 or 2 (a cast or a change) opens «Що не так?» FIRST. Results: a toast, the average from the answer, `mine` kept (0 = none);
 * 409 `none` = no rating there: the stars active, silently. Failures = THE cast lines (A-125) with «Повторити»; offline «Змінити» /
 * «Прибрати» say so at once.
 */
export function RatingLine({ a, mine, setMine, onRating }: { a: Article; mine: number | null; setMine: (m: number | null) => void; onRating: (r: Article['rating']) => void }) {
  const { db, t, lang } = useApp();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>('idle');
  const [low, setLow] = useState<{ value: number; change: boolean } | null>(null); // «Що не так?» open for this value
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const root = useRef<HTMLElement>(null);
  const focus = (sel: string) => window.setTimeout(() => root.current?.querySelector<HTMLElement>(sel)?.focus(), 50);

  const failed = async (e: unknown, retry: () => void) => {
    const f = await castFailureNow(e);
    toast(t(castMessage(f, 'rating')), { cssClass: 'rating-toast', testId: 'rating-toast', ...(f === 'offline' || f === 'unreachable' ? { duration: 6000, action: { text: t('net.retry'), handler: retry } } : {}) });
  };
  const took = (ans: RatingAnswer) => { setMine(ans.mine || null); if (ans.rating) onRating(ans.rating); };

  const send = async (value: number, change: boolean, reason?: string): Promise<void> => {
    setBusy(true);
    try {
      const ans = await (change ? changeRating(db, a, value, lang, reason) : rateArticle(db, a, value, lang, reason));
      took(ans); setLow(null); setWhy(null); setMode('idle');
      if (change && ans.mine) toast(t('articles.changed', { n: ans.mine }), { testId: 'rating-done' });
      focus(ans.mine ? '[data-testid="rate-change"]' : '[data-testid="star-1"]');
    } catch (e) {
      // R-70: 400 `reason` (should not happen - the sheet asks it first): the sheet stays with the site's own words
      if (e instanceof ApiError && e.status === 400 && e.code === 'reason') { setLow({ value, change }); setWhy(String(e.body?.message || '') || t('why.text')); return; }
      // R-70: 409 `none` on a change = this install has no rating there: nothing to change, the stars free (silently)
      if (e instanceof ApiError && e.status === 409 && e.code === 'none') { setMine(null); setLow(null); setMode('idle'); return; }
      setLow(null);
      await failed(e, () => void send(value, change, reason));
    } finally { setBusy(false); }
  };
  const tap = (v: number) => {
    const change = mode === 'change';
    if (change && v === mine) { setMode('idle'); return; } // the same value = no request
    if (v <= LOW_RATING) { setWhy(null); setLow({ value: v, change }); return; } // «Що не так?» first (530 (4))
    void send(v, change);
  };
  const remove = async () => {
    setBusy(true);
    try {
      const ans = await removeRating(db, a, lang);
      took(ans); setMode('idle');
      toast(t('articles.removed'), { testId: 'rating-done' });
      focus('[data-testid="star-1"]');
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.code === 'none') { setMine(null); setMode('idle'); return; }
      await failed(e, () => void remove());
    } finally { setBusy(false); }
  };
  // A-130 (offline table T8): «Змінити» / «Прибрати» without a network = the offline line + «Повторити» at once (nothing opens)
  const whenOnline = async (go: () => void) => { if (await online()) go(); else await failed(new TypeError('offline'), () => void whenOnline(go)); };

  const active = mine == null || mode === 'change';
  const lit = mine ?? 0; // board 02: in «Змінити» his stars stay lit, his value framed and focused
  const avg = a.rating && a.rating.count > 0 ? a.rating.value.toLocaleString(lang, { maximumFractionDigits: 1 }) : null;
  const label = mode === 'change' ? t('articles.choose_new') : mine ? t('articles.your_rating', { n: mine }) : t('articles.rate');
  return (
    <section ref={root} className="aview__rate" data-testid="rating" data-mode={mode}>
      <span data-testid="rating-label">{label}</span>
      {mode !== 'confirm' && (
        <span className="aview__stars" role="group" aria-label={label}>
          {[1, 2, 3, 4, 5].map((v) => (
            <button key={v} type="button" disabled={!active || busy} onClick={() => tap(v)} aria-label={t('a11y.star', { v })} data-testid={`star-${v}`}
              data-lit={lit >= v ? '1' : '0'} aria-pressed={mode === 'change' && v === mine ? true : undefined} className={mode === 'change' && v === mine ? 'aview__star--was' : undefined}>
              {/* A-66: the buttons light ONLY the reader's own rating (never the average) */}
              <IonIcon icon={lit >= v ? star : starOutline} aria-hidden="true" />
            </button>
          ))}
        </span>
      )}
      {avg && <Spoken className="aview__avg" say={t('a11y.rating', { v: avg, n: a.rating!.count })}>{avg} ({a.rating!.count})</Spoken>}
      {mine != null && mode === 'idle' && (
        <span className="rate-actions">
          <button type="button" className="rate-link" onClick={() => void whenOnline(() => { setMode('change'); focus(`[data-testid="star-${mine}"]`); })} aria-label={t('articles.change_a11y')} data-testid="rate-change">{t('articles.change')}</button>
          <span aria-hidden="true">·</span>
          <button type="button" className="rate-link" onClick={() => void whenOnline(() => { setMode('confirm'); focus('[data-testid="rate-yes"]'); })} aria-label={t('articles.remove_a11y')} data-testid="rate-remove">{t('articles.remove')}</button>
        </span>
      )}
      {mode === 'change' && (
        <span className="rate-actions"><button type="button" className="rate-link" onClick={() => { setMode('idle'); focus('[data-testid="rate-change"]'); }} data-testid="rate-cancel">{t('common.cancel')}</button></span>
      )}
      {mode === 'confirm' && (
        <span className="rate-actions" role="group" aria-label={t('articles.remove_ask')}>
          <strong className="rate-ask">{t('articles.remove_ask')}</strong>
          <button type="button" className="rate-link" disabled={busy} onClick={() => void remove()} data-testid="rate-yes">{t('common.yes')}</button>
          <span aria-hidden="true">·</span>
          <button type="button" className="rate-link" onClick={() => { setMode('idle'); focus('[data-testid="rate-remove"]'); }} data-testid="rate-no">{t('common.no')}</button>
        </span>
      )}
      <ReasonSheet open={low != null} busy={busy} error={why} onCancel={() => { setLow(null); setWhy(null); }} onSend={(r) => low && void send(low.value, low.change, r)} />
    </section>
  );
}
