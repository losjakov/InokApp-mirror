import { IonIcon, useIonActionSheet } from '@ionic/react';
import type { Translate } from '@/i18n';
import type { BibleManifest } from '@/data/bible/types';
import { chatbubbleOutline, copyOutline, ellipsisHorizontal, shareOutline, shareSocialOutline } from 'ionicons/icons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useApp } from '@/state/AppContext';
import { quoteFrom, quoteShareText, type NewQuote, type Quote } from '@/data/repo/quotes';
import { copyText, shareTextLink } from '@/native/intents';
import { isIos } from '@/native/platform';
import { canTranslate, translateText } from '@/native/quoteMenu';

/**
 * A-246 (cloud_50): ONE action list with ONE icon set for the selection bar (a selection inside a reading text) and the verse bar (picked
 * verse numbers): Копіювати · В цитати (the main one) · З коментарем · Поділитися · Ще (⋯: Виділити все - a selection only; the search by
 * context - A-247, the Scripture's for selected WORDS only: a whole verse finds itself, A-287; Перекласти - only where the phone has a translator). Icon + the word under it; 48 dp targets.
 */
export type TextKind = 'scripture' | 'publication';
export interface Acts { copy(): void; add(): void; comment(): void; share(): void; words(): string; selectAll?: () => void; kind: TextKind }

/** the app's ❝ (two filled marks) as an icon the size of the others */
const Q_ICON = (
  <svg className="selbar__q" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
    <path fill="currentColor" d="M10.2 5.2C6 6.6 3.5 9.7 3.5 13.9v4.9h6.4v-6.4H6.9c.2-2.4 1.6-4.1 4-5.1zm10 0c-4.2 1.4-6.7 4.5-6.7 8.7v4.9h6.4v-6.4h-3c.2-2.4 1.6-4.1 4-5.1z" />
  </svg>
);
function Btn({ icon, word, main, onClick, testId }: { icon: ReactNode; word: string; main?: boolean; onClick(): void; testId: string }) {
  return (
    <button type="button" className={`selbar__btn${main ? ' selbar__btn--main' : ''}`} onClick={onClick} data-testid={testId}>
      <span className="selbar__icon">{icon}</span><span className="selbar__word">{word}</span>
    </button>
  );
}
/** «Шукати в публікаціях»: the server takes <= 64 characters - the words cut at a word boundary (R-44) */
export const searchWords = (s: string, max = 64): string => {
  const w = s.replace(/\s+/g, ' ').trim();
  if (w.length <= max) return w;
  const cut = w.slice(0, max + 1); const sp = cut.lastIndexOf(' ');
  return (sp > 0 ? cut.slice(0, sp) : w.slice(0, max)).trim();
};

export function ActionRow({ acts, testId }: { acts: Acts; testId: string }) {
  const { t } = useApp();
  const navigate = useNavigate();
  const [sheet] = useIonActionSheet();
  const items: { text: string; handler(): void; testId: string }[] = [];
  if (acts.selectAll) items.push({ text: t('sel.select_all'), handler: acts.selectAll, testId: 'select-all' });
  if (acts.kind === 'scripture' && acts.selectAll) items.push({ text: t('sel.search_scripture'), handler: () => navigate('/bible/search', { state: { q: acts.words() } }), testId: 'search' });
  if (acts.kind === 'publication') items.push({ text: t('sel.search_articles'), handler: () => navigate('/articles', { state: { find: searchWords(acts.words()) } }), testId: 'search' });
  if (canTranslate()) items.push({ text: t('sel.translate'), handler: () => void translateText(acts.words()), testId: 'translate' });
  const more = () => {
    void sheet({ header: t('tabs.more'), cssClass: 'selbar-more', htmlAttributes: { 'data-testid': `${testId}-more-sheet` },
      buttons: [...items.map((x) => ({ text: x.text, handler: x.handler, htmlAttributes: { 'data-testid': `${testId}-${x.testId}` } })),
        { text: t('common.close'), role: 'cancel' }] });
  };
  return (
    <div className="selbar__acts">
      <Btn icon={<IonIcon icon={copyOutline} aria-hidden="true" />} word={t('card.copy')} onClick={acts.copy} testId={`${testId}-copy`} />
      <Btn icon={Q_ICON} word={t('quotes.menu_item')} main onClick={acts.add} testId={`${testId}-add`} />
      <Btn icon={<IonIcon icon={chatbubbleOutline} aria-hidden="true" />} word={t('quotes.with_comment')} onClick={acts.comment} testId={`${testId}-comment`} />
      <Btn icon={<IonIcon icon={isIos() ? shareOutline : shareSocialOutline} aria-hidden="true" />} word={t('common.share')} onClick={acts.share} testId={`${testId}-share`} />
      {items.length > 0 && <Btn icon={<IonIcon icon={ellipsisHorizontal} aria-hidden="true" />} word={t('tabs.more')} onClick={more} testId={`${testId}-more`} />}{/* nothing behind it = no button */}
    </div>
  );
}

/** A-234's composer for a quote not yet saved: the words + «— place» + the exact link (no comments) */
export function shareNew(q: NewQuote, t: Translate, m: Pick<BibleManifest, 'texts'> | null): Promise<void> {
  const full = { ...q, kind: q.anchor.kind, comments: [] } as unknown as Quote;
  return shareTextLink(t('quotes.share_title'), quoteShareText(full, quoteFrom(full, t, m), false), q.url);
}
export async function copyWords(words: string, done: () => void): Promise<void> { if (await copyText(words)) done(); }

/**
 * the floating selection bar: BELOW the selection (above it when there is no room), never over the selected words, inside the safe area; it
 * hides while the selection's rects move (scroll / a handle dragged) and returns where they stop; a tap outside collapses the selection =
 * closes it; Back closes it first. Plain fixed positioning from the range's client rects (no anchor positioning / :has() / inert: WebView 98).
 */
const GAP = 30; // below the Android handles
export function SelectionBar({ range, acts, onClose }: { range: () => Range | null; acts: Acts; onClose(): void }) {
  const { t } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  useEffect(() => {
    let raf = 0; let last = ''; let still = 0;
    const tick = () => {
      const r = range(); const el = box.current;
      if (r && el) {
        const rs = Array.from(r.getClientRects()).filter((x) => x.width > 0 || x.height > 0);
        const a = rs[0] ?? r.getBoundingClientRect(), b = rs[rs.length - 1] ?? a;
        const key = `${Math.round(a.top)}|${Math.round(b.bottom)}|${Math.round(a.left)}`;
        if (key !== last) { last = key; still = performance.now(); setAt(null); }
        else if (performance.now() - still > 150) {
          const h = el.offsetHeight || 72, w = el.offsetWidth || 340;
          const safeB = window.innerHeight - 64, safeT = 8;
          let top = b.bottom + GAP;
          if (top + h > safeB) top = Math.max(safeT, a.top - h - 12);
          const mid = (Math.min(a.left, b.left) + Math.max(a.right, b.right)) / 2;
          const left = Math.min(window.innerWidth - w - 8, Math.max(8, mid - w / 2));
          setAt((cur) => (cur && cur.top === top && cur.left === left ? cur : { top, left }));
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [range]);
  useEffect(() => {
    const back = (e: Event) => (e as CustomEvent<{ register(p: number, h: (next: () => void) => void): void }>).detail.register(150, () => onClose());
    document.addEventListener('ionBackButton', back);
    return () => document.removeEventListener('ionBackButton', back);
  }, [onClose]);
  return createPortal(
    <div ref={box} className="selbar" role="toolbar" aria-label={t('sel.bar_a11y')} data-testid="selbar"
      style={at ? { top: at.top, left: at.left } : { top: -999, left: 0, visibility: 'hidden' }}
      onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
      <span className="sr-only" role="status">{t('sel.bar_a11y')}</span>
      <ActionRow acts={acts} testId="selbar" />
    </div>,
    document.querySelector('ion-app') ?? document.body,
  );
}
