import { holdScreen } from '@/native/keepAwake';
import { BookmarkSheet, ChapterEnd, Ribbon } from '@/components/bible/Bookmarks';
import type { Bookmark } from '@/data/bible/bookmarks';
import { useBookmarks } from '@/state/bookmarks';
import { awakeIdle } from '@/state/awakeIdle';
import { IonButton, IonContent, IonIcon, IonPage, useIonRouter, useIonViewDidEnter, useIonViewDidLeave, useIonViewWillLeave } from '@ionic/react';
import { bookmark, bookmarkOutline, caretDown, chevronBack, chevronDown, chevronForward, chevronUp, closeOutline, searchOutline, settingsOutline } from 'ionicons/icons';
import { createContext, Fragment, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { Busy } from '@/components/Busy';
import { ShareFooter } from '@/components/ShareFooter';
import { useSwipe } from '@/components/useSwipe';
import { useViewsEye } from '@/components/ViewsEye';
import { ReaderPanel } from '@/components/bible/ReaderPanel';
import { ListenButton, SpeakerButton, useReadable } from '@/components/ReadAloud';
import { placeOf, useReadAloud, type ReadDoc } from '@/state/readAloud';
import { prefetchChapter, useChapterText, useManifest } from '@/components/bible/useBible';
import { bookByCode, bookBySlug, bookLabel, bookLong, bookPath, chapterPath, chapterSiteUrl, chaptersIn, chOf, inRanges, keyAt, keyCss, keysLabel, LANG_ATTR, neighbour, parseR, partsLabel, sourceText, partText, vkey, vOf, type Part4, sourceUrl, textName } from '@/data/bible/refs';
import { saveBiblePlace } from '@/data/bible/place';
import { biblePlaceChanged } from '@/state/biblePlace';
import type { BibleBook, BibleManifest, Chapter, Part, Span, TextKey, Verse } from '@/data/bible/types';
import { openLink, siteUrl } from '@/native/intents';
import { isNative } from '@/native/platform';
import { doorText, groundOf, keyOf, READER_SIZES, readerKept, useReaderSettings, type OfferedText, type ReaderSettings } from '@/state/readerSettings';
import { isDark } from '@/state/theme';
import { useWholeWords } from '@/components/useWholeWords';
import { useWide } from '@/state/useWide';
import { useApp } from '@/state/AppContext';
import { QuotePickBar } from '@/components/bible/QuotePickBar';
import { shareNew } from '@/components/SelectionBar';
import { chapterQuote, savedMarks, verseWords, type QMark } from '@/components/bible/chapterQuote';
import { listenVerseTap, nextRange, type Range2 } from '@/components/bible/versePick';
import { LIGHT_MS, holdPlace, scrollToThird } from '@/components/quoteRange';
import { quotePath, SEL_SKIP, selectedText, useAddQuote, useQuotable, useQuotes } from '@/state/quotes';
import { copyText } from '@/native/intents';
import { tCount } from '@/i18n';
import { useToast } from '@/components/toast';
import { searchScripture, warmScripture } from '@/data/bible/scriptureSearch';
import { typedQuery } from '@/data/bible/search';
import { Elsewhere, type SearchDoor } from '@/components/bible/SearchScope';
import { ParallelsRow, ParallelsSheet, parallelsOf, partsOf, useParallels, type PlaceWords } from '@/components/bible/Parallels';
import { chapterStops, stepStop, type FindStop, type FindWords } from '@/data/bible/find';
import { inPlaceTo, STEPPED, useBackCloses } from '@/app/nav';

const SAVE_MS = 700;
/** the span kinds of a pack (en: KJV's supplied words `add`, the words of Christ `wj`, the divine name `nd`) -> the reader's look */
const SPAN_CLASS: Record<string, string> = { add: 'rd-add', wj: 'rd-wj', nd: 'rd-nd' };

/** a part's words with its spans (only where the printed string is `text` - the spans count in it) and A-248's saved-quote marks: ❝ before
 *  a quote's first word, its words underlined (`.q-u`, lit on arrival); `marks` are [from, to) of THIS part's shown string */
function Words({ p, k, stress, marks = [], lit = null, open, vno, hits = [] }: { p: Part; k: TextKey; stress: boolean; marks?: QMark[]; lit?: number | null; open?: (id: number) => void; vno?: number | string; hits?: FindStop[] }) {
  const { t } = useApp();
  const s = partText(p, k, stress);
  const spans = s === p.text ? [...p.spans].sort((a: Span, b: Span) => a[1] - b[1]) : [];
  const ok: Span[] = []; let end = 0;
  for (const sp of spans) if (sp[1] >= end && sp[2] <= s.length) { ok.push(sp); end = sp[2]; } // an overlapping / broken span: the words stay plain
  if (!ok.length && !marks.length && !hits.length) return <>{s}</>;
  const cuts = new Set<number>([0, s.length]);
  for (const sp of ok) { cuts.add(sp[1]); cuts.add(sp[2]); }
  for (const m of [...marks, ...hits]) { cuts.add(Math.max(0, m.from)); cuts.add(Math.min(s.length, m.to)); }
  const at = [...cuts].sort((a, b) => a - b);
  const out: ReactNode[] = [];
  at.forEach((x, i) => {
    for (const m of marks) if (m.start && m.from === x && open) out.push(<button key={`m${m.id}`} type="button" className="q-mark" aria-label={t('quotes.mark_a11y')} onClick={() => open(m.id)} data-testid={`q-mark-${vno}`} data-q={m.id}>❝</button>);
    const y = at[i + 1];
    if (y == null || y === x) return;
    const sp = ok.find((z) => z[1] <= x && z[2] >= y);
    const qs = marks.filter((m) => m.from <= x && m.to >= y && m.to > m.from).map((m) => m.id);
    const cls = [sp ? SPAN_CLASS[sp[0]] : '', qs.length ? 'q-u' : '', lit != null && qs.includes(lit) ? 'q-u--lit' : ''].filter(Boolean).join(' ');
    const words = s.slice(x, y);
    const seg = cls ? <span key={x} className={cls} data-q={qs.length ? qs.join(' ') : undefined}>{words}</span> : words;
    const hit = hits.find((h) => h.from <= x && h.to >= y); // A-259: a found place = <mark> (no Highlight API on the floor engines)
    out.push(hit ? <mark key={`f${x}`} className="f-hit" data-stop={hit.id}>{seg}</mark> : seg);
  });
  return <>{out}</>;
}

/** cloud_49 T19 + cloud_51 T9 (A-264 (2)): the picked verses = ONE range in ONE shown text (`side`: 1 = the first, 2 = the second; a tap
 *  on the words or on the number) and this chapter's saved quotes (❝) */
interface Pick { /** the address's chapter */ ch: number; find?: Map<TextKey, Map<number, FindStop[]>>; range: Range2 | null; side: 1 | 2; toggle(v: number, side: 1 | 2): void;
  /** T10 (A-264 (6)): this chapter's bookmarks by verse; a ribbon opens the sheet */ bms: Map<number, Bookmark[]>; openMark(v: number): void; saved: Map<TextKey, Map<number, QMark[]>>; open(id: number): void; lit: number | null; found: { v: number; to: number; lit: boolean } | null }
/** a test id: the verse in the address's own chapter, «22:3» in another one of the reading */
const tid = (ch: number, key: number): string => (chOf(key) === ch ? `${vOf(key)}` : `${chOf(key)}:${vOf(key)}`);
/** one chapter's verses under their own numbers (a quote's anchor, its words) */
const versesOf = (c: Chapter, ch: number): Verse[] => c.verses.filter((v) => chOf(v.v) === ch).map((v) => ({ ...v, v: vOf(v.v) }));
const PickCtx = createContext<Pick | null>(null);
const inPick = (p: Pick | null, v: number): boolean => !!p?.range && v >= p.range[0] && v <= p.range[1];
/** the verse number = a real button «Вірш {n}: виділити» (TalkBack / VoiceOver), pressed while picked; T9 (A-264 (2e)): with the numbers
 *  OFF it stays for screen readers and the keyboard (visually hidden, seen on focus) */
function VerseNo({ v, side, hid }: { v: number; side: 1 | 2; hid: boolean }) {
  const { t } = useApp();
  const p = useContext(PickCtx);
  if (!p) return hid ? null : <sup className="rd-n">{vOf(v)}</sup>;
  const on = inPick(p, v) && p.side === side;
  return <button type="button" className={`rd-n rd-n--btn${on ? ' rd-n--on' : ''}${hid ? ' rd-n--hid' : ''}`} aria-pressed={on} aria-label={t('quotes.verse_a11y', { n: vOf(v) })}
    onClick={() => p.toggle(v, side)} data-testid={`${side === 2 ? 'rd-n2' : 'rd-n'}-${tid(p.ch, v)}`}>{vOf(v)}</button>;
}
/** the verse's own classes: a reading (`?r=`), a picked verse (A-248: a saved quote marks its WORDS - Words - never the verse's ground) */
function useVerseClass(): (v: number) => string {
  const p = useContext(PickCtx);
  // A-247: a search result's verse is lit on arrival as a quote's words are (A-248: LIGHT_MS, then the 1 s fade - one look)
  return (v: number) => (inPick(p, v) ? (p!.side === 2 ? ' rv--pick2' : ' rv--pick') : '') + (p?.found && v >= p.found.v && v <= p.found.to ? ` rv--found${p.found.lit ? ' rv--lit' : ''}` : '');
}

/** one verse of one text: its headings (en), the number (canonical `v`, the reader's numbering), the words */
function VerseBody({ verse, k, s, num, side = 1 }: { verse: Verse | undefined; k: TextKey; s: ReaderSettings; num: boolean; side?: 1 | 2 }) {
  const { t } = useApp();
  const p = useContext(PickCtx);
  if (!verse || !verse.parts.length) return <span className="rd-supplied">{t('scripture.supplied')}</span>;
  // A-266 (2a) / J6: a quote's marks (❝, the underline, the arrival light) are computed per text and drawn only in the text it was taken from
  const marks = p?.saved.get(k)?.get(verse.v) ?? [];
  const found = p?.find?.get(k)?.get(verse.v) ?? [];
  const lens = verse.parts.map((part) => partText(part, k, s.stress).length);
  const bases = lens.map((_, i) => lens.slice(0, i).reduce((a, b) => a + b + 1, 0)); // the parts are joined by one space (savedMarks' `shown`)
  const partOf = (x: number) => { const i = bases.findIndex((b, j) => x < b + lens[j] + 1); return i < 0 ? lens.length - 1 : i; };
  return (
    <>
      {verse.parts.map((part, i) => {
        const base = bases[i], len = lens[i];
        // the verse's places (counted in the parts joined by one space) -> this part's own
        const here = <T extends { from: number; to: number }>(xs: T[]): T[] => xs.filter((m) => (m.to > base && m.from < base + len) || partOf(m.from) === i)
          .map((m) => ({ ...m, from: Math.min(len, Math.max(0, m.from - base)), to: Math.min(len, Math.max(0, m.to - base)) }));
        const mine = here(marks.map((m) => ({ ...m, start: m.start && partOf(m.from) === i })));
        return (
          <Fragment key={i}>
            {part.headings.map((h, j) => <span key={j} className="rd-head" role="heading" aria-level={3}>{h.text}</span>)}
            {num && i === 0 && side === 1 && p?.bms.get(verse.v)?.map((b) => (
              <button key={b.id} type="button" className={`bm-mark bm-tone--${b.color}`} aria-label={t('bookmarks.mark_a11y', { name: b.name })} onClick={() => p.openMark(verse.v)}
                data-testid={`bm-mark-${tid(p.ch, verse.v)}`}><Ribbon c={b.color} s={16} /></button>))}
            {num && i === 0 && <VerseNo v={verse.v} side={side} hid={!s.numbers} />}
            <Words p={part} k={k} stress={s.stress} marks={mine} lit={p?.lit ?? null} open={p?.open} vno={p ? tid(p.ch, verse.v) : verse.v} hits={here(found)} />{i < verse.parts.length - 1 ? ' ' : ''}
          </Fragment>
        );
      })}
    </>
  );
}

/** «Джерело: blagovist.info» under the last verse of a text that names its source (uk / cs / csg); a link opened in the browser (offline -> NetNotice) */
function SourceLine({ m, k }: { m: BibleManifest; k: TextKey }) {
  const { t, lang } = useApp();
  const line = m.texts.find((x) => x.key === k)?.source_line;
  const url = line ? sourceUrl(line) : null;
  if (!line || !url) return null;
  return <p className="rd-source" data-testid={`rd-source-${k}`}><a href={url} onClick={(e) => { e.preventDefault(); void openLink(url, lang); }}>{sourceText(line, t('calendar.source'))}</a></p>;
}

function ChapterEye({ code, ch, shown }: { code: string; ch: number; shown: React.RefObject<HTMLElement | null> }) {
  return <>{useViewsEye({ kind: 'bible', book: code, ch }, shown)}</>;
}

/**
 * cloud_49 T8 (A-220, A-237, A-238, A-240) THE chapter = the site's /bible/<slug>/<ch>/: the pinned line «‹ Мф. 5 ▾ › ⚙» (▾ = the book's
 * chapters), zachalo labels, verse numbers, a reading (`?r=`) = the block «Читання: Мф. 11:28-29» + «Тільки читання / Уся глава» + the verses
 * marked; a second text: < 600 px under each verse (only a line on the left, no ground - A-240), >= 600 px two columns; the header hides while
 * the text goes down; a deliberate swipe / the round arrows = the next chapter; «Джерело» under the last verse (uk / cs / csg). Every choice of
 * the panel is kept (Preferences). Works offline (the bundled texts). T13: the chapter's eye + the place for «Продовжити читання».
 */
/** the open list of parallel places: the picked verses (keys), the text they were picked in, the list's scroll */
interface ParAt { r: Range2; k: TextKey; scroll: number }

const queryOf = (search: string, k: string): string | null => new URLSearchParams(search).get(k);

export function BibleChapterPage() {
  const { t, lang, db, settings } = useApp();
  const { slug = '', ch: chS = '' } = useParams();
  // cloud_52 T3 (A-272 (3)): the page stays mounted in the stack while ANOTHER address is in front. `loc` = the last address of its OWN: a foreign
  // one is never taken for a new opening (it reset the place to verse 1, jumped to the top and wrote «Мф. 10:1» over 10:14)
  const live = useLocation();
  const mine = live.pathname.replace(/\/$/, '') === chapterPath(slug, Number(chS));
  const [loc, setLoc] = useState(live);
  if (mine && live !== loc) setLoc(live);
  const navigate = useNavigate();
  const wide = useWide();
  const m = useManifest();
  const book: BibleBook | undefined = m ? bookBySlug(m, slug) : undefined;
  const ch = Math.max(1, Number(chS) || 1);
  // T4 (A-275): a reading over two or more chapters = all of them in one page; `chs` = the chapters shown (their verses named by KEYS, refs.ts)
  const rRaw = queryOf(loc.search, 'r');
  const parsed = useMemo(() => parseR(rRaw, ch), [rRaw, ch]);
  const ranges = parsed && book && chaptersIn(parsed).every((c) => c <= book.chapters) ? parsed : null;
  const chs = useMemo(() => (ranges ? chaptersIn(ranges) : [ch]), [ranges, ch]);
  const lastCh = chs[chs.length - 1];
  const [stored, set] = useReaderSettings(lang);
  // A-266: EVERY door opens with the person's own «Аа» (the first text always on top). A link's `?lang=` counts only while nothing is kept; a
  // quote's / a found verse's text (`state.text`) that is not open stands SECOND for this opening only (the arrows give the person's pair
  // back); open already = as it is. Nothing of this is saved (A-258 (5)).
  const st = loc.state as { v?: number; c?: number; to?: number; text?: TextKey; quote?: unknown; found?: boolean } | null;
  const askLang = queryOf(loc.search, 'lang') as OfferedText | null;
  const asked: Partial<ReaderSettings> | null = stored ? doorText(stored, st?.text ?? null, readerKept() ? null : askLang) : null;
  const [over, setOver] = useState<{ key: string; p: Partial<ReaderSettings> } | null>(null);
  if (asked && over?.key !== loc.key) setOver({ key: loc.key, p: asked });
  const s: ReaderSettings | null = stored ? { ...stored, ...(over?.key === loc.key ? over.p : {}) } : null;
  if (s && s.second === s.text) s.second = null;
  // A-258 (5): a choice saves ONLY what was chosen (a link's text shown for this opening is never written by a ground / size change); the
  // opening's own text gives way only to the fields the person picked
  const change = (p: Partial<ReaderSettings>) => {
    if (over) { const left = { ...over.p }; for (const k of Object.keys(p) as (keyof ReaderSettings)[]) delete left[k]; setOver({ key: loc.key, p: left }); }
    set(p);
  };

  const k1 = s ? keyOf(s.text, s.civil) : null;
  const k2 = s?.second ? keyOf(s.second, s.civil) : null;
  const c1 = useChapterText(k1, book?.code ?? null, chs);
  const c2 = useChapterText(k2, book?.code ?? null, chs);
  const dark = isDark(settings.theme, typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  const ground = s ? groundOf(s, dark) : dark ? 'dark' : 'white';

  const [panel, setPanel] = useState(false);
  const [hdrHidden, setHdrHidden] = useState(false);
  const content = useRef<HTMLIonContentElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  // A-250 (5): the next chapter REPLACES this one in place - Ionic's documented `useIonRouter().push(path, 'none')` (no page animation); every
  // chapter stays a history entry (system Back / the back gesture = the previous chapter); a prefetched chapter draws in its first frame
  const router = useIonRouter();
  const go = (dir: 1 | -1) => { if (!m || !book) return; const n = neighbour(m, book, dir > 0 ? lastCh : chs[0], dir); if (!n) return; inPlaceTo(router, chapterPath(n.book.slug, n.ch)); };
  const swipe = useSwipe(go);

  // the place: the verse at the reading line, kept while reading (T13); the target verse (continue / a reading) scrolled to once per open
  const placeV = useRef(vkey(ch, 1)); // the verse's key: the chapter really on the screen
  const qid = (loc.state as { quote?: { id?: number } } | null)?.quote?.id;
  const targetV = (loc.state as { quote?: { v1: number } } | null)?.quote?.v1 ?? st?.v ?? null;
  const target = targetV != null ? vkey(st?.c ?? ch, targetV) : ranges && !s?.readingOnly ? vkey(ranges[0][0], ranges[0][1]) : null;
  const ra = useReadAloud();
  const heard = book && targetV == null && ra.follow && ra.cur?.doc.keys && placeOf(ra.cur.doc.home) === chapterPath(book.slug, ch) ? ra.cur.doc.keys[ra.cur.index] : null;
  const scrolledFor = useRef('');
  const openedAs = (only: boolean) => `${loc.key}|${book?.code}|${ch}|${only ? 1 : 0}`;
  const scroller = useRef<HTMLElement | null>(null); // Ionic gives it by a promise: asked once, used in the frame of A-277
  useEffect(() => { void content.current?.getScrollElement().then((e) => { scroller.current = e; }); }, []);
  const [jumped, setJumped] = useState(''); // the arrival's light starts WITH the jump (mirror screens 49280404848: lit before the scroll)
  const jumpAt = useRef(0); // the app's own jump to a verse is not the reader scrolling down: the header stays
  // C1 (cloud_52): the reader line's real height (52 px; more with a large text) - the text begins, and a verse is brought, under it
  const lineEl = useRef<HTMLDivElement>(null);
  const lineH = useRef(52);
  const labelEl = useRef<HTMLSpanElement>(null);
  const measure = () => { // the verse at the reading line
    const top = (content.current?.getBoundingClientRect().top ?? 0) + lineH.current + 20;
    const el = Array.from(textRef.current?.querySelectorAll<HTMLElement>('[data-v]') ?? []).find((e) => e.getBoundingClientRect().bottom > top);
    if (el) placeV.current = keyAt(el);
  };
  useEffect(() => {
    if (!c1 || !book) return;
    const id = openedAs(!!s?.readingOnly);
    if (scrolledFor.current === id) return;
    scrolledFor.current = id;
    const back = parBack.current.get(loc.key); // Back from a parallel place in this same chapter: the page where it was
    if (back) { jumpAt.current = Date.now(); if (scroller.current) scroller.current.scrollTop = back.top; measure(); return; }
    if (heard && textRef.current?.querySelector(keyCss(heard))) { placeV.current = heard; jumpAt.current = Date.now(); return; } // A-283 (6): read aloud and followed - `useReadable` jumps to the verse
    placeV.current = target ?? (ranges ? vkey(ranges[0][0], ranges[0][1]) : vkey(ch, 1));
    const el = target ? textRef.current?.querySelector<HTMLElement>(keyCss(target)) : null;
    // a page brought back from the stack («Перейти до місця» to a chapter already open) is still hidden while Ionic shows it: wait for its box
    // A-248 (4): a quote's arrival puts its FIRST word (its ❝) at ~1/3 of the screen; other targets keep the verse at the top
    const to = (n: number) => {
      if (el && !el.offsetParent && n < 200) { window.setTimeout(() => to(n + 1), 50); return; } // a loaded phone's transition can pass 2 s (mirror screens 49259353517: the jump made while hidden was lost)
      const word = qid != null ? el?.querySelector(`.q-mark[data-q="${qid}"]`) : null;
      if (qid != null && !word && n < 200) { window.setTimeout(() => to(n + 1), 50); return; } // the saved quotes are still being read
      const place = () => { jumpAt.current = Date.now(); if (word) scrollToThird(word); else el?.scrollIntoView({ block: 'start' }); setJumped(loc.key); };
      place();
      if (textRef.current) holdPlace(textRef.current, place);
    };
    if (el) requestAnimationFrame(() => to(0));
    else void content.current?.scrollToTop(0);
  }, [c1, book, ch, ranges, loc.key, target, s?.readingOnly, qid]); // eslint-disable-line react-hooks/exhaustive-deps -- `openedAs` is these same values
  const saveT = useRef(0);
  const write = () => { window.clearTimeout(saveT.current); saveT.current = 0; if (db && book && k1) void saveBiblePlace(db, { text: k1, code: book.code, slug: book.slug, ch: chOf(placeV.current), v: vOf(placeV.current) }).then(biblePlaceChanged); };
  useEffect(() => { if (c1 && book) write(); /* opened = the place */ }, [c1, book?.code, ch, k1]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = () => { if (document.visibilityState === 'hidden' && saveT.current) write(); };
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  });
  const lastY = useRef(0);
  const onScroll = (y: number) => {
    const dy = y - lastY.current; lastY.current = y;
    if (!mine || Date.now() - jumpAt.current < 600) return; // on its way out: nothing is measured
    if (dy > 4 && y > 56) setHdrHidden(true); else if (dy < -4 || y < 8) setHdrHidden(false);
    measure();
    if (!saveT.current) saveT.current = window.setTimeout(write, SAVE_MS);
  };

  // A-287: the parallel places' sheet; `parBack` = by history entry, what Back from a place brings again: the verse(s), the list, both scrolls
  const [par, setPar] = useState<ParAt | null>(null);
  const parBack = useRef(new Map<string, ParAt & { top: number }>());
  const [findS, setFindS] = useState<{ key: string; q: string } | null>(null); // T8 (A-259): the find in this chapter (below)
  const [pickS, setPickS] = useState<{ key: string; r: Range2 | null; side: 1 | 2 }>({ key: '', r: null, side: 1 }); // T19 / T9 (below)
  // «Екран не гасне»: the native keep-awake while THIS chapter is in front (never the Wake Lock API - A-47's floor)
  const [front, setFront] = useState(true);
  // A-250 (5): Back from a chapter reached by a step = the previous chapter IN PLACE too (Ionic animates every back, so the outlet's
  // animation is off while such a chapter is shown; the outlet reads it when a transition starts, before the pages' lifecycle events)
  const outlet = () => content.current?.closest('ion-router-outlet') ?? null;
  // T3: leaving = the pending place goes out at once, with its true verse; coming back to a chapter = the place is here again
  useEffect(() => { if (c1 && scrolledFor.current && (front || saveT.current)) write(); }, [front]); // eslint-disable-line react-hooks/exhaustive-deps
  const keepFind = useRef(false); // A-285 (3): left through the find's own door -> Back finds it as it was
  useIonViewDidEnter(() => { setFront(true); keepFind.current = false; const o = outlet(); if (o) o.animated = !STEPPED.has(loc.pathname); });
  useIonViewDidLeave(() => setHdrHidden(false)); // cloud_52 (the ring: quote-goto): brought to the front again (a quote's place, Back) = with its header, as in 1.0.24
  useIonViewWillLeave(() => { const o = outlet(); if (o) o.animated = true; setFront(false); setPanel(false); setPickS({ key: '', r: null, side: 1 }); if (!keepFind.current) setFindS(null); });
  useEffect(() => {
    if (!isNative() || !s?.awake || !front) return;
    // A-242: held while used, let go after 20 min with no scroll / swipe / tap / key, taken again by the next act; A-245: ONE helper
    const idle = awakeIdle(() => { void holdScreen(true); }, () => { void holdScreen(false); });
    const ev = ['scroll', 'touchstart', 'pointerdown', 'keydown', 'wheel'] as const;
    const on = () => idle.act();
    ev.forEach((e) => document.addEventListener(e, on, { capture: true, passive: true }));
    idle.act();
    return () => { ev.forEach((e) => document.removeEventListener(e, on, { capture: true })); idle.stop(); };
  }, [s?.awake, front]);

  const verses = useMemo(() => {
    if (!c1) return [];
    return ranges && s?.readingOnly ? c1.verses.filter((v) => inRanges(v.v, ranges)) : c1.verses;
  }, [c1, ranges, s?.readingOnly]);
  const label = book ? `${bookLabel(book, lang)} ${ch}` : '';
  // cloud_49 T14 / T15: «Слухати главу» - the first text's verses (never cs / csg / grc, A-222 / A-229); the verse = the step
  const speechLang = k1 === 'uk' || k1 === 'ru' || k1 === 'en' ? k1 : null;
  const doc = useMemo<ReadDoc | null>(() => (speechLang && book && verses.length && s
    ? { key: `bible:${book.code}:${ch}:${speechLang}:${s.readingOnly && ranges ? 'r' : 'w'}`, title: label, lang: speechLang, unit: 'verse', keys: verses.map((v) => v.v),
        home: chapterPath(book.slug, ch, ranges && (s.readingOnly || chs.length > 1) ? rRaw : null),
        paras: verses.map((v) => v.parts.map((p) => partText(p, speechLang, s.stress)).join(' ')), labels: verses.map((v) => (chs.length > 1 ? `${chOf(v.v)}:${vOf(v.v)}` : vOf(v.v))) }
    : null), [speechLang, book, verses, ch, chs, label, s?.stress, s?.readingOnly, ranges]); // eslint-disable-line react-hooks/exhaustive-deps
  useReadable(doc, textRef, chapterPath(slug, ch), () => targetV != null || parBack.current.has(loc.key), verses);
  const prev = m && book ? neighbour(m, book, chs[0], -1) : null; // T4: back from the reading's first chapter, on from its last
  const next = m && book ? neighbour(m, book, lastCh, 1) : null;
  // T4 (A-277): the end of «Тільки читання»: verses left in its last chapter = the whole opens FOR THIS OPENING (`over`, never saved), the reading's
  // last verse stays where it is on the screen; the reading ends its chapter = the next chapter (a history entry); the last one of all = no button
  const lastV = c1?.verses.length ? c1.verses[c1.verses.length - 1].v : 0;
  const endV = ranges ? vkey(ranges[ranges.length - 1][2], ranges[ranges.length - 1][3]) : 0;
  const more = !ranges || !s?.readingOnly || !lastV || !book ? null
    : endV < lastV ? { at: endV, label: keysLabel(book, lang, [endV + 1, lastV]) } : next ? { at: 0, label: `${bookLabel(next.book, lang)} ${next.ch}` } : null;
  const keepAt = useRef<{ v: number; top: number } | null>(null);
  const [opened, setOpened] = useState({ key: '', label: '' }); // said politely once the rest is open
  const goMore = () => {
    if (!more || !book) return;
    if (!more.at) { go(1); return; }
    const el = textRef.current?.querySelector<HTMLElement>(keyCss(more.at));
    if (el) keepAt.current = { v: more.at, top: el.getBoundingClientRect().top };
    scrolledFor.current = openedAs(false); // no arrival: the page does not jump to the reading's first verse
    setOpened({ key: loc.key, label: more.label });
    setOver({ key: loc.key, p: { ...(over?.key === loc.key ? over.p : {}), readingOnly: false } });
  };
  useLayoutEffect(() => { // in the frame that draws the rest (WebKit has no scroll anchoring of its own: the correction is ours), once more after it
    const k = keepAt.current, el = k && !s?.readingOnly ? textRef.current?.querySelector<HTMLElement>(keyCss(k.v)) : null;
    if (!k || !el) return;
    keepAt.current = null;
    // `jumpAt` always: Chrome's own anchoring may have moved the page already - that is no scroll of the person (the header would hide, 56 px)
    const right = () => { jumpAt.current = Date.now(); const by = el.getBoundingClientRect().top - k.top; if (Math.abs(by) > 0.5 && scroller.current) scroller.current.scrollTop += by; };
    right();
    requestAnimationFrame(() => { right(); measure(); write(); });
    textRef.current?.querySelector<HTMLElement>(`${keyCss(k.v + 1)} .rd-n--btn`)?.focus({ preventScroll: true });
  });
  // A-250 (3): the previous and next chapter of the open text(s) parsed ahead (the second text too when «поруч» is on)
  useEffect(() => {
    if (!db || !c1) return;
    for (const n of [next, prev]) if (n) for (const k of [k1, k2]) if (k) prefetchChapter(db, k, n.book.code, n.ch);
  }, [db, !!c1, k1, k2, next?.book.code, next?.ch, prev?.book.code, prev?.ch]); // eslint-disable-line react-hooks/exhaustive-deps
  const twoCols = !!k2 && wide;

  // cloud_49 T19-T21 (A-232 (2)(4), A-233 (6)): verses picked by their numbers, the saved quotes' ❝ / ground, the system selection's
  // «В цитати», «Перейти до місця» (state {v, quote}) = the verses flashed for 2 s + «Ваша цитата · Мф. 5:3»
  const { quotes } = useQuotes();
  const addQuote = useAddQuote();
  const toast = useToast();
  const pickKey = `${book?.code}|${ch}|${k1}`;
  // cloud_51 T10 (A-264): this chapter's bookmarks (one ribbon per bookmark before its verse's number, first text only); the sheet's door
  const bmAll = useBookmarks().all;
  const chapterBms = useMemo(() => {
    const out = new Map<number, Bookmark[]>();
    for (const b of bmAll) if (b.code === book?.code && chs.includes(b.ch)) { const k = vkey(b.ch, b.v); out.set(k, [...(out.get(k) ?? []), b]); }
    return out;
  }, [bmAll, book?.code, chs]);
  const [bmSheet, setBmSheet] = useState<{ v: number; verse: boolean } | null>(null);

  const table = useParallels(!!c1 && front);
  const range = pickS.key === pickKey ? pickS.r : null;
  const side: 1 | 2 = range && pickS.side === 2 && k2 && c2 ? 2 : 1;
  const [kP, cP] = side === 2 ? [k2, c2] : [k1, c1]; // T9 (A-264 (2h)): the tapped text is the one lit, copied, quoted, shared
  const saved = useMemo(() => {
    const out = new Map<TextKey, Map<number, QMark[]>>();
    for (const [k, c] of [[k1, c1], [k2, c2]] as const) if (book && k && c) out.set(k, new Map(chs.flatMap((n) => [...savedMarks(quotes, book.code, n, k, versesOf(c, n), (v) => v.parts.map((x) => partText(x, k, !!s?.stress)).join(' '))].map(([v, q]) => [vkey(n, v), q] as const))));
    return out;
  }, [quotes, book, chs, k1, c1, k2, c2, s?.stress]);
  // A-248 (4): the arrival lights exactly the quote's words LIGHT_MS (3 s), then the CSS fade (1 s); a tap ends it at once
  const qst = (loc.state as { quote?: { id?: number; v1: number; v2: number; place: string } } | null)?.quote ?? null;
  const foundV = st?.found && st.v ? vkey(ch, st.v) : null;
  const foundTo = foundV ? Math.max(foundV, st?.to ?? 0) : 0; // A-287 (4): a parallel place lights ALL its verses
  const [litDone, setLitDone] = useState('');
  useEffect(() => {
    if ((!qst && !foundV) || jumped !== loc.key) return;
    const end = () => setLitDone(loc.key);
    const h = window.setTimeout(end, LIGHT_MS);
    const tap = () => end();
    const arm = window.setTimeout(() => document.addEventListener('pointerdown', tap, { capture: true, once: true }), 600);
    return () => { window.clearTimeout(h); window.clearTimeout(arm); document.removeEventListener('pointerdown', tap, { capture: true }); };
  }, [qst, foundV, loc.key, jumped]);
  const lighting = (!!qst || !!foundV) && jumped === loc.key && litDone !== loc.key;
  // cloud_51 T8 (A-259): the find in this chapter - THE search engine, this book + chapter, both shown texts; a stop = one found place
  const findKey = `${book?.code}|${ch}`;
  const find = findS?.key === findKey ? findS.q : null; // another chapter closes it
  const setFind = (q: string | null) => setFindS(q == null ? null : { key: findKey, q });
  const [fw, setFw] = useState<{ q: string; words: Map<TextKey, FindWords>; sim: string | null; short: boolean } | null>(null);
  const [cur, setCur] = useState(0);
  const findBox = useRef<HTMLInputElement>(null);
  const closeFind = () => { setFind(null); setFw(null); setCur(0); };
  useBackCloses(find != null, closeFind);
  const ask = typedQuery(find ?? '');
  useEffect(() => {
    if (!db || !ask || !book) return;
    let on = true;
    const h = window.setTimeout(() => {
      void Promise.all([k1, k2].filter((x): x is TextKey => !!x).map(async (k) => {
        const { r, verses: vs } = await searchScripture(db, k, ask, [book.code]);
        const here = (a: number[]) => a.filter((i) => chs.includes(vs[i].ch));
        const t1 = here(r.tier1), t2 = here(r.tier2);
        const ws = t1.length ? r.marks : t2.length ? r.similarMarks : [];
        return { k, short: r.ignoredOnly, w: { words: ws.filter((x) => !x.includes(' ')), phrases: ws.filter((x) => x.includes(' ')) }, sim: !t1.length && t2.length ? [...new Set(r.similarMarks)].join(', ') : null };
      })).then((xs) => { if (on) { setFw({ q: ask, words: new Map(xs.map((x) => [x.k, x.w])), sim: xs[0]?.sim ?? null, short: xs.every((x) => x.short) }); setCur(0); } }, () => undefined);
    }, 250);
    return () => { on = false; window.clearTimeout(h); };
  }, [db, ask, k1, k2, book, chs]);
  const stops = useMemo(() => {
    if (!fw || fw.q !== ask || !k1) return null;
    const by2 = new Map((c2?.verses ?? []).map((v) => [v.v, v]));
    const text = (v: Verse | undefined, k: TextKey) => (v ? { k, text: v.parts.map((x) => partText(x, k, !!s?.stress)).join(' ') } : null);
    const rows = verses.map((v) => ({ v: v.v, texts: [text(v, k1), k2 ? text(by2.get(v.v), k2) : null] }));
    const r = chapterStops(rows, fw.words);
    // «Схожі слова: …» = the words found HERE (not every similar form of the whole text)
    const seen = new Set<string>();
    for (const row of rows) for (const x of row.texts) for (const st of (x && r.at.get(x.k)?.get(row.v)) ?? []) seen.add(x!.text.slice(st.from, st.to).toLowerCase());
    return { ...r, words: [...seen].join(', ') };
  }, [fw, ask, verses, k1, k2, c2, s?.stress]);
  const nStops = stops?.n ?? 0;
  useEffect(() => { // the current stop: its own look and ~1/3 of the screen
    const box = textRef.current; if (!box) return;
    box.querySelectorAll('mark.f-hit--cur').forEach((e) => e.classList.remove('f-hit--cur'));
    const ms = Array.from(box.querySelectorAll<HTMLElement>(`mark[data-stop="${cur}"]`));
    ms.forEach((e) => e.classList.add('f-hit--cur'));
    if (!ms[0]) return;
    const line = findBox.current?.closest('.rd-find');
    jumpAt.current = Date.now(); scrollToThird(ms[0], (line?.clientHeight ?? 0) + 8);
    // T10: the doors come a moment later and a large text makes the line tall: the current place is never left under it
    if (!line || typeof ResizeObserver === 'undefined') return;
    const clear = () => {
      const by = line.getBoundingClientRect().bottom + 8 - ms[0].getBoundingClientRect().top;
      if (by > 0 && by < line.clientHeight + 8 && scroller.current) { jumpAt.current = Date.now(); scroller.current.scrollTop -= by; }
    };
    const ro = new ResizeObserver(clear); ro.observe(line);
    return () => ro.disconnect();
  }, [stops, cur]);
  useWholeWords(labelEl, label, find == null);
  useLayoutEffect(() => {
    const el = lineEl.current, host = content.current;
    if (!el || !host || typeof ResizeObserver === 'undefined') return;
    const size = () => { // without the status bar's part (`rd--bare`)
      const h = el.offsetHeight - (parseFloat(getComputedStyle(el).paddingTop) || 4) + 4;
      if (h > 0) { lineH.current = h; host.style.setProperty('--rd-line', `${h}px`); }
    };
    const ro = new ResizeObserver(size); ro.observe(el); size();
    return () => ro.disconnect();
  }, [find == null, !!book]); // eslint-disable-line react-hooks/exhaustive-deps -- the line stands while no find is open
  const stepFind = (d: 1 | -1) => { findBox.current?.blur(); setCur((c) => stepStop(c, nStops, d)); };
  const pick: Pick = {
    ch, find: stops?.at, range, side, saved, bms: chapterBms, openMark: (v) => setBmSheet({ v, verse: true }), lit: lighting ? qst?.id ?? null : null, found: foundV ? { v: foundV, to: foundTo, lit: lighting } : null,
    toggle: (v, sd) => { // a verse picked -> the system selection is dropped; widening keeps the first tapped text
      document.getSelection()?.removeAllRanges();
      setPickS((cur) => { const r0 = cur.key === pickKey ? cur.r : null; return { key: pickKey, r: nextRange(r0, v), side: r0 ? cur.side : sd }; });
    },
    open: (id) => navigate(quotePath(id)),
  };
  // A-287: the picked verses' parallel places (the picked SIDE's text), the sheet over the chapter
  const parGroups = (r: Range2) => parallelsOf(table, book?.code ?? '', (cP?.verses ?? []).map((v) => v.v).filter((v) => v >= r[0] && v <= r[1]));
  const parAt = useMemo(() => (par && book && c1 ? parallelsOf(table, book.code, c1.verses.map((v) => v.v).filter((v) => v >= par.r[0] && v <= par.r[1])) : null), [par, book, c1, table]);
  const closePar = () => {
    const r = par?.r; setPar(null);
    if (r) window.setTimeout(() => textRef.current?.querySelector<HTMLElement>(`${keyCss(r[0])} .rd-n--btn`)?.focus({ preventScroll: true }), 60); // the reader stays on the verse
  };
  const goPar = (x: PlaceWords, scroll: number) => {
    const b = m ? bookByCode(m, x.p[0]) : undefined;
    if (!b || !par) return;
    parBack.current.set(loc.key, { ...par, scroll, top: scroller.current?.scrollTop ?? 0 });
    setPar(null);
    navigate(chapterPath(b.slug, chOf(x.from)), { state: { v: vOf(x.from), to: x.to, text: par.k, found: true } });
  };
  useEffect(() => { // back on the entry a place was opened from: the same verse, the same list at the same scroll
    if (!front || !mine || live.key !== loc.key) return;
    const b = parBack.current.get(loc.key);
    if (b) { parBack.current.delete(loc.key); setPar(b); }
  }, [front, mine, live.key, loc.key]);
  const goSearch = (d: SearchDoor) => { if (!book) return; keepFind.current = true; navigate(bookPath(book.slug), { state: d }); };
  const clearPick = () => setPickS({ key: '', r: null, side: 1 });
  // T9 (A-264 (2a-d)): ONE listener on the text - a plain tap = the verse menu, system-selected words = the selection bar, never both
  const tap = useRef({ toggle: pick.toggle, clear: clearPick, lit: lighting });
  useEffect(() => { tap.current = { toggle: pick.toggle, clear: clearPick, lit: lighting }; });
  const hasText = !!c1 && !!s && !!m;
  useEffect(() => {
    const box = textRef.current;
    if (!box || !hasText) return;
    return listenVerseTap(box, { onVerse: (v, sd) => tap.current.toggle(v, sd), onSelect: () => tap.current.clear(), lit: () => tap.current.lit });
  }, [hasText]);
  // (2g) the tapped verse is never left under the menu: the text goes up by what the menu covers, the first line stays visible
  const last = range ? range[1] : 0;
  useEffect(() => {
    if (!last) return;
    const h = window.setTimeout(() => {
      const el = textRef.current?.querySelector(keyCss(last)), d = document.querySelector('[data-testid="qpick"]');
      if (!el || !d) return;
      const r = el.getBoundingClientRect(), top = d.getBoundingClientRect().top - 8, head = (textRef.current?.closest('ion-content')?.getBoundingClientRect().top ?? 0) + 72;
      const by = Math.min(r.bottom - top, r.top - head);
      if (by > 0) { jumpAt.current = Date.now(); void content.current?.scrollByPoint(0, by, 150); }
    }, 60);
    return () => window.clearTimeout(h);
  }, [last]);
  const pickQuote = (comment: boolean) => {
    if (!range || !m || !book || !kP || !cP) return;
    const q = chapterQuote(m, book, kP, chOf(range[0]), versesOf(cP, chOf(range[0])), vOf(range[0]), vOf(range[1]), lang);
    clearPick();
    if (q) void addQuote(q, comment);
  };
  const pickWords = () => (range && cP ? cP.verses.filter((v) => v.v >= range[0] && v.v <= range[1]).map(verseWords).join(' ') : '');
  const pickShare = () => {
    if (!range || !m || !book || !kP || !cP) return;
    const q = chapterQuote(m, book, kP, chOf(range[0]), versesOf(cP, chOf(range[0])), vOf(range[0]), vOf(range[1]), lang);
    clearPick();
    if (q) void shareNew(q, t, m);
  };
  const pickCopy = async () => {
    if (!range || !book || !cP) return;
    const words = cP.verses.filter((v) => v.v >= range[0] && v.v <= range[1]).map(verseWords).join(' ');
    clearPick();
    if (await copyText(`${words}\n— ${keysLabel(book, lang, range)}`)) toast(t('card.copied'), { duration: 1500 });
  };
  useQuotable(textRef, (sel) => {
    if (!m || !book || !k1 || !c1) return null;
    const at = (n: Node) => (n.nodeType === 1 ? (n as Element) : n.parentElement)?.closest<HTMLElement>('[data-v]') ?? null;
    const r = sel.getRangeAt(0);
    const a = at(r.startContainer), b = at(r.endContainer);
    if (!a || !b) return null;
    // T9 (A-264 (2h)): words selected in the second text are quoted from it (v1.0.23: nothing happened); a selection over both = the first
    const two = !!k2 && !!c2 && !!r.startContainer.parentElement?.closest('.rv__b') && !!r.endContainer.parentElement?.closest('.rv__b');
    const [kS, cS] = two ? [k2!, c2!] : [k1, c1];
    // T4 (A-275): a quote has ONE chapter's address: words selected over the border of two chapters = the part in the first of them
    const [ka, kb] = [keyAt(a), keyAt(b)].sort((x, y) => x - y), qch = chOf(ka);
    const own = versesOf(cS, qch);
    const v1 = vOf(ka), v2 = chOf(kb) === qch ? vOf(kb) : own[own.length - 1].v;
    const words = selectedText(sel, two ? SEL_SKIP.replace('.rv__b', '.rv__a') : SEL_SKIP);
    if (!words) return null;
    const one = own.find((v) => v.v === v1);
    const whole = one ? verseWords(one) : '';
    const at0 = whole.indexOf(words);
    const frag = ka === kb && words !== whole ? { text: words, from: Math.max(0, at0), to: Math.max(0, at0) + words.length } : undefined;
    return chapterQuote(m, book, kS, qch, own, v1, v2, lang, frag);
  }, 'scripture');

  return (
    <IonPage>
      <PageHeader title={book ? bookLabel(book, lang) : t('scripture.title')} name={book ? bookLong(book, lang) : undefined} hidden={hdrHidden} end={<>
        {doc && <SpeakerButton docKey={doc.key} />}
        {book && (
          <IonButton onClick={() => { clearPick(); setBmSheet({ v: placeV.current, verse: false }); }} aria-label={t(chapterBms.size ? 'bookmarks.icon_on_a11y' : 'bookmarks.icon_a11y')} data-testid="bm-icon">
            <IonIcon slot="icon-only" icon={chapterBms.size ? bookmark : bookmarkOutline} aria-hidden="true" /></IonButton>
        )}
      </>} />
      <IonContent ref={content} scrollEvents onIonScroll={(e) => onScroll(e.detail.scrollTop)} className={`rd-page rd--${ground}${hdrHidden ? ' rd--bare' : ''}`} data-testid="bible-chapter"
        data-book={book?.code} data-ch={ch} data-text={k1 ?? ''} data-second={k2 ?? ''} data-ground={ground}>
        {find != null ? (
          <div className="rd-line rd-find" slot="fixed" role="search" data-testid="rd-find">
            <div className="rd-find__box">{/* A-276: the ✕ inside; a div - a label would take the button's tap */}
              <IonIcon icon={searchOutline} aria-hidden="true" />
              <input ref={findBox} autoFocus type="search" enterKeyHint="search" value={find} placeholder={t('find.field')} aria-label={t('find.field')}
                onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (nStops) setCur((c) => stepStop(c, nStops, 1)); else e.currentTarget.blur(); } }} data-testid="find-field" />
              <span className="rd-find__n" aria-live="polite" data-testid="find-count">{ask && stops ? (nStops ? t('find.count', { i: cur + 1, n: nStops }) : '0') : ''}</span>
              <button type="button" className="rd-find__b" onClick={closeFind} aria-label={t('common.close')} data-testid="find-close"><IonIcon icon={closeOutline} aria-hidden="true" /></button>
            </div>
            <button type="button" className="rd-find__b" disabled={!nStops} onClick={() => stepFind(-1)} aria-label={t('find.prev')} data-testid="find-prev"><IonIcon icon={chevronUp} aria-hidden="true" /></button>
            <button type="button" className="rd-find__b" disabled={!nStops} onClick={() => stepFind(1)} aria-label={t('find.next')} data-testid="find-next"><IonIcon icon={chevronDown} aria-hidden="true" /></button>
            {ask && stops && (fw?.short || (fw?.sim && nStops > 0)) && (
              <div className="rd-find__strip" data-testid="find-strip">
                {fw.short ? <span data-testid="find-short">{t('bsearch.short')}</span> : `${t('bsearch.similar')}: ${stops.words}`}
              </div>
            )}
            {ask && stops && !fw?.short && book && s && <Elsewhere q={ask} book={book} ch={ch} chs={chs} first={s.text} civil={s.civil} has={nStops > 0} go={goSearch} />}
          </div>
        ) : <div className="rd-line" slot="fixed" ref={lineEl} data-testid="rd-line">
          <button type="button" className="rd-round rd-glass" onClick={() => { clearPick(); if (db && k1) { warmScripture(db, k1); if (k2) warmScripture(db, k2); } setFind(''); }} aria-label={t('find.field')} data-testid="rd-find-open"><IonIcon icon={searchOutline} aria-hidden="true" /></button>
          <button type="button" className="rd-round" disabled={!prev} onClick={() => go(-1)} aria-label={t('scripture.prev')} data-testid="rd-prev"><IonIcon icon={chevronBack} aria-hidden="true" /></button>
          <button type="button" className="rd-label" onClick={() => book && navigate(`/bible/${book.slug}`)} data-testid="rd-label"
            aria-label={book ? `${label} — ${bookLong(book, lang)} ${ch}. ${t('scripture.chapters')}` : undefined} title={book ? `${bookLong(book, lang)} ${ch}` : undefined}>
            <span ref={labelEl} className="rd-label__in">{label.replace(/\S+ \d+$/, '')}<span className="rd-label__nw">{/\S+ \d+$/.exec(label)?.[0] ?? ''}</span></span> <IonIcon icon={caretDown} aria-hidden="true" />
          </button>
          <button type="button" className="rd-round" disabled={!next} onClick={() => go(1)} aria-label={t('scripture.next')} data-testid="rd-next"><IonIcon icon={chevronForward} aria-hidden="true" /></button>
          <button type="button" className="rd-set" onClick={() => { closeFind(); setPanel(true); }} aria-label={t('scripture.settings')} data-testid="rd-settings">
            <IonIcon icon={settingsOutline} aria-hidden="true" /><span aria-hidden="true">Aa</span>
          </button>
        </div>}
        <div className="rd" {...swipe} style={s ? { fontSize: `${READER_SIZES[s.size] / 16}rem` } : undefined}>
          <div className={`rd__in${s?.spacing === 'more' ? ' rd--loose' : ''}${twoCols ? ' rd--cols' : ''}`} ref={textRef}>
            {book && <div className="rd-meta"><ChapterEye code={book.code} ch={ch} shown={textRef} /></div>}
            {ranges && book && (
              <div className="rd-reading" data-testid="rd-reading">
                <p className="rd-reading__h" title={bookLong(book, lang)}>{t('scripture.reading', { ref: partsLabel(book, lang, ranges) })}</p>
                <div className="rd-reading__sw" role="radiogroup" aria-label={t('scripture.reading', { ref: partsLabel(book, lang, ranges) })}>
                  {(['only', 'whole'] as const).map((w) => {
                    const on = (w === 'only') === !!s?.readingOnly;
                    return <button key={w} type="button" role="radio" aria-checked={on} className={`rpanel__pill${on ? ' rpanel__pill--on' : ''}`}
                      onClick={() => change({ readingOnly: w === 'only' })} data-testid={`rd-reading-${w}`}>{t(w === 'only' ? 'scripture.reading_only' : 'scripture.whole')}</button>;
                  })}
                </div>
              </div>
            )}
            <ListenButton doc={doc} />
            {c1 === undefined || !s || !m ? <div className="bible__wait"><Busy /></div> : !c1 ? null : (
              <PickCtx.Provider value={pick}>
                <ChapterText ch={ch} c1={c1} c2={k2 ? c2 ?? null : null} k1={k1!} k2={k2} verses={verses} s={s} ranges={ranges} twoCols={twoCols} />
              </PickCtx.Provider>
            )}
            {more && (
              <button type="button" className="rd-more" onClick={goMore} data-testid="rd-more"><b>{t('reading.continue')}</b><span>{more.label}</span></button>
            )}
            <span className="sr-only" role="status">{opened.key === loc.key ? opened.label : ''}</span>
            {c1 && m && k1 && (
              <div className={twoCols ? 'rd-row' : undefined}>
                <div><SourceLine m={m} k={k1} /></div>
                {k2 && <div><SourceLine m={m} k={k2} /></div>}
              </div>
            )}
          </div>
          {book && c1 && !more?.at && <ChapterEnd book={book} ch={lastCh} />}
          {book && (
            <div className="rd-arrows">
              <IonButton fill="outline" disabled={!prev} onClick={() => go(-1)} data-testid="rd-prev2" aria-label={prev ? `${bookLabel(prev.book, lang)} ${prev.ch} — ${bookLong(prev.book, lang)} ${prev.ch}` : undefined}>
                <IonIcon slot="start" icon={chevronBack} aria-hidden="true" />{prev ? `${bookLabel(prev.book, lang)} ${prev.ch}` : t('scripture.prev')}</IonButton>
              <IonButton fill="outline" disabled={!next} onClick={() => go(1)} data-testid="rd-next2" aria-label={next ? `${bookLabel(next.book, lang)} ${next.ch} — ${bookLong(next.book, lang)} ${next.ch}` : undefined}>
                {next ? `${bookLabel(next.book, lang)} ${next.ch}` : t('scripture.next')}<IonIcon slot="end" icon={chevronForward} aria-hidden="true" /></IonButton>
            </div>
          )}
        </div>
        {book && <ShareFooter title={`${bookLong(book, lang)}, ${ch}`} url={siteUrl(chapterSiteUrl(book.slug, ch), lang)} />}
        {qst && lighting && <div className="resume-pill q-pill" role="status" data-testid="q-pill">❝ {t('quotes.pill', { place: qst.place })}</div>}
        {foundV && !qst && lighting && book && <div className="resume-pill q-pill" role="status" data-testid="bs-pill">{partsLabel(book, lang, [partsOf(foundV, foundTo)])}</div>}
        {range && book && (
          <QuotePickBar head={`${keysLabel(book, lang, range)} · ${tCount(t, lang, 'quotes.verse', range[1] - range[0] + 1)}${side === 2 && kP ? ` · ${textName(t, kP)}` : ''}`}
            acts={{ kind: 'scripture', copy: () => void pickCopy(), add: () => pickQuote(false), comment: () => pickQuote(true), share: pickShare, words: pickWords }} onClose={clearPick}
            below={(() => { const g = parGroups(range), n = g[0].length + g[1].length; return n > 0 && kP && <ParallelsRow n={n} onOpen={() => { const r = range; clearPick(); setPar({ r, k: kP, scroll: 0 }); }} />; })()}
            mark={<button type="button" className="qpick__mark" onClick={() => { const v = range[0]; clearPick(); setBmSheet({ v, verse: true }); }} data-testid="qpick-mark">
              <span><IonIcon icon={bookmarkOutline} aria-hidden="true" />{t('bookmarks.word')}</span></button>} />
        )}
        {book && k1 && <ParallelsSheet at={parAt} label={par ? keysLabel(book, lang, par.r) : ''} k={par?.k ?? k1} stress={!!s?.stress} scroll={par?.scroll ?? 0} onClose={closePar} go={goPar} />}
        {book && <BookmarkSheet open={!!bmSheet} onClose={() => setBmSheet(null)} place={{ code: book.code, ch: chOf(bmSheet?.v ?? vkey(ch, 1)), v: vOf(bmSheet?.v ?? 1) }} verse={!!bmSheet?.verse} book={book} />}
        {s && <ReaderPanel open={panel} onClose={() => setPanel(false)} s={s} set={change} sample={c1?.verses[0] ?? null} hasReading={!!ranges} groundShown={ground} />}
      </IonContent>
    </IonPage>
  );
}

/** the verses: by verse (each its own line) or run on (paragraphs break at a heading, a pilcrow at the verse's start, a zachalo); a second
 *  text = each verse with the same verse of the second text under it (< 600 px) or beside it (>= 600 px, two columns) */
function ChapterText({ ch, c1, c2, k1, k2, verses, s, ranges, twoCols }: { ch: number; c1: Chapter; c2: Chapter | null; k1: TextKey; k2: TextKey | null; verses: Verse[];
  s: ReaderSettings; ranges: Part4[] | null; twoCols: boolean }) {
  const { t } = useApp();
  const by2 = useMemo(() => new Map((c2?.verses ?? []).map((v) => [v.v, v])), [c2]);
  const zach = (v: number) => c1.zachala[String(v)];
  const own = useVerseClass();
  const hl = (v: number) => (ranges && inRanges(v, ranges) && !s.readingOnly ? ' rv--hl' : '') + own(v);
  const Zach = ({ v }: { v: number }) => (zach(v) ? <span className="rd-zach" data-testid={`rd-zach-${tid(ch, v)}`}>{t('scripture.zachalo', { n: zach(v) })}</span> : null);
  const at = (v: number) => ({ 'data-ch': chOf(v), 'data-v': vOf(v) });
  // T4 (A-275): each next chapter of the reading under its own heading
  const opens = (i: number) => i > 0 && chOf(verses[i].v) !== chOf(verses[i - 1].v);
  const Ch = ({ i }: { i: number }) => (opens(i) ? <h2 className="rd-ch" data-testid={`rd-ch-${chOf(verses[i].v)}`}>{t('scripture.chapter_n', { n: chOf(verses[i].v) })}</h2> : null);
  if (k2) {
    return (
      <div className="rd-text selectable" data-testid="rd-text">
        {verses.map((v, i) => (
          <Fragment key={v.v}>
            <Ch i={i} /><Zach v={v.v} />
            <div className={`rv rd-row${hl(v.v)}`} {...at(v.v)} data-ra={i} data-testid={`rv-${tid(ch, v.v)}`}>
              <p className="rv__a" lang={LANG_ATTR[k1]}><VerseBody verse={v} k={k1} s={s} num /></p>
              <p className="rv__b" lang={LANG_ATTR[k2]} data-testid={`rv2-${tid(ch, v.v)}`}>{c2 ? <VerseBody verse={by2.get(v.v)} k={k2} s={s} num={twoCols} side={2} /> : null}</p>
            </div>
          </Fragment>
        ))}
      </div>
    );
  }
  if (s.byVerse) {
    return (
      <div className="rd-text selectable" lang={LANG_ATTR[k1]} data-testid="rd-text">
        {verses.map((v, i) => (
          <Fragment key={v.v}><Ch i={i} /><Zach v={v.v} /><p className={`rv${hl(v.v)}`} {...at(v.v)} data-ra={i} data-testid={`rv-${tid(ch, v.v)}`}><VerseBody verse={v} k={k1} s={s} num /></p></Fragment>
        ))}
      </div>
    );
  }
  const paras: Verse[][] = [];
  verses.forEach((v, i) => {
    const breaks = i === 0 || opens(i) || !!zach(v.v) || v.parts.some((p) => p.headings.length || p.pilcrows.includes(0));
    if (breaks) paras.push([v]); else paras[paras.length - 1].push(v);
  });
  return (
    <div className="rd-text rd-text--run selectable" lang={LANG_ATTR[k1]} data-testid="rd-text">
      {paras.map((p) => (
        <Fragment key={p[0].v}>
          <Ch i={verses.indexOf(p[0])} /><Zach v={p[0].v} />
          <p className="rd-para">{p.map((v) => <span key={v.v} className={`rv${hl(v.v)}`} {...at(v.v)} data-ra={verses.indexOf(v)} data-testid={`rv-${tid(ch, v.v)}`}><VerseBody verse={v} k={k1} s={s} num /> </span>)}</p>
        </Fragment>
      ))}
    </div>
  );
}
