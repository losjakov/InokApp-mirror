import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { PlaceSheet } from '@/components/PlaceSheet';
import { useManifest } from '@/components/bible/useBible';
import { searchScripture } from '@/data/bible/scriptureSearch';
import { typedQuery, type SearchResult, type SVerse } from '@/data/bible/search';
import { bookLabel } from '@/data/bible/refs';
import type { BibleBook, TextKey } from '@/data/bible/types';
import { keyOf, OFFERED, useReaderSettings, type OfferedText } from '@/state/readerSettings';
import { tCount } from '@/i18n';
import { useApp } from '@/state/AppContext';

/** A-285: WHERE a word is looked for */
export type Where = { k: 'chapter'; code: string; ch: number } | { k: 'book'; code: string } | { k: 'gospels' } | { k: 'apostle' } | { k: 'all' };
/** what a door of the chapter's find hands to the results' page (the location's state) */
export interface SearchDoor { q: string; text?: OfferedText; where?: Where; ch?: number }
export interface Found { q: string; key: TextKey; r: SearchResult; verses: SVerse[] }
type Books = Pick<BibleBook, 'code' | 'group'>[];

/** the verses a place shows: the exact ones, none anywhere = the similar ones (`search()` never gives both) */
export function hitsIn(f: Pick<Found, 'r' | 'verses'>, w: Where, books: Books): number[] {
  const ids = f.r.tier1.length ? f.r.tier1 : f.r.tier2;
  if (w.k === 'all') return ids;
  const group = w.k === 'gospels' ? 'gospel' : 'apostol';
  const of = w.k === 'gospels' || w.k === 'apostle' ? new Set(books.filter((b) => b.group === group).map((b) => b.code)) : null;
  return ids.filter((i) => { const v = f.verses[i]; return of ? of.has(v.code) : v.code === (w as { code: string }).code && (w.k !== 'chapter' || v.ch === w.ch); });
}
const FIND_MS = 250;
const HINT_MS = 700;
/** ONE search over the whole text: every place's number is counted from its answer. `last` = the newest answer (its rows stay while the next one
 *  runs), `now` = the same only when it answers THIS word in THIS text: a number never stands beside another word */
export function useFound(q: string, key: TextKey | null): { last: Found | null; now: Found | null } {
  const { db } = useApp();
  const [f, setF] = useState<Found | null>(null);
  const ask = typedQuery(q);
  useEffect(() => {
    if (!db || !ask || !key) return;
    let on = true;
    const h = window.setTimeout(() => { void searchScripture(db, key, ask, null).then((x) => { if (on) setF({ q: ask, key, ...x }); }, () => undefined); }, FIND_MS);
    return () => { on = false; window.clearTimeout(h); };
  }, [db, ask, key]);
  const last = ask ? f : null;
  return { last, now: last && last.q === ask && last.key === key ? last : null };
}

function Chip({ on, n, onClick, testId, name, children }: { on: boolean; n?: number | null; onClick(): void; testId: string; name?: string; children: ReactNode }) {
  return (
    <button type="button" className={`ss-chip${on ? ' ss-chip--on' : ''}${n === 0 ? ' ss-chip--zero' : ''}`} aria-pressed={on} onClick={onClick} data-testid={testId}>
      <span>{name ? <><span aria-hidden="true">{children}</span><span className="sr-only">{name}</span></> : children}{n != null && <> <b className="ss-n">{n}</b></>}</span>
    </button>
  );
}

/**
 * A-285: THE two rows of a Scripture search - «Мова» (short names, spoken in full) and «Де» from narrow to wide - for the chapter's find, a
 * book's page and the start page. Every choice in view: the rows wrap, never scroll sideways. A place with 0 is paler, still tappable.
 */
export function SearchScope({ f, text, onText, where, onWhere, book, ch, parts }: {
  f: Found | null; text: OfferedText; onText(k: OfferedText): void; where: Where | null; onWhere(w: Where): void; book?: BibleBook; ch?: number; parts?: boolean;
}) {
  const { t, lang } = useApp();
  const m = useManifest();
  const [sheet, setSheet] = useState(false);
  const books = useMemo(() => [...(m?.books ?? [])].sort((a, b) => a.ord - b.ord), [m]); // the canon's order
  const n = (w: Where): number | null => (f ? hitsIn(f, w, books).length : null);
  const at = where?.k === 'book' ? books.find((b) => b.code === where.code) : undefined;
  const other = at && at.code !== book?.code ? at : undefined;
  const chip = (k: Exclude<Where['k'], never>, w: Where, on: boolean) => <Chip key={k} on={on} n={n(w)} onClick={() => onWhere(w)} testId={`bs-scope-${k}`}>{t(`bsearch.scope_${k}`)}</Chip>;
  const places = !sheet ? [] : books.map((b) => ({ id: b.ord, code: b.ord, count: n({ k: 'book', code: b.code }) ?? 0, name: b.names[lang].long })).filter((x) => x.count > 0);
  return (
    <div className="ss" data-testid="bs-chips">
      <div className="ss-row" role="group" aria-label={t('bsearch.row_text')}>
        <span className="ss-l" aria-hidden="true">{t('bsearch.row_text')}</span>
        <div className="ss-c">
          {OFFERED.map((k) => <Chip key={k} on={text === k} onClick={() => onText(k)} testId={`bs-text-${k}`} name={t(`scripture.name_${k}`)}>{t(`scripture.short_${k}`)}</Chip>)}
        </div>
      </div>
      <div className="ss-row" role="group" aria-label={t('bsearch.row_where')}>
        <span className="ss-l" aria-hidden="true">{t('bsearch.row_where')}</span>
        <div className="ss-c">
          {book && ch != null && chip('chapter', { k: 'chapter', code: book.code, ch }, where?.k === 'chapter')}
          {book && chip('book', { k: 'book', code: book.code }, !!at && !other)}
          <Chip on={!!other} n={other ? n({ k: 'book', code: other.code }) : null} onClick={() => setSheet(true)} testId="bs-scope-other">
            {other ? bookLabel(other, lang) : t(book ? 'bsearch.scope_other' : 'bsearch.scope_pick')}<span aria-hidden="true">{'\u00a0▾'}</span></Chip>
          {parts && chip('gospels', { k: 'gospels' }, where?.k === 'gospels')}
          {parts && chip('apostle', { k: 'apostle' }, where?.k === 'apostle')}
          {chip('all', { k: 'all' }, where?.k === 'all')}
        </div>
      </div>
      <PlaceSheet open={sheet} title={t('bsearch.pick_title')} testId="bs-books" places={places} value={at ? at.ord : where?.k === 'all' ? null : -1} onClose={() => setSheet(false)}
        onPick={(id) => { setSheet(false); const b = books.find((x) => x.ord === id); onWhere(b ? { k: 'book', code: b.code } : { k: 'all' }); }} />
    </div>
  );
}

/** nothing in the chosen text and place: the other texts the person READS (first, second, the interface's language) are asked after 700 ms, one at
 *  a time, never all five; the first that holds the word there = one tap to it */
export function OtherText({ q, text, where, onText }: { q: string; text: OfferedText; where: Where; onText(k: OfferedText): void }) {
  const { t, lang, db } = useApp();
  const m = useManifest();
  const [rs] = useReaderSettings(lang);
  const ask = typedQuery(q);
  const id = rs ? JSON.stringify([ask, where, [...new Set([rs.text, rs.second, lang as OfferedText])].filter((k) => k && k !== text).map((k) => [k, keyOf(k!, rs.civil)])]) : '';
  const [hit, setHit] = useState<{ id: string; k: OfferedText; n: number } | null>(null);
  useEffect(() => {
    if (!db || !m || !id) return;
    let on = true;
    const h = window.setTimeout(() => void (async () => {
      const [w, wh, ks] = JSON.parse(id) as [string, Where, [OfferedText, TextKey][]];
      for (const [k, key] of ks) {
        const n = hitsIn(await searchScripture(db, key, w, null), wh, m.books).length;
        if (!on) return;
        if (n) { setHit({ id, k, n }); return; }
      }
    })().catch(() => undefined), HINT_MS);
    return () => { on = false; window.clearTimeout(h); };
  }, [db, m, id]);
  if (hit?.id !== id) return null;
  return <button type="button" className="ss-alt" onClick={() => onText(hit.k)} data-testid="bs-other-text">{t('bsearch.other_text', { name: t(`scripture.name_${hit.k}`), n: hit.n })}{'\u00a0›'}</button>;
}

/**
 * the reader's find looks further (A-285 (3), A-287 (1)): the word stands in this chapter = two doors with their numbers (verses, the first shown
 * text), a door that adds nothing is not there; it does not = «У цьому розділі немає» and the two rows: a text = the numbers change in place, a
 * place = its results.
 */
export function Elsewhere({ q, book, ch, chs, first, civil, has, go }: { q: string; book: BibleBook; ch: number; chs: number[]; first: OfferedText; civil: boolean; has: boolean; go(d: SearchDoor): void }) {
  const { t, lang } = useApp();
  const [picked, setPicked] = useState<OfferedText | null>(null);
  const text = has ? first : picked ?? first;
  const f = useFound(q, keyOf(text, civil)).now;
  const here: Where = { k: 'book', code: book.code };
  const ids = f ? hitsIn(f, { k: 'all' }, []) : [];
  const inBook = f ? hitsIn(f, here, []) : [];
  const inCh = inBook.filter((i) => chs.includes(f!.verses[i].ch)).length;
  if (has) {
    const doors = [{ id: 'book', n: inBook.length, on: inBook.length > inCh, w: here }, { id: 'all', n: ids.length, on: ids.length > inBook.length, w: { k: 'all' } as Where }].filter((d) => d.on);
    return doors.length === 0 ? null : (
      <div className="ss-doors" data-testid="find-doors">
        {doors.map((d) => <button key={d.id} type="button" onClick={() => go({ q, text, where: d.w, ch })} data-testid={`find-door-${d.id}`}><span>{t(`find.door_${d.id}`, { n: d.n })}{'\u00a0›'}</span></button>)}
      </div>
    );
  }
  return (
    <div className="ss-panel" data-testid="find-panel">
      <p className="ss-none" data-testid="find-none">{t('find.none')}</p>
      <span className="sr-only" role="status">{t('find.none')}{f ? `. ${ids.length ? tCount(t, lang, 'bsearch.found', ids.length) : t('bsearch.none')}` : ''}</span>
      <SearchScope f={f} text={text} onText={setPicked} where={null} onWhere={(w) => go({ q, text, where: w, ch })} book={book} />
      {f && !inBook.length && <OtherText q={q} text={text} where={here} onText={setPicked} />}
    </div>
  );
}
