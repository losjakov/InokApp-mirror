import { IonIcon, IonInput } from '@ionic/react';
import { addOutline } from 'ionicons/icons';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FormSheet } from '@/components/FormSheet';
import { useToast } from '@/components/toast';
import { useManifest } from '@/components/bible/useBible';
import { bookByCode, chapterPath, refLabel } from '@/data/bible/refs';
import type { BibleBook, BibleManifest } from '@/data/bible/types';
import {
  COLORS, firstOf, freeColor, leftToday, localDay, moved, nextIn, portionOf, restarted, SCOPES, scopeHas,
  type Bookmark, type Place, type Scope,
} from '@/data/bible/bookmarks';
import { tCount } from '@/i18n';
import { useApp } from '@/state/AppContext';
import { useBookmarks } from '@/state/bookmarks';

/**
 * cloud_51 T10 (A-264): the bookmarks' looks and sheets - ONE ribbon, ONE sheet with two doors (the verse menu: «Закладка на Мф. 10:3»; the
 * header icon: «Мої закладки»), the chapter's end, the start page's block. The rules: data/bible/bookmarks.ts; the store: state/bookmarks.tsx.
 */
/** the ribbon (colour is never the only sign: the name is in the sheet and spoken); its colour = `--bm-<n>` (bookmarks.css: >= 3:1 on white /
 *  sepia, the lighter set on the dark grounds) */
export function Ribbon({ c, s = 24, fill = true }: { c: number | 'cur'; s?: number; fill?: boolean }) {
  return (
    <svg className={`bm-rib${c === 'cur' ? '' : ` bm-rib--${c}`}`} width={s} height={s} viewBox="0 0 24 24" aria-hidden="true" fill={fill ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M7 3h10a1 1 0 0 1 1 1v17l-6-4.6L6 21V4a1 1 0 0 1 1-1z" /></svg>
  );
}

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

function Chip({ on, label, onTap, testId }: { on: boolean; label: string; onTap(): void; testId: string }) {
  return <button type="button" role="radio" aria-checked={on} className={`rpanel__pill${on ? ' rpanel__pill--on' : ''}`} onClick={onTap} data-testid={testId}>{label}</button>;
}

/** the sheet: from the verse menu (`verse`) or from the header icon; no bookmark yet = the new-bookmark form at once */
export function BookmarkSheet({ open, onClose, place, verse, book }: { open: boolean; onClose: () => void; place: Place; verse: boolean; book: BibleBook }) {
  const { t, lang } = useApp();
  const { all, save, drop, active } = useBookmarks();
  const P = usePlaces();
  const toast = useToast();
  const go = useOpenBookmark();
  const [mk, setMk] = useState(false);
  const fresh = mk || all.length === 0;
  const names = SCOPES.filter((s) => scopeHas(book, s) && !all.some((b) => b.scope === s));
  const [nm, setNm] = useState<Scope | 'own' | null>(null);
  const [own, setOwn] = useState('');
  const [por, setPor] = useState(0);
  const [col, setCol] = useState(0);
  const pickN = nm ?? names[0] ?? 'own';
  const c = col || freeColor(all);
  const close = () => { setMk(false); setNm(null); setOwn(''); setPor(0); setCol(0); onClose(); };
  const first = firstOf(all, active, book);
  const rows = first ? [first, ...all.filter((b) => b.id !== first.id)] : [];
  const here = (b: Bookmark) => b.code === place.code && b.ch === place.ch && b.v === place.v;
  const move = (b: Bookmark) => {
    void save(moved(b, place, Date.now(), localDay()));
    close();
    toast(t('bookmarks.moved', { name: b.name, from: P.at(b), to: P.at(place) }), { testId: 'bm-toast', action: { text: t('bookmarks.undo'), handler: () => void save(b) } });
  };
  const create = () => {
    const name = pickN === 'own' ? own.trim().slice(0, 40) : t(`bookmarks.name_${pickN}`);
    if (!name) return;
    const now = Date.now();
    const b: Bookmark = { id: Math.max(now, ...all.map((x) => x.id + 1)), name, color: c, scope: pickN === 'own' ? null : pickN, ...place, created: now, moved: now,
      prev: null, day: null, from: null, portion: por, rule: null };
    void save(b);
    close();
    toast(t('bookmarks.added', { name, place: P.at(place) }), { testId: 'bm-toast', action: { text: t('bookmarks.undo'), handler: () => void drop(b.id) } });
  };
  if (fresh) {
    return (
      <FormSheet open={open} onClose={close} onDone={create} title={t('bookmarks.new_at', { place: P.at(place) })} testId="bm-new" done={t('chron.done')}>
        <span className="rpanel__label" id="bm-l-name">{t('bookmarks.name')}</span>
        <div className="rpanel__choices" role="radiogroup" aria-labelledby="bm-l-name">
          {names.map((s) => <Chip key={s} on={pickN === s} label={t(`bookmarks.name_${s}`)} onTap={() => setNm(s)} testId={`bm-name-${s}`} />)}
          <Chip on={pickN === 'own'} label={t('bookmarks.name_own')} onTap={() => setNm('own')} testId="bm-name-own" />
        </div>
        {pickN === 'own' && <IonInput fill="outline" maxlength={40} value={own} aria-label={t('bookmarks.name')} onIonInput={(e) => setOwn(String(e.detail.value ?? ''))} className="bm-own" data-testid="bm-own" />}
        <span className="rpanel__label bm-lab" id="bm-l-por">{t('bookmarks.portion')}</span>
        <div className="rpanel__choices" role="radiogroup" aria-labelledby="bm-l-por">
          {[0, 1, 2, 3].map((n) => <Chip key={n} on={por === n} label={t(`bookmarks.portion_${n}`)} onTap={() => setPor(n)} testId={`bm-por-${n}`} />)}
        </div>
        <span className="rpanel__label bm-lab" id="bm-l-col">{t('bookmarks.color')}</span>
        <div className="bm-cols" role="radiogroup" aria-labelledby="bm-l-col">
          {COLORS.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={c === n} aria-label={t(`bookmarks.color_${n}`)} className={`bm-col${c === n ? ' bm-col--on' : ''}`}
              onClick={() => setCol(n)} data-testid={`bm-col-${n}`}><Ribbon c={n} s={28} /></button>
          ))}
        </div>
      </FormSheet>
    );
  }
  return (
    <FormSheet open={open} onClose={close} title={verse ? t('bookmarks.at', { place: P.at(place) }) : t('bookmarks.title')} testId="bm-sheet" done={t('common.close')}>
      <p className="bm-sub">{verse ? t('bookmarks.lead_verse') : t('bookmarks.lead_here', { place: P.at(place) })}</p>
      {rows.map((b, i) => (
        <div key={b.id} className="bm-row">
          <button type="button" className="bm-row__go" onClick={() => { close(); go(b); }} data-testid={`bm-go-${i}`}>
            <Ribbon c={b.color} s={26} />
            <span className="bm-row__t"><b>{b.name}</b><span>{here(b) ? P.at(b) : t('bookmarks.now', { place: P.at(b) })} · {ago(lang, b.moved)}</span></span>
          </button>
          {here(b) ? <span className="bm-here">{t('bookmarks.here')}</span>
            : <button type="button" className={`bm-btn${i === 0 ? ' bm-btn--on' : ''}`} onClick={() => move(b)} data-testid={`bm-move-${i}`}>{t('bookmarks.move')}</button>}
        </div>
      ))}
      <button type="button" className="bm-add" onClick={() => setMk(true)} data-testid="bm-add"><IonIcon icon={addOutline} aria-hidden="true" />{t('bookmarks.new')}</button>
    </FormSheet>
  );
}

/** the chapter's end: the ACTIVE bookmark (opened in this visit, else the one standing in this chapter) - one tap puts it on the next chapter;
 *  the page does NOT turn; none = no card (never an advertisement) */
export function ChapterEnd({ book, ch }: { book: BibleBook; ch: number }) {
  const { t, lang } = useApp();
  const { all, save, active } = useBookmarks();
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
  const go = () => { setDone({ key, was: b, id: b.id }); const now = nowMs(); void save(nx ? moved(b, nx, now, localDay()) : restarted(m, b, now)); };
  return (
    <div className="bm-end" role="group" aria-label={b.name} data-testid="bm-end">
      <span className={`bm-end__rib bm-tone--${b.color}`}><Ribbon c={b.color} s={28} /></span>
      <div className="bm-end__t" aria-live="polite">
        <b>{d ? t('bookmarks.done', { place: P.ch(b) }) : nx ? t('bookmarks.read_q') : t('bookmarks.finished')}</b>
        {line && <span>{line}</span>}
      </div>
      {d ? <button type="button" className="bm-btn" onClick={() => { void save(d.was); setDone(null); }} data-testid="bm-end-undo">{t('bookmarks.undo')}</button>
        : <button type="button" className="bm-btn bm-btn--on" onClick={go} data-testid="bm-end-go">{nx ? t('bookmarks.to', { place: P.ch(nx) }) : t('bookmarks.restart')}</button>}
    </div>
  );
}

/** the start page `/bible`: the 3 last moved + «Усі ›»; none = no block */
export function StartBookmarks() {
  const { t } = useApp();
  const { all } = useBookmarks();
  const P = usePlaces();
  const go = useOpenBookmark();
  const navigate = useNavigate();
  if (!all.length || !P.m) return null;
  return (
    <section className="continue bm-start" aria-labelledby="bm-start-h" data-testid="bm-start">
      <div className="all-row">
        <h2 className="continue__h" id="bm-start-h">{t('bookmarks.title')}</h2>
        <a className="all-row__a" href="/more/bookmarks" onClick={(e) => { e.preventDefault(); navigate('/more/bookmarks'); }} data-testid="bm-start-all">{t('bookmarks.all')}</a>
      </div>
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
export { placeOf };
