import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { SearchField } from '@/components/SearchField';
import { ChipButton } from '@/components/ChipButton';
import { useManifest } from '@/components/bible/useBible';
import { searchScripture, warmScripture } from '@/data/bible/scriptureSearch';
import { markRanges, typedQuery, type SearchResult, type SVerse } from '@/data/bible/search';
import { bookByCode, chapterPath, LANG_ATTR, refLabel } from '@/data/bible/refs';
import type { BibleBook, BookGroup, TextKey } from '@/data/bible/types';
import { keyOf, OFFERED, useReaderSettings, type OfferedText } from '@/state/readerSettings';
import { tCount } from '@/i18n';
import { useApp } from '@/state/AppContext';

type Scope = 'book' | 'all' | 'gospels' | 'apostle';
const SCOPES: readonly Scope[] = ['all', 'gospels', 'apostle'];
const BOOK_SCOPES: readonly Scope[] = ['book', 'all']; // A-259 (5): on a book's page this book first
const GROUP_OF: Record<Exclude<Scope, 'all' | 'book'>, BookGroup> = { gospels: 'gospel', apostle: 'apostol' };
export const SHOWN_PAGE = 200;
const WAIT_MS = 250;

/** the verse's words with the found ones in <mark> (the original letters, accents kept) */
function Marked({ raw, k, words }: { raw: string; k: TextKey; words: string[] }) {
  const rs = markRanges(raw, k, words.filter((w) => !w.includes(' ')), words.filter((w) => w.includes(' ')));
  const out: ReactNode[] = []; let at = 0;
  rs.forEach(([a, b], i) => { if (a < at) return; if (a > at) out.push(raw.slice(at, a)); out.push(<mark key={i}>{raw.slice(a, b)}</mark>); at = b; });
  out.push(raw.slice(at));
  return <>{out}</>;
}

/**
 * A-247 (cloud_50): THE Scripture search - the field at the top of «Святе Письмо» (sticky), the results in place of the books while a query
 * is typed (Back / clearing = the books again). Offline always (the bundled packs); typo-tolerant (`search.ts`): tier 1 exact / by stem in
 * book order, then «Схожі слова»; «Можливо, ви мали на увазі» when nothing exact. Chips: the text (default = the reader's first text) and
 * the part. A result opens the chapter at the verse, lit as a quote's arrival (A-248, one mechanism).
 */
export function ScriptureSearch({ books, book }: { books: ReactNode; book?: BibleBook }) {
  const { t, lang, db } = useApp();
  const m = useManifest();
  const loc = useLocation();
  const navigate = useNavigate();
  const [rs] = useReaderSettings(lang);
  const [q, setQ] = useState(() => (loc.state as { q?: string } | null)?.q ?? '');
  const [text, setText] = useState<OfferedText | null>(null);
  const [scope, setScope] = useState<Scope>(book ? 'book' : 'all');
  const [res, setRes] = useState<{ q: string; key: TextKey; r: SearchResult; verses: SVerse[] } | null>(null);
  const [more, setMore] = useState(1);
  const shownText: OfferedText = text ?? rs?.text ?? (lang as OfferedText);
  const key = keyOf(shownText, !!rs?.civil);
  const codes = useMemo(() => (scope === 'book' && book ? [book.code] : scope === 'all' || scope === 'book' || !m ? null : m.books.filter((b) => b.group === GROUP_OF[scope]).map((b) => b.code)), [scope, m, book]);
  const ask = typedQuery(q);
  const seqRef = useRef(0);
  useEffect(() => { if (db) warmScripture(db, key); }, [db, key]);
  useEffect(() => {
    if (!db || !ask) return;
    const n = ++seqRef.current;
    const h = window.setTimeout(() => {
      void searchScripture(db, key, ask, codes).then((x) => { if (n === seqRef.current) { setRes({ q: ask, key, ...x }); setMore(1); } }, () => undefined);
    }, WAIT_MS);
    return () => window.clearTimeout(h);
  }, [db, ask, key, codes]);
  const r = ask && res ? res : null;
  const all = r ? [...r.r.tier1, ...r.r.tier2] : [];
  const shown = all.slice(0, SHOWN_PAGE * more);
  const left = Math.min(SHOWN_PAGE, all.length - shown.length);
  const count = !r ? '' : r.r.ignoredOnly ? t('bsearch.short') : all.length ? tCount(t, lang, 'bsearch.found', all.length) : t('bsearch.none');
  const open = (v: SVerse) => {
    const b = m ? bookByCode(m, v.code) : undefined;
    if (b && r) navigate(chapterPath(b.slug, v.ch), { state: { v: v.v, text: r.key, found: true } });
  };
  const row = (i: number) => {
    const v = r!.verses[i]; const b = m ? bookByCode(m, v.code) : undefined;
    const label = b ? refLabel(b, lang, v.ch, [[v.v, v.v]]) : '';
    const words = i < 0 ? [] : r!.r.tier1.includes(i) ? r!.r.marks : [...r!.r.marks, ...r!.r.similarMarks];
    return (
      <li key={i}>
        <button type="button" className="bs__hit" onClick={() => open(v)} data-testid={`bs-hit-${v.code}-${v.ch}-${v.v}`}>
          {/* cloud_51 (axe label-content-name-mismatch): the shown words ARE the name - the reference, then the verse */}
          <span className="bs__ref">{label}</span>
          <span className="bs__verse" lang={LANG_ATTR[r!.key]}><Marked raw={v.raw} k={r!.key} words={words} /></span>
        </button>
      </li>
    );
  };
  const t1 = shown.filter((i) => r?.r.tier1.includes(i));
  const t2 = shown.filter((i) => !r?.r.tier1.includes(i));
  return (
    <>
      <div className="bs__bar">
        <SearchField value={q} placeholder={t(book ? 'find.book' : 'bsearch.field')} onIonInput={(e) => setQ(e.detail.value ?? '')} debounce={0} data-testid="bs-field" />
        {ask && (
          <div className="filters__chips bs__chips" data-testid="bs-chips">
            {OFFERED.map((k) => (
              <ChipButton key={k} pressed={shownText === k} color={shownText === k ? 'primary' : undefined} outline={shownText !== k}
                onClick={() => setText(k)} data-testid={`bs-text-${k}`}>{t(`scripture.name_${k}`)}</ChipButton>
            ))}
            {(book ? BOOK_SCOPES : SCOPES).map((s) => (
              <ChipButton key={s} pressed={scope === s} color={scope === s ? 'primary' : undefined} outline={scope !== s}
                onClick={() => setScope(s)} data-testid={`bs-scope-${s}`}>{t(`bsearch.scope_${s}`)}</ChipButton>
            ))}
          </div>
        )}
      </div>
      <div className="sr-only" role="status" aria-live="polite">{count}</div>
      {!ask ? books : (
        <section className="bs" data-testid="bs-results" aria-busy={!r || r.q !== ask || undefined}>
          {r && <p className="bs__count" aria-hidden="true" data-testid="bs-count">{count}</p>}
          {r?.r.didYouMean && (
            <button type="button" className="bs__did" onClick={() => setQ(r.r.didYouMean!)} data-testid="bs-did">{t('bsearch.did_you_mean', { word: r.r.didYouMean })}</button>
          )}
          {t1.length > 0 && <ul className="bs__list" data-testid="bs-tier1">{t1.map(row)}</ul>}
          {t2.length > 0 && (
            <>
              <h2 className="list-heading bs__sim" data-testid="bs-similar">{t('bsearch.similar')}</h2>
              <ul className="bs__list" data-testid="bs-tier2">{t2.map(row)}</ul>
            </>
          )}
          {left > 0 && <button type="button" className="bs__more" onClick={() => setMore(more + 1)} data-testid="bs-more">{t('common.more_n', { n: left })}</button>}
        </section>
      )}
    </>
  );
}
