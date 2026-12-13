import { describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { pdfHtml } from '@/native/quotesPdf';
import type { Quote } from '@/data/repo/quotes';
import uk from '@/i18n/uk.json';

/** cloud_49 T23 (A-232 (3)): the PDF page - title, «Святе Письмо» in book order then «Публікації», every comment, the fonts embedded so
 *  titla and Greek accents are shaped (QUOTES_PDF_HTML=<file> writes the sample that reports/cloud_49/evidence renders) */
const T = (k: string, p: Record<string, string | number> = {}) => (uk as Record<string, string>)[k].replace(/\{(\w+)\}/g, (_, x: string) => String(p[x]));
const q = (id: number, o: Partial<Quote>): Quote => ({ id, kind: 'scripture', created: Date.UTC(2026, 11, 13), anchor: { kind: 'scripture', text: 'uk', book: 'Mt', slug: 'mt', ch: 5, v1: 3, v2: 3 },
  text: '', title: '', lang: 'uk', textKey: 'uk', removed: false, place: '', url: '', sort: '', comments: [], ...o });
const QS: Quote[] = [
  q(1, { kind: 'publication', anchor: { kind: 'publication', id: 2866, lang: 'uk', para: 1, exact: 'x', prefix: '', suffix: '' }, textKey: null,
    text: 'У ніч на 22 жовтня 2026 року під час обстрілу Києва пошкоджено Введенський монастир.', place: 'Обстріл Києва пошкодив Введенський монастир',
    comments: [{ id: 1, created: Date.UTC(2026, 11, 13), edited: null, text: 'Помолитися за послушників.' }] }),
  q(2, { text: 'μακάριοι οἱ εἰρηνοποιοί, ὅτι αὐτοὶ υἱοὶ Θεοῦ κληθήσονται.', textKey: 'grc', title: '1904 Patriarchal Greek NT', place: 'Мф. 5:9', sort: '01005009' }),
  q(3, { text: 'Бл҃же́ни ни́щїи дꙋ́хомъ: ꙗ҆́кѡ тѣ́хъ є҆́сть црⷭ҇твїе нбⷭ҇ное.', textKey: 'cs', title: 'Church Slavonic', place: 'Мф. 5:3', sort: '01005003',
    comments: [{ id: 2, created: Date.UTC(2026, 11, 13), edited: null, text: 'Читати в неділю.' }, { id: 3, created: Date.UTC(2026, 11, 14), edited: null, text: 'Другий коментар.' }] }),
];

describe('T23 quotes PDF page', () => {
  it('orders the sections, keeps every comment, embeds both fonts and marks the scripts', () => {
    const font = (f: string) => `data:font/ttf;base64,${readFileSync(`src/assets/fonts/${f}`).toString('base64')}`;
    const html = pdfHtml(QS, T, 'uk', { gentium: font('gentium-grc.ttf'), monomakh: font('monomakh-cs.ttf') }, new Date(Date.UTC(2026, 11, 13)));
    const at = (s: string) => html.indexOf(s);
    expect(at('Мф. 5:3')).toBeLessThan(at('Мф. 5:9'));
    expect(at('Мф. 5:9')).toBeLessThan(at('Публікації'));
    for (const c of ['Помолитися за послушників.', 'Читати в неділю.', 'Другий коментар.']) expect(html).toContain(c);
    expect(html).toContain('@font-face{font-family:InokGentium');
    expect(html).toContain('lang="grc"');
    expect(html).toContain('lang="cu-Cyrs"');
    expect(html).toContain('size:A4');
    if (process.env.QUOTES_PDF_HTML) writeFileSync(process.env.QUOTES_PDF_HTML, html);
  });
});
