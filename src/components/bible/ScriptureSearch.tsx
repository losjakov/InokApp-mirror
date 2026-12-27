import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { SearchField } from '@/components/SearchField';
import { useManifest } from '@/components/bible/useBible';
import { hitsIn, OtherText, SearchScope, useFound, type SearchDoor, type Where } from '@/components/bible/SearchScope';
import { warmScripture } from '@/data/bible/scriptureSearch';
import { markRanges, typedQuery, type SVerse } from '@/data/bible/search';
import { BIBLE_ROOT, bookByCode, bookPath, chapterPath, LANG_ATTR, refLabel } from '@/data/bible/refs';
import type { BibleBook, TextKey } from '@/data/bible/types';
import { keyOf, useReaderSettings, type OfferedText } from '@/state/readerSettings';
import { tCount } from '@/i18n';
import { useApp } from '@/state/AppContext';

export const SHOWN_PAGE = 200;

/** the verse's words with the found ones in <mark> (the original letters, accents kept) */
function Marked({ raw, k, words }: { raw: string; k: TextKey; words: string[] }) {
  const rs = markRanges(raw, k, words.filter((w) => !w.includes(' ')), words.filter((w) => w.includes(' ')));
  const out: ReactNode[] = []; let at = 0;
  rs.forEach(([a, b], i) => { if (a < at) return; if (a > at) out.push(raw.slice(at, a)); out.push(<mark key={i}>{raw.slice(a, b)}</mark>); at = b; });
  out.push(raw.slice(at));
  return <>{out}</>;
}

/** what one history entry of this page shows; `text` null = the reader's first text */
interface Look { q: string; text: OfferedText | null; where: Where; ch?: number; more: number }

/**
 * A-247 (cloud_50): THE Scripture search - the field at the top of «Святе Письмо» (sticky), the results in place of the books while a query
 * is typed (Back / clearing = the books again). Offline always (the bundled packs); typo-tolerant (`search.ts`): the exact verses in book
 * order, none = «Схожі слова»; «Можливо, ви мали на увазі» when nothing exact. A result opens the chapter at the verse, lit as a quote's
 * arrival (A-248, one mechanism). A-285: the two rows «Мова» / «Де» (`SearchScope`) scroll away with the results, only the field is pinned; a
 * door of the chapter's find (`SearchDoor` in the state) opens here with its word, text and place. Ionic keeps ONE page for one address: each
 * history entry has its own look, so Back finds the page as it was.
 */
export function ScriptureSearch({ books, book }: { books: ReactNode; book?: BibleBook }) {
  const { t, lang, db } = useApp();
  const m = useManifest();
  const live = useLocation();
  const navigate = useNavigate();
  const [rs] = useReaderSettings(lang);
  const look = (d: Partial<SearchDoor> | null): Look => ({ q: d?.q ?? '', text: d?.text ?? null, where: d?.where ?? (book ? { k: 'book', code: book.code } : { k: 'all' }), ch: d?.ch, more: 1 });
  const path = live.pathname.replace(/\/$/, '');
  const own = book ? path === bookPath(book.slug) : path === BIBLE_ROOT || path === `${BIBLE_ROOT}/search`;
  const [st, setSt] = useState(() => ({ key: live.key, by: { [live.key]: look(live.state as SearchDoor | null) } as Record<string, Look> }));
  if (own && st.key !== live.key) {
    const d = live.state as SearchDoor | null;
    setSt({ key: live.key, by: { ...st.by, [live.key]: st.by[live.key] ?? (d?.q != null ? look(d) : st.by[st.key]) } });
  }
  const { q, text, where, ch, more } = st.by[st.key];
  const put = (p: Partial<Look>) => setSt((s) => ({ ...s, by: { ...s.by, [s.key]: { ...s.by[s.key], more: 1, ...p } } }));
  const shownText: OfferedText = text ?? rs?.text ?? (lang as OfferedText);
  const key = keyOf(shownText, !!rs?.civil);
  const ask = typedQuery(q);
  useEffect(() => { if (db) warmScripture(db, key); }, [db, key]);
  const { last: r, now } = useFound(q, key);
  const all = r && m ? hitsIn(r, where, m.books) : [];
  const shown = all.slice(0, SHOWN_PAGE * more);
  const left = Math.min(SHOWN_PAGE, all.length - shown.length);
  const count = !now ? '' : now.r.ignoredOnly ? t('bsearch.short') : all.length ? tCount(t, lang, 'bsearch.found', all.length) : t('bsearch.none');
  const similar = !!r && !r.r.tier1.length;
  const words = !r ? [] : similar ? [...r.r.marks, ...r.r.similarMarks] : r.r.marks;
  const open = (v: SVerse) => {
    const b = m ? bookByCode(m, v.code) : undefined;
    if (b && r) navigate(chapterPath(b.slug, v.ch), { state: { v: v.v, text: r.key, found: true } });
  };
  const row = (i: number) => {
    const v = r!.verses[i]; const b = m ? bookByCode(m, v.code) : undefined;
    return (
      <li key={i}>
        <button type="button" className="bs__hit" onClick={() => open(v)} data-testid={`bs-hit-${v.code}-${v.ch}-${v.v}`}>
          {/* cloud_51 (axe label-content-name-mismatch): the shown words ARE the name - the reference, then the verse */}
          <span className="bs__ref">{b ? refLabel(b, lang, v.ch, [[v.v, v.v]]) : ''}</span>
          <span className="bs__verse" lang={LANG_ATTR[r!.key]}><Marked raw={v.raw} k={r!.key} words={words} /></span>
        </button>
      </li>
    );
  };
  // (6) 🔍 / Enter and a scroll of the results fold the keyboard
  const fold = () => { const e = document.activeElement; if (e instanceof HTMLInputElement && e.closest('.bs__bar')) e.blur(); };
  return (
    <>
      <div className="bs__bar" onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Enter') fold(); }}>
        <SearchField value={q} placeholder={t(book ? 'find.field' : 'bsearch.field')} enterkeyhint="search" onIonInput={(e) => put({ q: e.detail.value ?? '' })} debounce={0} data-testid="bs-field" />
      </div>
      <div className="sr-only" role="status" aria-live="polite">{count}</div>
      {!ask ? books : (
        <div onTouchMove={fold}>
          <SearchScope f={now} text={shownText} onText={(k) => put({ text: k })} where={where} onWhere={(w) => put({ where: w })} book={book} ch={ch} parts={!book} />
          <section className="bs" data-testid="bs-results" aria-busy={!now || undefined}>
            {r && <p className="bs__count" aria-hidden="true" data-testid="bs-count">{count || '\u00a0'}</p>}
            {now && !all.length && !now.r.ignoredOnly && <OtherText q={ask} text={shownText} where={where} onText={(k) => put({ text: k })} />}
            {now?.r.didYouMean && (
              <button type="button" className="bs__did" onClick={() => put({ q: now.r.didYouMean! })} data-testid="bs-did">{t('bsearch.did_you_mean', { word: now.r.didYouMean })}</button>
            )}
            {similar && shown.length > 0 && <h2 className="list-heading bs__sim" data-testid="bs-similar">{t('bsearch.similar')}</h2>}
            {shown.length > 0 && <ul className="bs__list" data-testid={similar ? 'bs-tier2' : 'bs-tier1'}>{shown.map(row)}</ul>}
            {left > 0 && <button type="button" className="bs__more" onClick={() => put({ more: more + 1 })} data-testid="bs-more">{t('common.more_n', { n: left })}</button>}
          </section>
        </div>
      )}
    </>
  );
}
