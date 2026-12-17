import { registerPlugin } from '@capacitor/core';
import { quoteText } from '@/data/repo/quotes';
import type { BibleManifest } from '@/data/bible/types';
import { Share } from '@capacitor/share';
import gentiumUrl from '@/assets/fonts/gentium-grc.ttf?url';
import monomakhUrl from '@/assets/fonts/monomakh-cs.ttf?url';
import { pdfOrder, type Quote } from '@/data/repo/quotes';
import { LANG_ATTR } from '@/data/bible/refs';
import type { TextKey } from '@/data/bible/types';
import { longDate } from '@/i18n/date';
import { tCount, type Lang } from '@/i18n';
import { isNative } from './platform';
import { isUserCancel } from '@/app/userCancel';
import { toBase64 } from '@/data/repo/castLine';

/**
 * cloud_49 T23 (A-232 (3)): «Мої цитати» as a PDF made ON the phone by the system's web renderer, so Church Slavonic titla and Greek accents are
 * shaped by the bundled Monomakh / Gentium (T10; embedded into the page as data so the renderer needs no file of ours):
 *  - Android (android/.../PdfPlugin.java): an off-screen WebView's print adapter written to a file (no dialog), A4;
 *  - iOS (ios/App/App/InokPdfPlugin.swift): an off-screen WKWebView's print formatter -> UIPrintPageRenderer -> UIGraphicsPDFRenderer, A4, with
 *    the footer «{page} / {pages} · inok.info» drawn on every page;
 *  - the browser: the same page printed by the browser.
 * Content = all the quotes: the title line, «Святе Письмо» in book order, then «Публікації» by date, each with its place, text / source, date and
 * ALL its comments (nothing cut: blocks never split inside a comment); the file goes to the system sheet (fileShare's cache rule).
 */
type T = (k: string, p?: Record<string, string | number>) => string;
interface PdfPlugin { make(o: { html: string; name: string; footer: string }): Promise<{ uri: string }> }
const native = registerPlugin<PdfPlugin>('InokPdf');

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A-251 (5): «Мої цитати · Монастирський вісник України · {date} · 3 цитати» - the count from the existing plural keys `quotes.count_*` */
export const pdfTitle = (n: number, t: T, lang: Lang, now: Date = new Date()): string =>
  t('quotes.pdf_title', { date: longDate(now.toISOString(), lang), count: tCount(t, lang, 'quotes.count', n) });

export function pdfHtml(qs: Quote[], t: T, lang: Lang, fonts: { gentium: string; monomakh: string } | null, now: Date = new Date(), m: Pick<BibleManifest, 'texts'> | null = null): string {
  const { scripture, publications } = pdfOrder(qs);
  const block = (q: Quote) => `<section class="q"><p class="place">${esc(q.place)}${q.kind === 'scripture' ? ` · ${esc(quoteText(q, t, m))}` : ''}</p>
<p class="meta">${esc(longDate(q.created, lang))}${q.removed ? ` · ${esc(t('quotes.removed'))}` : ''}</p>
<blockquote lang="${q.textKey ? LANG_ATTR[q.textKey as TextKey] : q.lang}">${esc(q.text)}</blockquote>
${q.comments.map((c) => `<p class="c"><span class="d">${esc(longDate(c.edited ?? c.created, lang))}</span> ${esc(c.text)}</p>`).join('\n')}</section>`;
  const face = fonts ? `@font-face{font-family:InokGentium;src:url(${fonts.gentium}) format('truetype')}@font-face{font-family:InokMonomakh;src:url(${fonts.monomakh}) format('truetype')}` : '';
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${esc(t('more.quotes'))}</title><style>
${face}
@page{size:A4;margin:18mm 16mm 20mm}
body{font:11.5pt/1.45 'Noto Serif','Georgia',serif;color:#111;margin:0}
h1{font-size:13pt;margin:0 0 10pt;font-weight:600}h2{font-size:12pt;margin:14pt 0 6pt;border-bottom:1px solid #999;padding-bottom:2pt}
.q{break-inside:avoid-page;margin:0 0 10pt}.place{font-weight:600;margin:0}.meta{color:#555;font-size:9.5pt;margin:0 0 3pt}
blockquote{margin:0 0 4pt;padding-left:8pt;border-left:2pt solid #0d5c7a}
[lang=grc]{font-family:InokGentium,serif}[lang=cu-Cyrs]{font-family:InokMonomakh,serif}
.c{margin:2pt 0 2pt 8pt;font-size:10.5pt;break-inside:avoid}.d{color:#555;font-size:9pt}
</style></head><body>
<h1>${esc(pdfTitle(qs.length, t, lang, now))}</h1>
${scripture.length ? `<h2>${esc(t('quotes.f_scripture'))}</h2>\n${scripture.map(block).join('\n')}` : ''}
${publications.length ? `<h2>${esc(t('quotes.f_publications'))}</h2>\n${publications.map(block).join('\n')}` : ''}
</body></html>`;
}

async function dataUrl(url: string): Promise<string> {
  const b = new Uint8Array(await (await fetch(url)).arrayBuffer());
  return `data:font/ttf;base64,${toBase64(b)}`;
}
export const pdfName = (now: Date = new Date()): string => `inok-quotes-${now.toISOString().slice(0, 10)}.pdf`;

/** true = made and handed to the sheet (a cancel of the sheet included); false = it could not be made (-> «Не вдалося створити PDF…») */
export async function quotesPdf(qs: Quote[], t: T, lang: Lang, m: Pick<BibleManifest, 'texts'> | null = null): Promise<boolean> {
  const fonts = await Promise.all([dataUrl(gentiumUrl), dataUrl(monomakhUrl)]).then(([gentium, monomakh]) => ({ gentium, monomakh })).catch(() => null);
  const html = pdfHtml(qs, t, lang, fonts, new Date(), m);
  if (!isNative()) {
    const f = document.createElement('iframe');
    f.className = 'sr-only'; f.setAttribute('aria-hidden', 'true'); f.dataset.testid = 'quotes-pdf-frame';
    document.body.appendChild(f);
    f.contentDocument?.open(); f.contentDocument?.write(html); f.contentDocument?.close();
    window.setTimeout(() => { try { f.contentWindow?.print(); } catch { /* the browser refused - the page stays for a test */ } }, 300);
    return true;
  }
  const { uri } = await native.make({ html, name: pdfName(), footer: ' · inok.info' });
  try { await Share.share({ title: t('more.quotes'), files: [uri], dialogTitle: t('more.quotes') }); } catch (e) { if (!isUserCancel(e)) throw e; }
  return true;
}
