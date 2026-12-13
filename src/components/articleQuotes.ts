import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Article } from '@/data/api/types';
import { findQuote, textQuote, type NewQuote, type PublicationAnchor, type Quote } from '@/data/repo/quotes';
import { siteUrl } from '@/native/intents';
import { quotePath, selectedText, useAddQuote, useQuotable, useQuotes } from '@/state/quotes';
import { useToast } from '@/components/toast';
import { useApp } from '@/state/AppContext';
import type { Lang } from '@/i18n';

/**
 * cloud_49 T19 / T21 on a publication (A-232 (2)(4), A-233 (6)): the reading text's blocks (the lead and the body, as «Слухати» reads them);
 * the system selection -> a quote with its TextQuoteSelector; each block ends with «В цитати — цей абзац» for TalkBack / VoiceOver (visible
 * on keyboard focus); a block holding a saved quote gets ❝ (tap = its card) and a soft ground; «Перейти до місця» (state {quote}) = the block
 * found by the selector (or the nearest place + «Текст публікації змінився…»), scrolled to and flashed for 2 s.
 */
export const BLOCKS = '.aview__lead > *, .aview__body > *';
export const blockText = (el: Element): string => {
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll('.q-mark, .q-para').forEach((x) => x.remove());
  return (c.textContent ?? '').replace(/\s+/g, ' ').trim();
};
export interface QuoteNav { id: number; anchor: PublicationAnchor; place: string; text: string }
export const quoteNavOf = (state: unknown): QuoteNav | null => (state as { quote?: QuoteNav } | null)?.quote ?? null;

export function pubQuote(a: Article, lang: Lang, blocks: Element[], para: number, exact: string): NewQuote {
  const pt = blockText(blocks[para]);
  const at = Math.max(0, pt.indexOf(exact));
  const sel = textQuote(pt, at, at + exact.length);
  return { anchor: { kind: 'publication', id: a.id, lang, para, ...sel, exact }, text: exact, title: a.title, lang, place: a.title, url: siteUrl(a.site_url, lang), sort: '' };
}

export function useArticleQuotes(a: Article | null | undefined, root: React.RefObject<HTMLElement | null>): void {
  const { t, lang } = useApp();
  const { quotes } = useQuotes();
  const add = useAddQuote();
  const navigate = useNavigate();
  const loc = useLocation();
  const toast = useToast();
  const blocks = (): Element[] => (root.current ? Array.from(root.current.querySelectorAll(BLOCKS)) : []);
  useQuotable(root, (sel) => {
    if (!a) return null;
    const bs = blocks();
    const n = sel.getRangeAt(0).startContainer;
    const i = bs.findIndex((b) => b.contains(n));
    const exact = selectedText(sel);
    return i < 0 || !exact ? null : pubQuote(a, lang, bs, i, exact);
  });
  // the paragraph action + the saved marks (DOM beside the text the sanitizer rendered; removed on change)
  useEffect(() => {
    const el = root.current;
    if (!a || !el) return;
    const bs = Array.from(el.querySelectorAll(BLOCKS)).filter((b) => blockText(b).length > 0);
    const all = Array.from(el.querySelectorAll(BLOCKS));
    const texts = all.map(blockText);
    const mine: Quote[] = quotes.filter((q) => q.anchor.kind === 'publication' && q.anchor.id === a.id && q.anchor.lang === lang);
    const added: Element[] = [];
    for (const b of bs) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'q-para'; btn.textContent = t('quotes.add_para');
      btn.addEventListener('click', () => { const i = all.indexOf(b); void add(pubQuote(a, lang, all, i, texts[i])); });
      b.appendChild(btn); b.classList.add('q-host'); added.push(btn); // the hidden button sits ON its paragraph (TalkBack focus stays there)
    }
    for (const q of mine) {
      const i = findQuote(texts, q.anchor as PublicationAnchor);
      if (i == null) continue;
      all[i].classList.add('q-saved');
      if (all[i].querySelector('.q-mark')) continue;
      const m = document.createElement('button');
      m.type = 'button'; m.className = 'q-mark'; m.textContent = '❝'; m.setAttribute('aria-label', t('quotes.mark_a11y'));
      m.dataset.testid = `q-mark-a${q.id}`;
      m.addEventListener('click', () => navigate(quotePath(q.id)));
      all[i].insertBefore(m, all[i].firstChild); added.push(m);
    }
    return () => { added.forEach((x) => x.remove()); all.forEach((x) => x.classList.remove('q-saved', 'q-host')); };
  }, [a, lang, quotes, t]); // eslint-disable-line react-hooks/exhaustive-deps
  // «Перейти до місця»
  const nav = quoteNavOf(loc.state);
  useEffect(() => {
    const el = root.current;
    if (!a || !el || !nav || nav.anchor.id !== a.id) return;
    const all = Array.from(el.querySelectorAll(BLOCKS));
    if (!all.length) return;
    const found = findQuote(all.map(blockText), nav.anchor);
    const i = found ?? Math.min(nav.anchor.para, all.length - 1);
    const h = window.setTimeout(() => {
      all[i].scrollIntoView({ block: 'center' });
      all[i].classList.add('q-flash');
      if (found == null) toast(t('quotes.changed'), { testId: 'quote-changed', duration: 6000 });
    }, 350);
    const off = window.setTimeout(() => all[i].classList.remove('q-flash'), 2350);
    return () => { window.clearTimeout(h); window.clearTimeout(off); all[i].classList.remove('q-flash'); };
  }, [a?.id, loc.key]); // eslint-disable-line react-hooks/exhaustive-deps
}
