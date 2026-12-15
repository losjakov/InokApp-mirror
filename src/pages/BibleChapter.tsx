import { holdScreen } from '@/native/keepAwake';
import { awakeIdle } from '@/state/awakeIdle';
import { IonButton, IonContent, IonIcon, IonPage, useIonRouter, useIonViewDidEnter, useIonViewWillLeave } from '@ionic/react';
import { caretDown, chevronBack, chevronForward, settingsOutline } from 'ionicons/icons';
import { createContext, Fragment, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { Busy } from '@/components/Busy';
import { ShareFooter } from '@/components/ShareFooter';
import { useSwipe } from '@/components/useSwipe';
import { useViewsEye } from '@/components/ViewsEye';
import { ReaderPanel } from '@/components/bible/ReaderPanel';
import { ListenButton, SpeakerButton, useReadable } from '@/components/ReadAloud';
import type { ReadDoc } from '@/state/readAloud';
import { prefetchChapter, useChapterText, useManifest } from '@/components/bible/useBible';
import { bookBySlug, bookLabel, bookLong, chapterPath, chapterSiteUrl, inRanges, LANG_ATTR, neighbour, parseR, partText, refLabel, sourceUrl } from '@/data/bible/refs';
import { saveBiblePlace } from '@/data/bible/place';
import type { BibleBook, BibleManifest, Chapter, Part, Span, TextKey, Verse } from '@/data/bible/types';
import { openLink, siteUrl } from '@/native/intents';
import { isNative } from '@/native/platform';
import { groundOf, keyOf, OFFERED, READER_SIZES, useReaderSettings, type OfferedText, type ReaderSettings } from '@/state/readerSettings';
import { isDark } from '@/state/theme';
import { useWide } from '@/state/useWide';
import { useApp } from '@/state/AppContext';
import { QuotePickBar } from '@/components/bible/QuotePickBar';
import { shareNew } from '@/components/SelectionBar';
import { chapterQuote, pickedRange, savedMarks, verseWords, type QMark } from '@/components/bible/chapterQuote';
import { LIGHT_MS, holdPlace, scrollToThird } from '@/components/quoteRange';
import { quotePath, selectedText, useAddQuote, useQuotable, useQuotes } from '@/state/quotes';
import { copyText } from '@/native/intents';
import { tCount } from '@/i18n';
import { useToast } from '@/components/toast';

const SAVE_MS = 700;
/** the span kinds of a pack (en: KJV's supplied words `add`, the words of Christ `wj`, the divine name `nd`) -> the reader's look */
const SPAN_CLASS: Record<string, string> = { add: 'rd-add', wj: 'rd-wj', nd: 'rd-nd' };

/** a part's words with its spans (only where the printed string is `text` - the spans count in it) and A-248's saved-quote marks: ❝ before
 *  a quote's first word, its words underlined (`.q-u`, lit on arrival); `marks` are [from, to) of THIS part's shown string */
function Words({ p, k, stress, marks = [], lit = null, open, vno }: { p: Part; k: TextKey; stress: boolean; marks?: QMark[]; lit?: number | null; open?: (id: number) => void; vno?: number }) {
  const { t } = useApp();
  const s = partText(p, k, stress);
  const spans = s === p.text ? [...p.spans].sort((a: Span, b: Span) => a[1] - b[1]) : [];
  const ok: Span[] = []; let end = 0;
  for (const sp of spans) if (sp[1] >= end && sp[2] <= s.length) { ok.push(sp); end = sp[2]; } // an overlapping / broken span: the words stay plain
  if (!ok.length && !marks.length) return <>{s}</>;
  const cuts = new Set<number>([0, s.length]);
  for (const sp of ok) { cuts.add(sp[1]); cuts.add(sp[2]); }
  for (const m of marks) { cuts.add(Math.max(0, m.from)); cuts.add(Math.min(s.length, m.to)); }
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
    out.push(cls ? <span key={x} className={cls} data-q={qs.length ? qs.join(' ') : undefined}>{words}</span> : words);
  });
  return <>{out}</>;
}

/** cloud_49 T19: the picked verses (a tap on a number; more numbers add verses) and this chapter's saved quotes (❝) */
interface Pick { picked: Set<number>; toggle(v: number): void; saved: Map<number, QMark[]>; open(id: number): void; lit: number | null; found: { v: number; lit: boolean } | null }
const PickCtx = createContext<Pick | null>(null);
/** the verse number = a real button «Вірш {n}: виділити» (TalkBack / VoiceOver), pressed while picked */
function VerseNo({ v }: { v: number }) {
  const { t } = useApp();
  const p = useContext(PickCtx);
  if (!p) return <sup className="rd-n">{v}</sup>;
  const on = p.picked.has(v);
  return <button type="button" className={`rd-n rd-n--btn${on ? ' rd-n--on' : ''}`} aria-pressed={on} aria-label={t('quotes.verse_a11y', { n: v })}
    onClick={() => p.toggle(v)} data-testid={`rd-n-${v}`}>{v}</button>;
}
/** the verse's own classes: a reading (`?r=`), a picked verse (A-248: a saved quote marks its WORDS - Words - never the verse's ground) */
function useVerseClass(): (v: number) => string {
  const p = useContext(PickCtx);
  // A-247: a search result's verse is lit on arrival as a quote's words are (A-248: LIGHT_MS, then the 1 s fade - one look)
  return (v: number) => (p?.picked.has(v) ? ' rv--pick' : '') + (p?.found?.v === v ? ` rv--found${p.found.lit ? ' rv--lit' : ''}` : '');
}

/** one verse of one text: its headings (en), the number (canonical `v`, the reader's numbering), the words */
function VerseBody({ verse, k, s, num }: { verse: Verse | undefined; k: TextKey; s: ReaderSettings; num: boolean }) {
  const { t } = useApp();
  const p = useContext(PickCtx);
  if (!verse || !verse.parts.length) return <span className="rd-supplied">{t('scripture.supplied')}</span>;
  const marks = num ? p?.saved.get(verse.v) ?? [] : [];
  const lens = verse.parts.map((part) => partText(part, k, s.stress).length);
  const bases = lens.map((_, i) => lens.slice(0, i).reduce((a, b) => a + b + 1, 0)); // the parts are joined by one space (savedMarks' `shown`)
  const partOf = (x: number) => { const i = bases.findIndex((b, j) => x < b + lens[j] + 1); return i < 0 ? lens.length - 1 : i; };
  return (
    <>
      {verse.parts.map((part, i) => {
        const base = bases[i], len = lens[i];
        const mine = marks.filter((m) => (m.to > base && m.from < base + len) || partOf(m.from) === i)
          .map((m) => ({ ...m, from: Math.min(len, Math.max(0, m.from - base)), to: Math.min(len, Math.max(0, m.to - base)), start: m.start && partOf(m.from) === i }));
        return (
          <Fragment key={i}>
            {part.headings.map((h, j) => <span key={j} className="rd-head" role="heading" aria-level={3}>{h.text}</span>)}
            {num && s.numbers && i === 0 && <VerseNo v={verse.v} />}
            <Words p={part} k={k} stress={s.stress} marks={mine} lit={p?.lit ?? null} open={p?.open} vno={verse.v} />{i < verse.parts.length - 1 ? ' ' : ''}
          </Fragment>
        );
      })}
    </>
  );
}

/** «Джерело: blagovist.info» under the last verse of a text that names its source (uk / cs / csg); a link opened in the browser (offline -> NetNotice) */
function SourceLine({ m, k }: { m: BibleManifest; k: TextKey }) {
  const { lang } = useApp();
  const line = m.texts.find((x) => x.key === k)?.source_line;
  const url = line ? sourceUrl(line) : null;
  if (!line || !url) return null;
  return <p className="rd-source" data-testid={`rd-source-${k}`}><a href={url} onClick={(e) => { e.preventDefault(); void openLink(url, lang); }}>{line}</a></p>;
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
/** the chapter paths reached by ›/‹ (or a swipe) in this run: their Back is instant (A-250 (5)) */
const STEPPED = new Set<string>();

export function BibleChapterPage() {
  const { t, lang, db, settings } = useApp();
  const { slug = '', ch: chS = '' } = useParams();
  const [q] = useSearchParams();
  const loc = useLocation();
  const navigate = useNavigate();
  const wide = useWide();
  const m = useManifest();
  const book: BibleBook | undefined = m ? bookBySlug(m, slug) : undefined;
  const ch = Math.max(1, Number(chS) || 1);
  const ranges = parseR(q.get('r'));
  const [stored, set] = useReaderSettings(lang);
  // a site link `?lang=` or the continue card's text shows THAT text for this open (the kept choice is not changed until the person picks one)
  const st = loc.state as { v?: number; text?: TextKey } | null;
  const askLang = q.get('lang') as OfferedText | null;
  const asked: Partial<ReaderSettings> | null = st?.text ? { text: (st.text === 'csg' ? 'cs' : st.text) as OfferedText, civil: st.text === 'csg' }
    : askLang && OFFERED.includes(askLang) ? { text: askLang } : null;
  const [over, setOver] = useState<{ key: string; p: Partial<ReaderSettings> } | null>(null);
  if (asked && over?.key !== loc.key) setOver({ key: loc.key, p: asked });
  const s: ReaderSettings | null = stored ? { ...stored, ...(over?.key === loc.key ? over.p : {}) } : null;
  if (s && s.second === s.text) s.second = null;
  const change = (p: Partial<ReaderSettings>) => { if (over) setOver({ key: loc.key, p: {} }); set(s ? { text: s.text, civil: s.civil, ...p } : p); };

  const k1 = s ? keyOf(s.text, s.civil) : null;
  const k2 = s?.second ? keyOf(s.second, s.civil) : null;
  const c1 = useChapterText(k1, book?.code ?? null, ch);
  const c2 = useChapterText(k2, book?.code ?? null, ch);
  const dark = isDark(settings.theme, typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  const ground = s ? groundOf(s, dark) : dark ? 'dark' : 'white';

  const [panel, setPanel] = useState(false);
  const [hdrHidden, setHdrHidden] = useState(false);
  const content = useRef<HTMLIonContentElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  // A-250 (5): the next chapter REPLACES this one in place - Ionic's documented `useIonRouter().push(path, 'none')` (no page animation); every
  // chapter stays a history entry (system Back / the back gesture = the previous chapter); a prefetched chapter draws in its first frame
  const router = useIonRouter();
  const go = (dir: 1 | -1) => { if (!m || !book) return; const n = neighbour(m, book, ch, dir); if (!n) return; const to = chapterPath(n.book.slug, n.ch); STEPPED.add(to); router.push(to, 'none', 'push'); };
  const swipe = useSwipe(go);

  // the place: the verse at the reading line, kept while reading (T13); the target verse (continue / a reading) scrolled to once per open
  const placeV = useRef(1);
  const qid = (loc.state as { quote?: { id?: number } } | null)?.quote?.id;
  const target = (loc.state as { quote?: { v1: number } } | null)?.quote?.v1 ?? st?.v ?? (ranges && !(s?.readingOnly) ? ranges[0][0] : null);
  const scrolledFor = useRef('');
  const [jumped, setJumped] = useState(''); // the arrival's light starts WITH the jump (mirror screens 49280404848: lit before the scroll)
  const jumpAt = useRef(0); // the app's own jump to a verse is not the reader scrolling down: the header stays
  useEffect(() => {
    if (!c1 || !book) return;
    const id = `${loc.key}|${book.code}|${ch}|${s?.readingOnly ? 1 : 0}`;
    if (scrolledFor.current === id) return;
    scrolledFor.current = id;
    placeV.current = target ?? 1;
    const el = target ? textRef.current?.querySelector<HTMLElement>(`[data-v="${target}"]`) : null;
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
  }, [c1, book, ch, loc.key, target, s?.readingOnly, qid]);
  const saveT = useRef(0);
  const write = () => { window.clearTimeout(saveT.current); saveT.current = 0; if (db && book && k1) void saveBiblePlace(db, { text: k1, code: book.code, slug: book.slug, ch, v: placeV.current }); };
  useEffect(() => { if (c1 && book) write(); /* opened = the place */ }, [c1, book?.code, ch, k1]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = () => { if (document.visibilityState === 'hidden' && saveT.current) write(); };
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  });
  const lastY = useRef(0);
  const onScroll = (y: number) => {
    const dy = y - lastY.current; lastY.current = y;
    if (Date.now() - jumpAt.current < 600) return;
    if (dy > 4 && y > 56) setHdrHidden(true); else if (dy < -4 || y < 8) setHdrHidden(false);
    const box = textRef.current; if (!box) return;
    const top = (content.current?.getBoundingClientRect().top ?? 0) + 72;
    const vs = box.querySelectorAll<HTMLElement>('[data-v]');
    for (const el of Array.from(vs)) { if (el.getBoundingClientRect().bottom > top) { placeV.current = Number(el.dataset.v); break; } }
    if (!saveT.current) saveT.current = window.setTimeout(write, SAVE_MS);
  };

  const [pickS, setPickS] = useState<{ key: string; v: Set<number> }>({ key: '', v: new Set() }); // T19 (the picked verses, below)
  // «Екран не гасне»: the native keep-awake while THIS chapter is in front (never the Wake Lock API - A-47's floor)
  const [front, setFront] = useState(true);
  // A-250 (5): Back from a chapter reached by a step = the previous chapter IN PLACE too (Ionic animates every back, so the outlet's
  // animation is off while such a chapter is shown; the outlet reads it when a transition starts, before the pages' lifecycle events)
  const outlet = () => content.current?.closest('ion-router-outlet') ?? null;
  useIonViewDidEnter(() => { setFront(true); const o = outlet(); if (o) o.animated = !STEPPED.has(loc.pathname); });
  useIonViewWillLeave(() => { const o = outlet(); if (o) o.animated = true; setFront(false); setPanel(false); setPickS({ key: '', v: new Set() }); });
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
    ? { key: `bible:${book.code}:${ch}:${speechLang}:${s.readingOnly && ranges ? 'r' : 'w'}`, title: label, lang: speechLang, unit: 'verse',
        paras: verses.map((v) => v.parts.map((p) => partText(p, speechLang, s.stress)).join(' ')), labels: verses.map((v) => v.v) }
    : null), [speechLang, book, verses, ch, label, s?.stress, s?.readingOnly, ranges]); // eslint-disable-line react-hooks/exhaustive-deps
  useReadable(doc, textRef);
  const prev = m && book ? neighbour(m, book, ch, -1) : null;
  const next = m && book ? neighbour(m, book, ch, 1) : null;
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
  const picked = pickS.key === pickKey ? pickS.v : new Set<number>();
  const saved = useMemo(() => (book && k1 && c1 ? savedMarks(quotes, book.code, ch, k1, c1.verses, (v) => v.parts.map((x) => partText(x, k1, !!s?.stress)).join(' '))
    : new Map<number, QMark[]>()), [quotes, book, ch, k1, c1, s?.stress]);
  // A-248 (4): the arrival lights exactly the quote's words LIGHT_MS (3 s), then the CSS fade (1 s); a tap ends it at once
  const qst = (loc.state as { quote?: { id?: number; v1: number; v2: number; place: string } } | null)?.quote ?? null;
  const foundV = (loc.state as { found?: boolean } | null)?.found && st?.v ? st.v : null;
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
  const pick: Pick = {
    picked, saved, lit: lighting ? qst?.id ?? null : null, found: foundV ? { v: foundV, lit: lighting } : null,
    toggle: (v) => setPickS((cur) => { const n = new Set(cur.key === pickKey ? cur.v : []); if (n.has(v)) n.delete(v); else n.add(v); return { key: pickKey, v: n }; }),
    open: (id) => navigate(quotePath(id)),
  };
  const range = pickedRange([...picked]);
  const clearPick = () => setPickS({ key: '', v: new Set() });
  const pickQuote = (comment: boolean) => {
    if (!range || !m || !book || !k1 || !c1) return;
    const q = chapterQuote(m, book, k1, ch, c1.verses, range[0], range[1], lang);
    clearPick();
    if (q) void addQuote(q, comment);
  };
  const pickWords = () => (range && c1 ? c1.verses.filter((v) => v.v >= range[0] && v.v <= range[1]).map(verseWords).join(' ') : '');
  const pickShare = () => {
    if (!range || !m || !book || !k1 || !c1) return;
    const q = chapterQuote(m, book, k1, ch, c1.verses, range[0], range[1], lang);
    clearPick();
    if (q) void shareNew(q, t);
  };
  const pickCopy = async () => {
    if (!range || !book || !c1) return;
    const words = c1.verses.filter((v) => v.v >= range[0] && v.v <= range[1]).map(verseWords).join(' ');
    clearPick();
    if (await copyText(`${words}\n— ${refLabel(book, lang, ch, [range])}`)) toast(t('card.copied'), { duration: 1500 });
  };
  useQuotable(textRef, (sel) => {
    if (!m || !book || !k1 || !c1) return null;
    const at = (n: Node) => (n.nodeType === 1 ? (n as Element) : n.parentElement)?.closest<HTMLElement>('[data-v]') ?? null;
    const r = sel.getRangeAt(0);
    const a = at(r.startContainer), b = at(r.endContainer);
    if (!a || !b || (r.startContainer.parentElement?.closest('.rv__b'))) return null;
    const v1 = Number(a.dataset.v), v2 = Number(b.dataset.v);
    const words = selectedText(sel);
    if (!words) return null;
    const one = c1.verses.find((v) => v.v === v1);
    const whole = one ? verseWords(one) : '';
    const at0 = whole.indexOf(words);
    const frag = v1 === v2 && words !== whole ? { text: words, from: Math.max(0, at0), to: Math.max(0, at0) + words.length } : undefined;
    return chapterQuote(m, book, k1, ch, c1.verses, Math.min(v1, v2), Math.max(v1, v2), lang, frag);
  }, 'scripture');

  return (
    <IonPage>
      <PageHeader title={book ? bookLabel(book, lang) : t('scripture.title')} name={book ? bookLong(book, lang) : undefined} hidden={hdrHidden} end={doc ? <SpeakerButton docKey={doc.key} /> : undefined} />
      <IonContent ref={content} scrollEvents onIonScroll={(e) => onScroll(e.detail.scrollTop)} className={`rd-page rd--${ground}${hdrHidden ? ' rd--bare' : ''}`} data-testid="bible-chapter"
        data-book={book?.code} data-ch={ch} data-text={k1 ?? ''} data-second={k2 ?? ''} data-ground={ground}>
        <div className="rd-line" slot="fixed" data-testid="rd-line">
          <button type="button" className="rd-round" disabled={!prev} onClick={() => go(-1)} aria-label={t('scripture.prev')} data-testid="rd-prev"><IonIcon icon={chevronBack} aria-hidden="true" /></button>
          <button type="button" className="rd-label" onClick={() => book && navigate(`/bible/${book.slug}`)} data-testid="rd-label"
            aria-label={book ? `${label} — ${bookLong(book, lang)} ${ch}. ${t('scripture.chapters')}` : undefined} title={book ? `${bookLong(book, lang)} ${ch}` : undefined}>
            {label} <IonIcon icon={caretDown} aria-hidden="true" />
          </button>
          <button type="button" className="rd-round" disabled={!next} onClick={() => go(1)} aria-label={t('scripture.next')} data-testid="rd-next"><IonIcon icon={chevronForward} aria-hidden="true" /></button>
          <button type="button" className="rd-set" onClick={() => setPanel(true)} aria-label={t('scripture.settings')} data-testid="rd-settings">
            <IonIcon icon={settingsOutline} aria-hidden="true" /><span aria-hidden="true">Aa</span>
          </button>
        </div>
        <div className="rd" {...swipe} style={s ? { fontSize: `${READER_SIZES[s.size] / 16}rem` } : undefined}>
          <div className={`rd__in${s?.spacing === 'more' ? ' rd--loose' : ''}${twoCols ? ' rd--cols' : ''}`} ref={textRef}>
            {book && <div className="rd-meta"><ChapterEye code={book.code} ch={ch} shown={textRef} /></div>}
            {ranges && book && (
              <div className="rd-reading" data-testid="rd-reading">
                <p className="rd-reading__h" title={bookLong(book, lang)}>{t('scripture.reading', { ref: refLabel(book, lang, ch, ranges) })}</p>
                <div className="rd-reading__sw" role="radiogroup" aria-label={t('scripture.reading', { ref: refLabel(book, lang, ch, ranges) })}>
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
                <ChapterText c1={c1} c2={k2 ? c2 ?? null : null} k1={k1!} k2={k2} verses={verses} s={s} ranges={ranges} twoCols={twoCols} />
              </PickCtx.Provider>
            )}
            {c1 && m && k1 && (
              <div className={twoCols ? 'rd-row' : undefined}>
                <div><SourceLine m={m} k={k1} /></div>
                {k2 && <div><SourceLine m={m} k={k2} /></div>}
              </div>
            )}
          </div>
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
        {foundV && !qst && lighting && book && <div className="resume-pill q-pill" role="status" data-testid="bs-pill">{refLabel(book, lang, ch, [[foundV, foundV]])}</div>}
        {range && book && (
          <QuotePickBar head={`${refLabel(book, lang, ch, [range])} · ${tCount(t, lang, 'quotes.verse', range[1] - range[0] + 1)}`}
            acts={{ kind: 'scripture', copy: () => void pickCopy(), add: () => pickQuote(false), comment: () => pickQuote(true), share: pickShare, words: pickWords }} onClose={clearPick} />
        )}
        {s && <ReaderPanel open={panel} onClose={() => setPanel(false)} s={s} set={change} sample={c1?.verses[0] ?? null} hasReading={!!ranges} groundShown={ground} />}
      </IonContent>
    </IonPage>
  );
}

/** the verses: by verse (each its own line) or run on (paragraphs break at a heading, a pilcrow at the verse's start, a zachalo); a second
 *  text = each verse with the same verse of the second text under it (< 600 px) or beside it (>= 600 px, two columns) */
function ChapterText({ c1, c2, k1, k2, verses, s, ranges, twoCols }: { c1: Chapter; c2: Chapter | null; k1: TextKey; k2: TextKey | null; verses: Verse[];
  s: ReaderSettings; ranges: [number, number][] | null; twoCols: boolean }) {
  const { t } = useApp();
  const by2 = useMemo(() => new Map((c2?.verses ?? []).map((v) => [v.v, v])), [c2]);
  const zach = (v: number) => c1.zachala[String(v)];
  const own = useVerseClass();
  const hl = (v: number) => (ranges && inRanges(v, ranges) && !s.readingOnly ? ' rv--hl' : '') + own(v);
  const Zach = ({ v }: { v: number }) => (zach(v) ? <span className="rd-zach" data-testid={`rd-zach-${v}`}>{t('scripture.zachalo', { n: zach(v) })}</span> : null);
  if (k2) {
    return (
      <div className="rd-text selectable" data-testid="rd-text">
        {verses.map((v, i) => (
          <Fragment key={v.v}>
            <Zach v={v.v} />
            <div className={`rv rd-row${hl(v.v)}`} data-v={v.v} data-ra={i} data-testid={`rv-${v.v}`}>
              <p className="rv__a" lang={LANG_ATTR[k1]}><VerseBody verse={v} k={k1} s={s} num /></p>
              <p className="rv__b" lang={LANG_ATTR[k2]} data-testid={`rv2-${v.v}`}>{c2 ? <VerseBody verse={by2.get(v.v)} k={k2} s={s} num={twoCols} /> : null}</p>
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
          <Fragment key={v.v}><Zach v={v.v} /><p className={`rv${hl(v.v)}`} data-v={v.v} data-ra={i} data-testid={`rv-${v.v}`}><VerseBody verse={v} k={k1} s={s} num /></p></Fragment>
        ))}
      </div>
    );
  }
  const paras: Verse[][] = [];
  verses.forEach((v, i) => {
    const breaks = i === 0 || !!zach(v.v) || v.parts.some((p) => p.headings.length || p.pilcrows.includes(0));
    if (breaks) paras.push([v]); else paras[paras.length - 1].push(v);
  });
  return (
    <div className="rd-text rd-text--run selectable" lang={LANG_ATTR[k1]} data-testid="rd-text">
      {paras.map((p) => (
        <Fragment key={p[0].v}>
          <Zach v={p[0].v} />
          <p className="rd-para">{p.map((v) => <span key={v.v} className={`rv${hl(v.v)}`} data-v={v.v} data-ra={verses.indexOf(v)} data-testid={`rv-${v.v}`}><VerseBody verse={v} k={k1} s={s} num /> </span>)}</p>
        </Fragment>
      ))}
    </div>
  );
}
