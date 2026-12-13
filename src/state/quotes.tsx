import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useNavigate } from 'react-router-dom';
import { addQuote, listQuotes, type NewQuote, type Quote } from '@/data/repo/quotes';
import { useToast } from '@/components/toast';
import { allowQuote, QUOTE_EVENT } from '@/native/quoteMenu';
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

// ---- the system selection menu: the texts that can be quoted register here; the host tells the native menu and handles its tap
type Resolve = (sel: Selection) => NewQuote | null;
const roots = new Map<number, { el: () => HTMLElement | null; resolve: Resolve }>();
let seq = 0;
/** a reading text (a chapter, a publication) whose selection «В цитати» can take */
export function useQuotable(ref: RefObject<HTMLElement | null>, resolve: Resolve): void {
  const fn = useRef(resolve);
  useEffect(() => { fn.current = resolve; });
  useEffect(() => {
    const id = ++seq;
    roots.set(id, { el: () => ref.current, resolve: (s) => fn.current(s) });
    return () => { roots.delete(id); };
  }, [ref]);
}
function owner(sel: Selection | null): { resolve: Resolve } | null {
  if (!sel || sel.isCollapsed || !sel.rangeCount || !sel.toString().trim()) return null;
  const n = sel.getRangeAt(0).commonAncestorContainer;
  for (const r of roots.values()) { const el = r.el(); if (el && el.contains(n) && !el.closest('.ion-page-hidden')) return r; }
  return null;
}
/** the selection -> its quote (the window event of the native item; the test seam of the browser screens) */
export function QuoteHost() {
  const { t } = useApp();
  const add = useAddQuote();
  useEffect(() => {
    const onSel = () => allowQuote(!!owner(document.getSelection()), t('quotes.menu_item'));
    const onTap = () => {
      const sel = document.getSelection(); const o = owner(sel);
      const q = o && sel ? o.resolve(sel) : null;
      if (q) { void add(q); sel?.removeAllRanges(); }
    };
    document.addEventListener('selectionchange', onSel);
    window.addEventListener(QUOTE_EVENT, onTap);
    return () => { document.removeEventListener('selectionchange', onSel); window.removeEventListener(QUOTE_EVENT, onTap); };
  }, [t, add]);
  return null;
}

/** the selected words without what is not the text (verse numbers, zachalo labels, headings, the second text, our own buttons) */
export function selectedText(sel: Selection, skip = '.rd-n, .rd-zach, .rd-head, .rv__b, .q-mark, .q-para, sup, figure, figcaption, button'): string {
  const frag = sel.getRangeAt(0).cloneContents();
  frag.querySelectorAll(skip).forEach((e) => e.remove());
  return (frag.textContent ?? '').replace(/\s+/g, ' ').trim();
}
