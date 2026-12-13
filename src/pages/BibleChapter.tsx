import { awakeIdle } from '@/state/awakeIdle';
import { IonButton, IonContent, IonIcon, IonPage, useIonViewDidEnter, useIonViewWillLeave } from '@ionic/react';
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
import { useChapterText, useManifest } from '@/components/bible/useBible';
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
import { chapterQuote, pickedRange, savedVerses, verseWords } from '@/components/bible/chapterQuote';
import { quotePath, selectedText, useAddQuote, useQuotable, useQuotes } from '@/state/quotes';
import { copyText } from '@/native/intents';
import { tCount } from '@/i18n';
import { useToast } from '@/components/toast';

const SAVE_MS = 700;
/** the span kinds of a pack (en: KJV's supplied words `add`, the words of Christ `wj`, the divine name `nd`) -> the reader's look */
const SPAN_CLASS: Record<string, string> = { add: 'rd-add', wj: 'rd-wj', nd: 'rd-nd' };

/** a part's words with its spans (only where the printed string is `text` - the spans count in it) */
function Words({ p, k, stress }: { p: Part; k: TextKey; stress: boolean }) {
  const s = partText(p, k, stress);
  if (s !== p.text || !p.spans.length) return <>{s}</>;
  const out: ReactNode[] = [];
  let at = 0;
  [...p.spans].sort((a: Span, b: Span) => a[1] - b[1]).forEach(([kind, from, to], i) => {
    if (from < at || to > s.length) return; // an overlapping / broken span: the words stay plain
    if (from > at) out.push(s.slice(at, from));
    out.push(<span key={i} className={SPAN_CLASS[kind] ?? undefined}>{s.slice(from, to)}</span>);
    at = to;
  });
  out.push(s.slice(at));
  return <>{out}</>;
}

/** cloud_49 T19: the picked verses (a tap on a number; more numbers add verses) and this chapter's saved quotes (❝) */
interface Pick { picked: Set<number>; toggle(v: number): void; saved: Map<number, { id: number; first: boolean }>; open(id: number): void; flash: [number, number] | null }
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
/** ❝ on the first verse of a saved quote - «Ваша цитата — відкрити» */
function QuoteMark({ v }: { v: number }) {
  const { t } = useApp();
  const p = useContext(PickCtx);
  const q = p?.saved.get(v);
  if (!p || !q?.first) return null;
  return <button type="button" className="q-mark" aria-label={t('quotes.mark_a11y')} onClick={() => p.open(q.id)} data-testid={`q-mark-${v}`}>❝</button>;
}
/** the verse's own classes: a reading (`?r=`), a saved quote's soft ground, a picked verse, the 2 s flash of «Перейти до місця» */
function useVerseClass(): (v: number) => string {
  const p = useContext(PickCtx);
  return (v: number) => (p?.saved.has(v) ? ' rv--q' : '') + (p?.picked.has(v) ? ' rv--pick' : '') + (p?.flash && v >= p.flash[0] && v <= p.flash[1] ? ' rv--flash' : '');
}

/** one verse of one text: its headings (en), the number (canonical `v`, the reader's numbering), the words */
function VerseBody({ verse, k, s, num }: { verse: Verse | undefined; k: TextKey; s: ReaderSettings; num: boolean }) {
  const { t } = useApp();
  if (!verse || !verse.parts.length) return <span className="rd-supplied">{t('scripture.supplied')}</span>;
  return (
    <>
      {verse.parts.map((p, i) => (
        <Fragment key={i}>
          {p.headings.map((h, j) => <span key={j} className="rd-head" role="heading" aria-level={3}>{h.text}</span>)}
          {num && s.numbers && i === 0 && <VerseNo v={verse.v} />}{num && i === 0 && <QuoteMark v={verse.v} />}
          <Words p={p} k={k} stress={s.stress} />{i < verse.parts.length - 1 ? ' ' : ''}
        </Fragment>
      ))}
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
  const go = (dir: 1 | -1) => { if (!m || !book) return; const n = neighbour(m, book, ch, dir); if (n) navigate(chapterPath(n.book.slug, n.ch), { replace: true }); };
  const swipe = useSwipe(go);

  // the place: the verse at the reading line, kept while reading (T13); the target verse (continue / a reading) scrolled to once per open
  const placeV = useRef(1);
  const target = (loc.state as { quote?: { v1: number } } | null)?.quote?.v1 ?? st?.v ?? (ranges && !(s?.readingOnly) ? ranges[0][0] : null);
  const scrolledFor = useRef('');
  const jumpAt = useRef(0); // the app's own jump to a verse is not the reader scrolling down: the header stays
  useEffect(() => {
    if (!c1 || !book) return;
    const id = `${loc.key}|${book.code}|${ch}|${s?.readingOnly ? 1 : 0}`;
    if (scrolledFor.current === id) return;
    scrolledFor.current = id;
    placeV.current = target ?? 1;
    const el = target ? textRef.current?.querySelector<HTMLElement>(`[data-v="${target}"]`) : null;
    // a page brought back from the stack («Перейти до місця» to a chapter already open) is still hidden while Ionic shows it: wait for its box
    const to = (n: number) => { if (el && !el.offsetParent && n < 40) window.setTimeout(() => to(n + 1), 50); else { jumpAt.current = Date.now(); el?.scrollIntoView({ block: 'start' }); } };
    if (el) requestAnimationFrame(() => to(0));
    else void content.current?.scrollToTop(0);
  }, [c1, book, ch, loc.key, target, s?.readingOnly]);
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
  useIonViewDidEnter(() => setFront(true));
  useIonViewWillLeave(() => { setFront(false); setPanel(false); setPickS({ key: '', v: new Set() }); });
  useEffect(() => {
    if (!isNative() || !s?.awake || !front) return;
    const ka = () => import('@capacitor-community/keep-awake').then(({ KeepAwake }) => KeepAwake);
    // A-242: held while used, let go after 20 min with no scroll / swipe / tap / key, taken again by the next act
    const idle = awakeIdle(() => { void ka().then((k) => k.keepAwake()).catch(() => undefined); }, () => { void ka().then((k) => k.allowSleep()).catch(() => undefined); });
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
  const twoCols = !!k2 && wide;

  // cloud_49 T19-T21 (A-232 (2)(4), A-233 (6)): verses picked by their numbers, the saved quotes' ❝ / ground, the system selection's
  // «В цитати», «Перейти до місця» (state {v, quote}) = the verses flashed for 2 s + «Ваша цитата · Мф. 5:3»
  const { quotes } = useQuotes();
  const addQuote = useAddQuote();
  const toast = useToast();
  const pickKey = `${book?.code}|${ch}|${k1}`;
  const picked = pickS.key === pickKey ? pickS.v : new Set<number>();
  const saved = useMemo(() => (book && k1 ? savedVerses(quotes, book.code, ch, k1) : new Map<number, { id: number; first: boolean }>()), [quotes, book, ch, k1]);
  const qst = (loc.state as { quote?: { v1: number; v2: number; place: string } } | null)?.quote ?? null;
  const [flashDone, setFlashDone] = useState('');
  useEffect(() => { if (!qst) return; const h = window.setTimeout(() => setFlashDone(loc.key), 2000); return () => window.clearTimeout(h); }, [qst, loc.key]);
  const flash: [number, number] | null = qst && flashDone !== loc.key ? [qst.v1, qst.v2] : null;
  const pick: Pick = {
    picked, saved, flash,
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
  });

  return (
    <IonPage>
      <PageHeader title={book ? bookLabel(book, lang) : t('scripture.title')} name={book ? bookLong(book, lang) : undefined} hidden={hdrHidden} end={doc ? <SpeakerButton docKey={doc.key} /> : undefined} />
      <IonContent ref={content} scrollEvents onIonScroll={(e) => onScroll(e.detail.scrollTop)} className={`rd-page rd--${ground}`} data-testid="bible-chapter"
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
        {qst && flash && <div className="resume-pill q-pill" role="status" data-testid="q-pill">❝ {t('quotes.pill', { place: qst.place })}</div>}
        {range && book && (
          <QuotePickBar head={`${refLabel(book, lang, ch, [range])} · ${tCount(t, lang, 'quotes.verse', range[1] - range[0] + 1)}`}
            onAdd={() => pickQuote(false)} onAddComment={() => pickQuote(true)} onCopy={() => void pickCopy()} onClose={clearPick} />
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
      <div className="rd-text" data-testid="rd-text">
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
      <div className="rd-text" lang={LANG_ATTR[k1]} data-testid="rd-text">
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
    <div className="rd-text rd-text--run" lang={LANG_ATTR[k1]} data-testid="rd-text">
      {paras.map((p) => (
        <Fragment key={p[0].v}>
          <Zach v={p[0].v} />
          <p className="rd-para">{p.map((v) => <span key={v.v} className={`rv${hl(v.v)}`} data-v={v.v} data-ra={verses.indexOf(v)} data-testid={`rv-${v.v}`}><VerseBody verse={v} k={k1} s={s} num /> </span>)}</p>
        </Fragment>
      ))}
    </div>
  );
}
