import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useManifestQuiet } from '@/components/bible/useBible';
import { useNavigate } from 'react-router-dom';
import { addQuote, applyMerge, listQuotes, parseCopyFile, planMerge, type NewQuote, type Quote } from '@/data/repo/quotes';
import { useToast } from '@/components/toast';
import { ownSelection, QUOTE_EVENT } from '@/native/quoteMenu';
import { copyWords, SelectionBar, shareNew, type Acts, type TextKind } from '@/components/SelectionBar';
import { useApp } from './AppContext';

/** cloud_49 T18-T20: THE quotes of the person (one read of «inok_user» for the «Ще» count, the list, the ❝ marks in the texts) */
interface QuotesCtx { quotes: Quote[]; reload(): void }
const Ctx = createContext<QuotesCtx>({ quotes: [], reload: () => undefined });
export const QUOTES_PATH = '/more/quotes';
export const quotePath = (id: number): string => `${QUOTES_PATH}/${id}`;

export function QuotesProvider({ children }: { children: ReactNode }) {
  const { db } = useApp();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  useEffect(() => {
    if (!db) return;
    let on = true;
    void listQuotes(db).then((q) => { if (on) setQuotes(q); }).catch(() => undefined);
    return () => { on = false; };
  }, [db, tick]);
  // cloud_50 T9 (A-251): the frames' quotes (screens/fixtures/quotes_1024.json, scripts/store_checks.mjs `seedQuotes`) - the app's own copy-file
  // import (parse + merge, as «Відновити з файла»); `clear` first empties the list (a test device's run: one language's set at a time).
  // A test seam as `inok.plant` (cloud_50 T1): only the app's own page can raise it; the answer `__inokQuotesSeeded` = the count shown
  useEffect(() => {
    if (!db) return;
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ file: unknown; clear?: boolean }>).detail;
      const f = parseCopyFile(JSON.stringify(d?.file ?? null));
      if (!f.ok) { (window as unknown as { __inokQuotesSeeded?: string }).__inokQuotesSeeded = `error ${f.why}`; return; }
      void (async () => {
        if (d.clear) await db.transaction(async () => { await db.run('DELETE FROM quote_comment'); await db.run('DELETE FROM quote'); });
        await applyMerge(db, await planMerge(db, f.file));
        (window as unknown as { __inokQuotesSeeded?: string }).__inokQuotesSeeded = String((await listQuotes(db)).length);
        reload();
      })().catch((x: unknown) => { (window as unknown as { __inokQuotesSeeded?: string }).__inokQuotesSeeded = `error ${String(x)}`; });
    };
    window.addEventListener('inok-quotes-import', on);
    return () => window.removeEventListener('inok-quotes-import', on);
  }, [db, reload]);
  const v = useMemo(() => ({ quotes, reload }), [quotes, reload]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
export const useQuotes = (): QuotesCtx => useContext(Ctx);

/** «Додати в цитати» from any text: the toast «Додано в мої цитати · Коментар» / «Цей уривок уже є… · Відкрити»; «з коментарем» = the card
 *  with the comment field open */
export function useAddQuote(): (q: NewQuote, withComment?: boolean) => Promise<void> {
  const { db, t } = useApp();
  const { reload } = useQuotes();
  const toast = useToast();
  const navigate = useNavigate();
  return useCallback(async (q, withComment) => {
    const r = await addQuote(db, q);
    reload();
    if (withComment && !r.existed) { navigate(quotePath(r.id), { state: { comment: true } }); return; }
    toast(t(r.existed ? 'quotes.exists' : 'quotes.added'), { testId: 'quote-toast',
      action: { text: t(r.existed ? 'quotes.open' : 'quotes.comment'), handler: () => navigate(quotePath(r.id), { state: { comment: !r.existed } }) } });
  }, [db, t, reload, toast, navigate]);
}

// ---- A-246: the reading texts register here; a selection inside one gets OUR bar (SelectionBar) and the system menu is suppressed there
type Resolve = (sel: Selection) => NewQuote | null;
/** our selection bar and its «Ще» sheet (src/components/SelectionBar.tsx: `className="selbar"`, `cssClass: 'selbar-more'`) */
const OUR_BAR = '.selbar, .selbar-more';
const roots = new Map<number, { el: () => HTMLElement | null; resolve: Resolve; kind: TextKind }>();
let seq = 0;
/** a reading text (a chapter, a publication) whose selection the bar acts on */
export function useQuotable(ref: RefObject<HTMLElement | null>, resolve: Resolve, kind: TextKind): void {
  const fn = useRef(resolve);
  useEffect(() => { fn.current = resolve; });
  useEffect(() => {
    const id = ++seq;
    roots.set(id, { el: () => ref.current, resolve: (s) => fn.current(s), kind });
    return () => { roots.delete(id); };
  }, [ref, kind]);
}
/** A-267: is this node inside a registered reading text of the shown page (the finger's `pointerdown`, before any selection exists) */
export function inReadingText(n: Node | null): boolean {
  if (!n) return false;
  for (const r of roots.values()) { const el = r.el(); if (el && el.contains(n) && !el.closest('.ion-page-hidden')) return true; }
  return false;
}
function owner(sel: Selection | null): { el: () => HTMLElement | null; resolve: Resolve; kind: TextKind } | null {
  if (!sel || sel.isCollapsed || !sel.rangeCount || !sel.toString().trim()) return null;
  const n = sel.getRangeAt(0).commonAncestorContainer;
  for (const r of roots.values()) { const el = r.el(); if (el && el.contains(n) && !el.closest('.ion-page-hidden')) return r; }
  return null;
}
/** the selection inside a reading text -> the bar (copy / quote / with a comment / share / more); outside -> nothing of ours */
export function QuoteHost() {
  const { t } = useApp();
  const add = useAddQuote();
  const toast = useToast();
  const [own, setOwn] = useState<{ kind: TextKind; el: () => HTMLElement | null } | null>(null);
  useEffect(() => {
    let raf = 0;
    const onSel = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const o = owner(document.getSelection());
        const w = window as { __inokSel?: { n: number; owner: string } }; // the device walks' selection facts (cloud_50 R1): handled changes + owner
        w.__inokSel = { n: (w.__inokSel?.n ?? 0) + 1, owner: o ? o.kind : 'none' };
        ownSelection(!!o);
        setOwn((cur) => (o ? (cur && cur.el === o.el ? cur : { kind: o.kind, el: o.el }) : null));
      });
    };
    const onTap = () => { const sel = document.getSelection(); const o = owner(sel); const q = o && sel ? o.resolve(sel) : null; if (q) { void add(q); sel?.removeAllRanges(); } };
    // A-267: the phone is told BEFORE the long press selects (~0.4 s): a finger down on a reading text -> our menu only; elsewhere the
    // system's. `selectionchange` above stays the second net (TalkBack, a keyboard selection) and empties a menu already shown.
    // CD S406 (1): a finger on OUR bar / its «Ще» sheet acts on the live selection - not «elsewhere»; the phone's word stays as it was
    const onDown = (e: PointerEvent) => { const n = e.target as Node; if (n instanceof Element && n.closest(OUR_BAR)) return; ownSelection(inReadingText(n)); };
    document.addEventListener('selectionchange', onSel);
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener(QUOTE_EVENT, onTap);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('selectionchange', onSel); document.removeEventListener('pointerdown', onDown, true); window.removeEventListener(QUOTE_EVENT, onTap); };
  }, [add]);
  const range = useCallback(() => { const s = document.getSelection(); return s && s.rangeCount && !s.isCollapsed ? s.getRangeAt(0) : null; }, []);
  const close = useCallback(() => { document.getSelection()?.removeAllRanges(); setOwn(null); }, []);
  const man = useManifestQuiet(); // Q18: the shared text names the text's source
  if (!own) return null;
  const quote = (): NewQuote | null => { const sel = document.getSelection(); const o = owner(sel); return o && sel ? o.resolve(sel) : null; };
  const words = () => { const sel = document.getSelection(); return sel && sel.rangeCount ? selectedText(sel) : ''; };
  const acts: Acts = {
    kind: own.kind, words,
    copy: () => { const w = words(); close(); void copyWords(w, () => toast(t('card.copied'), { duration: 1500 })); },
    add: () => { const q = quote(); close(); if (q) void add(q); },
    comment: () => { const q = quote(); close(); if (q) void add(q, true); },
    share: () => { const q = quote(); close(); if (q) void shareNew(q, t, man); },
    selectAll: () => { const el = own.el(); const sel = document.getSelection(); if (!el || !sel) return; const r = document.createRange(); r.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(r); },
  };
  return <SelectionBar range={range} acts={acts} onClose={close} />;
}

/** the selected words without what is not the text (verse numbers, zachalo labels, headings, the second text, our own buttons) */
export const SEL_SKIP = '.rd-n, .rd-zach, .rd-head, .rv__b, .q-mark, .q-para, sup, figure, figcaption, button, ion-button, [role="button"], .body-pic, .gallery, .photo-wait';
/** T9 (A-264 (2l)): the end of a verse / paragraph / line is a word break - copied across verses = one space between them (v1.0.23 glued
 *  «немощь.Двенадцати»: `textContent` of block elements has no break) */
const BREAKS = '[data-v], p, li, div, h1, h2, h3, h4, blockquote, br';
export function selectedText(sel: Selection, skip = SEL_SKIP): string {
  const frag = sel.getRangeAt(0).cloneContents();
  frag.querySelectorAll(skip).forEach((e) => e.remove());
  frag.querySelectorAll(BREAKS).forEach((e) => e.after(' '));
  return (frag.textContent ?? '').replace(/\s+/g, ' ').trim();
}
