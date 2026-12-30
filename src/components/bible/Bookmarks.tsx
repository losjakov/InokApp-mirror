import { IonIcon } from '@ionic/react';
import { addOutline, bookOutline, ellipsisVertical } from 'ionicons/icons';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FormSheet } from '@/components/FormSheet';
import { BookmarkForm, draftRow, editDraft, freeScopes, newDraft, type Draft } from '@/components/bible/BookmarkForm';
import { useBookmarkActs } from '@/components/bible/bookmarkActs';
import { Ribbon } from '@/components/bible/Ribbon';
import { useManifest } from '@/components/bible/useBible';
import { bookByCode, chapterPath, refLabel } from '@/data/bible/refs';
import type { BibleBook, BibleManifest } from '@/data/bible/types';
import {
  firstOf, leftToday, localDay, moved, nextIn, ownPlace, portionOf, restarted, scopeHas, type Bookmark, type Place,
} from '@/data/bible/bookmarks';
import { tCount } from '@/i18n';
import { useApp } from '@/state/AppContext';
import { useBiblePlace } from '@/state/biblePlace';
import { BOOKMARKS_PATH, useBookmarks } from '@/state/bookmarks';

/**
 * cloud_51 T10 (A-264): the bookmarks' looks and sheets - ONE ribbon, ONE sheet with two doors (the verse menu: «Закладка на Мф. 10:3»; the
 * header icon: «Мої закладки»), the chapter's end, the start page's block. The rules: data/bible/bookmarks.ts; the store: state/bookmarks.tsx.
 */
/** the tap's time (a handler's, never a render's) */
const nowMs = (): number => Date.now();
/** J5: a place never breaks at its space («Деян. / 6») */
const nb = (s: string): string => s.replace(/ /g, '\u00a0');
export function usePlaces(): { m: BibleManifest | null; ch: (p: Pick<Place, 'code' | 'ch'>) => string; at: (p: Place) => string } {
  const { lang } = useApp();
  const m = useManifest();
  const book = (code: string) => (m ? bookByCode(m, code) : undefined);
  return {
    m,
    ch: (p) => { const b = book(p.code); return b ? nb(refLabel(b, lang, p.ch)) : ''; },
    at: (p) => { const b = book(p.code); return b ? nb(refLabel(b, lang, p.ch, [[p.v, p.v]])) : ''; },
  };
}
/** «дальше Мф. 11» - the verse only when not 1 */
const placeOf = (P: ReturnType<typeof usePlaces>, p: Place): string => (p.v > 1 ? P.at(p) : P.ch(p));
/** «вчора», «5 днів тому» (no streaks, no missed days) */
export const ago = (lang: string, ms: number, now = Date.now()): string => {
  const d0 = new Date(now); d0.setHours(0, 0, 0, 0);
  const d1 = new Date(ms); d1.setHours(0, 0, 0, 0);
  return new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(Math.round((d1.getTime() - d0.getTime()) / 864e5), 'day');
};
/** opens the bookmark's place (it becomes the active one) */
export function useOpenBookmark(): (b: Bookmark) => void {
  const { setActive } = useBookmarks();
  const m = useManifest();
  const navigate = useNavigate();
  return (b) => { setActive(b.id); const k = m ? bookByCode(m, b.code) : undefined; if (k) navigate(chapterPath(k.slug, b.ch), { state: { v: b.v } }); };
}

/** today's mark: «✓ сьогодні» / what is left; no portion = when it was last moved */
export function TodayMark({ b }: { b: Bookmark }) {
  const { t, lang } = useApp();
  const m = useManifest();
  if (!m) return null;
  const today = localDay();
  const p = portionOf(m, b, today);
  if (!p) return <span className="bm-day">{ago(lang, b.moved)}</span>;
  const left = leftToday(m, b, today);
  return left <= 0 ? <span className="bm-day bm-day--ok">{t('bookmarks.today')}</span> : <span className="bm-day">{t('bookmarks.left', { chapters: tCount(t, lang, 'scripture.chapters_n', left) })}</span>;
}

/** the sheet: from the verse menu (`verse`) or from the header icon; no bookmark yet = the new-bookmark form at once. T2 (A-271): the dots at a
 *  row's end turn the SAME sheet to that bookmark's settings (never a second modal); the arrow / Back = the list again */
export function BookmarkSheet({ open, onClose, place, verse, book }: { open: boolean; onClose: () => void; place: Place; verse: boolean; book: BibleBook }) {
  const { t, lang } = useApp();
  const { all, active } = useBookmarks();
  const { act, remove } = useBookmarkActs();
  const P = usePlaces();
  const go = useOpenBookmark();
  const [draft, setDraft] = useState<Draft | null>(null);
  const scopes = freeScopes(all).filter((s) => scopeHas(book, s));
  const close = () => { setDraft(null); onClose(); };
  const first = firstOf(all, active, book);
  const rows = first ? [first, ...all.filter((b) => b.id !== first.id)] : [];
  const here = (b: Bookmark) => b.code === place.code && b.ch === place.ch && b.v === place.v;
  const move = (b: Bookmark) => void act({ put: [moved(b, place, nowMs(), localDay())], after: close, say: t('bookmarks.moved', { name: b.name, from: P.at(b), to: P.at(place) }), undo: { put: [b] } });
  if (draft || all.length === 0) {
    const d = draft ?? newDraft(all, scopes);
    const list = () => setDraft(null);
    const save = () => {
      const b = draftRow(d, place, all, (s) => t(`bookmarks.name_${s}`), nowMs());
      if (!b) return;
      void act(d.was ? { put: [b], after: list } : { put: [b], after: close, say: t('bookmarks.added', { name: b.name, place: P.at(place) }), undo: { drop: [b.id] } });
    };
    return (
      <FormSheet open={open} onClose={close} onDone={save} onBack={d.was ? list : undefined} back={t('bookmarks.back_a11y')} title={d.was ? t('bookmarks.edit') : t('bookmarks.new_at', { place: P.at(place) })}
        testId={d.was ? 'bm-edit' : 'bm-new'} done={t('chron.done')} cancel={t('common.cancel')} onCancel={all.length ? list : close}>
        <BookmarkForm d={d} set={setDraft} scopes={scopes} all={all} onDelete={(b) => void remove(b, close)} />
      </FormSheet>
    );
  }
  return (
    <FormSheet open={open} onClose={close} title={verse ? t('bookmarks.at', { place: P.at(place) }) : t('bookmarks.title')} testId="bm-sheet" done={t('common.close')}>
      <p className="bm-sub">{verse ? t('bookmarks.lead_verse') : t('bookmarks.lead_here', { place: P.at(place) })}</p>
      {rows.map((b, i) => (
        <div key={b.id} className="bm-row" data-testid="bm-row">
          <div className="bm-row__main">
            <button type="button" className="bm-row__go" onClick={() => { close(); go(b); }} data-testid={`bm-go-${i}`}>
              <Ribbon c={b.color} s={26} />
              <span className="bm-row__t"><b>{b.name}</b><span>{here(b) ? P.at(b) : t('bookmarks.now', { place: P.at(b) })} · {ago(lang, b.moved)}</span></span>
            </button>
            {here(b) ? <span className="bm-here">{t('bookmarks.here')}</span>
              : <button type="button" className={`bm-btn${i === 0 ? ' bm-btn--on' : ''}`} onClick={() => move(b)} data-testid={`bm-move-${i}`}>{t('bookmarks.move')}</button>}
          </div>
          <BookmarkDots b={b} onTap={() => setDraft(editDraft(b))} />
        </div>
      ))}
      <button type="button" className="bm-add" onClick={() => setDraft(newDraft(all, scopes))} data-testid="bm-add"><IonIcon icon={addOutline} aria-hidden="true" />{t('bookmarks.new')}</button>
    </FormSheet>
  );
}

/** the three dots of a bookmark's row / card = its settings */
export function BookmarkDots({ b, onTap }: { b: Bookmark; onTap: () => void }) {
  const { t } = useApp();
  return <button type="button" className="bm-dots" aria-label={t('bookmarks.edit_a11y', { name: b.name })} onClick={onTap} data-testid="bm-dots"><IonIcon icon={ellipsisVertical} aria-hidden="true" /></button>;
}

/** the chapter's end: the ACTIVE bookmark (opened in this visit, else the one standing in this chapter) - one tap puts it on the next chapter;
 *  the page does NOT turn; none = no card (never an advertisement) */
export function ChapterEnd({ book, ch }: { book: BibleBook; ch: number }) {
  const { t, lang } = useApp();
  const { all, active } = useBookmarks();
  const { act } = useBookmarkActs();
  const P = usePlaces();
  const [done, setDone] = useState<{ key: string; was: Bookmark; id: number } | null>(null);
  const key = `${book.code}|${ch}`;
  const d = done?.key === key ? done : null;
  const b = d ? all.find((x) => x.id === d.id) : all.find((x) => x.id === active && x.code === book.code && x.ch === ch) ?? all.find((x) => x.code === book.code && x.ch === ch);
  if (!b || !P.m) return null;
  const m = P.m, today = localDay();
  const nx = nextIn(m, b);
  const after = d ? b : nx ? moved(b, nx, b.moved, today) : b; // the preview of the move (its time = the tap's, below)
  const left = leftToday(m, after, today);
  const line = d || nx
    ? left > 0 && portionOf(m, after, today) ? t('bookmarks.left', { chapters: tCount(t, lang, 'scripture.chapters_n', left) })
      : t(after.portion ? 'bookmarks.tomorrow' : 'bookmarks.opens', { name: b.name, place: P.ch(d ? b : nx ?? b) })
    : null;
  const go = () => { const now = nowMs(); void act({ put: [nx ? moved(b, nx, now, localDay()) : restarted(m, b, now)], after: () => setDone({ key, was: b, id: b.id }) }); };
  return (
    <div className="bm-end" role="group" aria-label={b.name} data-testid="bm-end">
      <span className={`bm-end__rib bm-tone--${b.color}`}><Ribbon c={b.color} s={28} /></span>
      <div className="bm-end__t" aria-live="polite">
        <b>{d ? t('bookmarks.done', { place: P.ch(b) }) : nx ? t('bookmarks.read_q') : t('bookmarks.finished')}</b>
        {line && <span>{line}</span>}
      </div>
      {d ? <button type="button" className="bm-btn" onClick={() => void act({ put: [d.was], after: () => setDone(null) })} data-testid="bm-end-undo">{t('bookmarks.undo')}</button>
        : <button type="button" className="bm-btn bm-btn--on" onClick={go} data-testid="bm-end-go">{nx ? t('bookmarks.to', { place: P.ch(nx) }) : t('bookmarks.restart')}</button>}
    </div>
  );
}

/**
 * cloud_52 T3 (A-272): THE block «Продовжити читання» of Scripture (was two: the place's card and the bookmarks): first «Де зупинилися» with its
 * verse, then the 3 bookmarks last moved; «Закладки ›» at the heading's right. `book` = a book's page: only its own place and bookmarks, no link.
 * The place that a bookmark already speaks for is not said twice (`ownPlace`). Nothing to show = no block. All local: works without a network.
 */
export function ReadOn({ book }: { book?: string }) {
  const { t } = useApp();
  const { all: every } = useBookmarks();
  const place = useBiblePlace();
  const P = usePlaces();
  const go = useOpenBookmark();
  const navigate = useNavigate();
  const all = book ? every.filter((b) => b.code === book) : every;
  const own = place && (!book || place.code === book) ? ownPlace(place, every) : null;
  const slug = own && P.m ? bookByCode(P.m, own.code)?.slug : undefined;
  if (!P.m || (!slug && !all.length)) return null;
  return (
    <section className="continue bm-start" aria-labelledby="bm-start-h" data-testid="bm-start">
      <div className="all-row">
        <h2 className="continue__h" id="bm-start-h">{t('reading.continue')}</h2>
        {!book && all.length > 0 && <a className="all-row__a" href={BOOKMARKS_PATH} onClick={(e) => { e.preventDefault(); navigate(BOOKMARKS_PATH); }} data-testid="bm-start-all">{t('bookmarks.link')}</a>}
      </div>
      {own && slug && (
        <button type="button" className="bm-srow" onClick={() => navigate(chapterPath(slug, own.ch), { state: { v: own.v } })} data-testid="bible-continue-open">
          <IonIcon icon={bookOutline} aria-hidden="true" className="bm-srow__book" />
          <span className="bm-srow__t"><b>{t('reading.stopped')}</b><span>{P.at(own)}</span></span>
        </button>
      )}
      {all.slice(0, 3).map((b) => (
        <button key={b.id} type="button" className="bm-srow" onClick={() => go(b)} data-testid="bm-srow">
          <Ribbon c={b.color} s={24} />
          <span className="bm-srow__t"><b>{b.name}</b><span>{t('bookmarks.next', { place: placeOf(P, b) })}</span></span>
          <TodayMark b={b} />
        </button>
      ))}
    </section>
  );
}
export { placeOf, Ribbon };
