import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Article } from '@/data/api/types';
import { findQuote, locateQuote, textQuote, type NewQuote, type PublicationAnchor, type Quote } from '@/data/repo/quotes';
import { siteUrl } from '@/native/intents';
import { quotePath, selectedText, useAddQuote, useQuotable, useQuotes } from '@/state/quotes';
import { useToast } from '@/components/toast';
import { LIGHT_MS, holdPlace, scrollToThird, unwrapQuotes, wrapQuote } from '@/components/quoteRange';
import { useApp } from '@/state/AppContext';
import { APP_OWN } from '@/state/readAloudText';
import type { Lang } from '@/i18n';

/**
 * cloud_49 T19 / T21 on a publication (A-232 (2)(4), A-233 (6)): the reading text's blocks (the lead and the body, as «Слухати» reads them);
 * the system selection -> a quote with its TextQuoteSelector; each block ends with «В цитати — цей абзац» for TalkBack / VoiceOver (visible
 * on keyboard focus); A-248 (cloud_50): a saved quote = ❝ before its FIRST word (tap = its card) + a bold underline of exactly its words
 * (`wrapQuote`, the ONE resolver); «Перейти до місця» (state {quote}) = the first word at ~1/3 of the screen, exactly the words lit 3 s then a
 * 1 s fade (or, when the words are gone, the nearest block + «Текст публікації змінився…»).
 */
export const BLOCKS = '.aview__lead > *, .aview__body > *';
export const blockText = (el: Element): string => {
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll(`.q-mark, .q-para, ${APP_OWN}`).forEach((x) => x.remove()); // A-265: the app's own words are never a quote's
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
  const lit = useRef<number | null>(null); // the quote lit by an arrival (a redraw of the marks keeps its light)
  const blocks = (): Element[] => (root.current ? Array.from(root.current.querySelectorAll(BLOCKS)) : []);
  useQuotable(root, (sel) => {
    if (!a) return null;
    const bs = blocks();
    const n = sel.getRangeAt(0).startContainer;
    const i = bs.findIndex((b) => b.contains(n));
    const exact = selectedText(sel);
    return i < 0 || !exact ? null : pubQuote(a, lang, bs, i, exact);
  }, 'publication');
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
      const hit = locateQuote(texts, q.anchor as PublicationAnchor);
      if (!hit) continue;
      const pieces = wrapQuote(all[hit.i], { ...(q.anchor as PublicationAnchor), para: 0 }, q.id);
      if (!pieces.length) continue;
      if (lit.current === q.id) pieces.forEach((x) => x.classList.add('q-u--lit'));
      const m = document.createElement('button');
      m.type = 'button'; m.className = 'q-mark'; m.textContent = '❝'; m.setAttribute('aria-label', t('quotes.mark_a11y'));
      m.dataset.testid = `q-mark-a${q.id}`; m.dataset.q = String(q.id);
      m.addEventListener('click', () => navigate(quotePath(q.id)));
      pieces[0].parentNode?.insertBefore(m, pieces[0]); added.push(m);
    }
    return () => { added.forEach((x) => x.remove()); unwrapQuotes(el); all.forEach((x) => x.classList.remove('q-host')); };
  }, [a, lang, quotes, t]); // eslint-disable-line react-hooks/exhaustive-deps
  // «Перейти до місця»: the first word at ~1/3, exactly the words lit LIGHT_MS then the CSS fade; a tap or a new navigation ends it at once
  const nav = quoteNavOf(loc.state);
  useEffect(() => {
    const el = root.current;
    if (!a || !el || !nav || nav.anchor.id !== a.id) return;
    const all = Array.from(el.querySelectorAll(BLOCKS));
    if (!all.length) return;
    const pieces = () => Array.from(el.querySelectorAll<HTMLElement>(`.q-u[data-q="${nav.id}"]`));
    const end = () => { lit.current = null; pieces().forEach((x) => x.classList.remove('q-u--lit')); };
    let n = 0; let h = 0; let off = 0;
    const arrive = () => {
      const mark = el.querySelector(`.q-mark[data-q="${nav.id}"]`);
      if (!mark && n++ < 20) { h = window.setTimeout(arrive, 100); return; } // the marks are drawn once the saved quotes are read
      if (mark) {
        scrollToThird(mark); holdPlace(el, () => scrollToThird(mark));
        lit.current = nav.id; pieces().forEach((x) => x.classList.add('q-u--lit'));
        off = window.setTimeout(end, LIGHT_MS);
        document.addEventListener('pointerdown', end, { capture: true, once: true });
      } else {
        const found = findQuote(all.map(blockText), nav.anchor);
        all[found ?? Math.min(nav.anchor.para, all.length - 1)].scrollIntoView({ block: 'center' });
        toast(t('quotes.changed'), { testId: 'quote-changed', duration: 6000 });
      }
    };
    h = window.setTimeout(arrive, 350);
    return () => { window.clearTimeout(h); window.clearTimeout(off); document.removeEventListener('pointerdown', end, { capture: true }); end(); };
  }, [a?.id, loc.key]); // eslint-disable-line react-hooks/exhaustive-deps
}
