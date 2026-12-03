import { describe, expect, it } from 'vitest';
import { cardLinks, sameAddress } from '@/data/links/cardLinks';

// InokSite 602 (3) + AMENDMENT (cloud_47, T12): the card's links - the export's live data of 03.12.2026 (cards 140, 111, 5)
const T = (uk: string, ru: string, en: string) => ({ uk, ru, en });
const CH = T('На Church.ua', 'На Church.ua', 'On Church.ua'), EP = T('На сайті єпархії', 'На сайте епархии', 'On Diocese Website');
const W = (x: string) => T(`На Вікіпедія-${x}`, `На Википедия-${x}`, `On Wikipedia-${x}`);
const zimno = [{ title: CH, url: 'http://zimno-mon.church.ua' }, { title: EP, url: 'http://vv-orthodox.org/monastyri/zymnenskyj' },
  { title: W('UA'), url: 'https://uk.wikipedia.org/wiki/%D0%97%D0%B8%D0%BC' }, { title: W('RU'), url: 'http://ru.wikipedia.org/wiki/%D0%97%D0%B8' }];
const pochaiv = [{ title: CH, url: 'http://pochaevlavra.church.ua' }, { title: W('UA'), url: 'https://uk.wikipedia.org/wiki/P' },
  { title: W('RU'), url: 'https://ru.wikipedia.org/wiki/P' }, { title: W('EN'), url: 'https://en.wikipedia.org/wiki/Pochaiv_Lavra' }];
const ryhly = [{ title: CH, url: 'http://ryhly-mon.church.ua' }, { title: EP, url: 'http://nizhin.church.ua/2013/11/08/pustinno' }, { title: W('UA'), url: 'https://uk.wikipedia.org/wiki/R' }];

describe('cardLinks (T12)', () => {
  it('140 Зимне: no church.ua, «На сайті єпархії» kept, ONE Wikipedia in the app language - uk / ru; en has none', () => {
    expect(cardLinks(zimno, 'http://zimno-mon.church.ua', 'uk').map((l) => [l.kind, l.host])).toEqual([['eparchy', 'vv-orthodox.org'], ['wiki', 'uk.wikipedia.org']]);
    expect(cardLinks(zimno, 'http://zimno-mon.church.ua', 'ru').map((l) => [l.kind, l.host])).toEqual([['eparchy', 'vv-orthodox.org'], ['wiki', 'ru.wikipedia.org']]);
    expect(cardLinks(zimno, 'http://zimno-mon.church.ua', 'en').map((l) => [l.kind, l.title])).toEqual([['eparchy', 'On Diocese Website']]);
  });
  it('111 Почаїв: «На Church.ua» = an old page (not the «Сайт» pochaevlavra.org) - gone all the same; en Wikipedia in en', () => {
    expect(cardLinks(pochaiv, 'https://pochaevlavra.org/', 'en').map((l) => l.url)).toEqual(['https://en.wikipedia.org/wiki/Pochaiv_Lavra']);
    expect(cardLinks(pochaiv, 'https://pochaevlavra.org/', 'uk')).toHaveLength(1);
  });
  it('5 Рихли: «На сайті єпархії» on nizhin.church.ua stays (only the «На Church.ua» title goes)', () => {
    expect(cardLinks(ryhly, 'http://ryhly-mon.church.ua', 'uk').map((l) => [l.kind, l.host])).toEqual([['eparchy', 'nizhin.church.ua'], ['wiki', 'uk.wikipedia.org']]);
  });
  it('a house with ru Wikipedia only, in the uk app = no Wikipedia line; nothing left = []', () => {
    expect(cardLinks([{ title: W('RU'), url: 'https://ru.wikipedia.org/wiki/X' }], null, 'uk')).toEqual([]);
    expect(cardLinks([{ title: W('UA'), url: 'https://uk.m.wikipedia.org/wiki/X' }], null, 'uk').map((l) => l.kind)).toEqual(['wiki']);
  });
  it('a link equal to «Сайт»: http vs https, www, a trailing slash, the host\'s case - not printed; another page kept, the order kept', () => {
    expect(sameAddress('http://WWW.Lavra.ua/', 'https://lavra.ua')).toBe(true);
    expect(sameAddress('https://lavra.ua/news', 'https://lavra.ua')).toBe(false);
    const other = [{ title: T('Сторінка', 'Страница', 'Page'), url: 'https://www.lavra.ua/' }, { title: T('Фото', 'Фото', 'Photos'), url: 'https://photos.example.org/a' }, { title: T('Ще', 'Ещё', 'More'), url: 'https://lavra.ua/news' }];
    expect(cardLinks(other, 'http://lavra.ua', 'uk').map((l) => l.url)).toEqual(['https://photos.example.org/a', 'https://lavra.ua/news']);
  });
});
