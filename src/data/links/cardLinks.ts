import type { Lang } from '@/i18n';

/**
 * InokSite 602 (3) + AMENDMENT 18:49 (cloud_47, T12; boards 16 / 17) - THE rule of a card's «Додаткова інформація на інтернет-ресурсах»
 * (the export unchanged; the site's card does the same): (a) no «На Church.ua» link at all (a church.ua host + that title - 271 in the export:
 * a duplicate of «Сайт» or an old page); a link equal to «Сайт» (scheme, www., a trailing slash, the host's case ignored) neither; «На сайті
 * єпархії» stays whatever its host; (b) Wikipedia ONLY in the app's language (`<lang>.wikipedia.org`, `m.` allowed), titled «Вікіпедія» with
 * its host under it - none in that language = no Wikipedia line; (c) every other link as before, the order kept. Nothing left = no heading.
 */
export type CardLinkKind = 'eparchy' | 'wiki' | 'other';
export interface CardLink { kind: CardLinkKind; url: string; title: string | null; host: string }
type RawLink = { title: Partial<Record<Lang, string | null>>; url: string };

const hostOf = (url: string): string => { try { return new URL(url).hostname.toLowerCase(); } catch { return ''; } };
/** an address as people mean it: no scheme, no `www.`, no trailing slash, the host in lower case */
export const sameAddress = (a: string, b: string): boolean => {
  const n = (u: string) => { try { const x = new URL(u.trim()); return `${x.hostname.toLowerCase().replace(/^www\./, '')}${x.pathname.replace(/\/+$/, '')}${x.search}`; } catch { return u.trim().toLowerCase(); } };
  return n(a) === n(b);
};
const CHURCH_UA = /(^|\.)church\.ua$/;
const isChurchUaTitle = (t: RawLink['title']): boolean => Object.values(t).some((v) => !!v && /^(на|on)\s+church\.ua$/i.test(v.trim()));
const isEparchyTitle = (t: RawLink['title']): boolean => /єпархі/i.test(t.uk ?? '') || /епархи/i.test(t.ru ?? '') || /dioces/i.test(t.en ?? '');
const WIKI = /^(?:([a-z]{2,3})\.)?(?:m\.)?wikipedia\.org$/;

export function cardLinks(links: RawLink[], website: string | null, lang: Lang): CardLink[] {
  const out: CardLink[] = [];
  for (const l of links) {
    if (!l?.url) continue;
    const host = hostOf(l.url);
    if (CHURCH_UA.test(host) && isChurchUaTitle(l.title ?? {})) continue; // (a) «На Church.ua» - never printed (271)
    const eparchy = isEparchyTitle(l.title ?? {});
    if (!eparchy && website && sameAddress(l.url, website)) continue; // (a) the «Сайт» row already says it
    const w = WIKI.exec(host.replace(/^([a-z]{2,3})\.m\./, '$1.'));
    if (w) { if (w[1] === lang) out.push({ kind: 'wiki', url: l.url, title: null, host: host.replace(/^www\./, '') }); continue; } // (b)
    out.push({ kind: eparchy ? 'eparchy' : 'other', url: l.url, title: (l.title ?? {})[lang] ?? l.title?.uk ?? null, host: host.replace(/^www\./, '') });
  }
  return out;
}
