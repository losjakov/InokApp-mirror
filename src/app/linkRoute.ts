import { BIBLE_ROOT, bookPath } from '@/data/bible/refs';
import { CALENDAR_PATH, OPENED_FROM } from './nav';
import { linkTarget, type SiteList } from '@/data/links/router';
import { getMonastery } from '@/data/repo/monasteries';
import { getEparchy } from '@/data/repo/eparchies';
import type { ArticleKind } from '@/data/source';
import type { Db } from '@/data/db/types';
import { quickPlay, quickRoute } from './quickActions';
import { tagIdOf } from '@/data/repo/tags';
import { kyivToday } from '@/data/live/streams';

/** A-138: the mark a site LIST link puts on its screen's entry: the list resets (filters, search, order, its kind tab) as if just opened -
 *  also when that screen was already open with filters. `reset` = a fresh number per link (a new link = a new reset; Back to the same entry
 *  resets nothing again); `kind` = the article tab of an article section link. */
export type ListEntry = { reset: number; kind?: ArticleKind | 'all'; /** R-79 (cloud_49 T5): a news theme's page / chip */ theme?: string };
/** A-166 (cloud_44): a GALLERY link's mark on the card's entry - the card opens its gallery on top once per mark (a fresh number per link;
 *  Back to the same entry opens nothing again) by the SAME path as its «Фотогалерея» button */
export type CardEntry = { gallery: number };
export type LinkRoute = { to: string; entry?: ListEntry | CardEntry | typeof OPENED_FROM;
  /** A-161 (3): a stream to open on top of «Трансляції» (the widget's live row) - src/app/streamsPlay.ts */
  play?: string };

/** cloud_47: THE routes of the tag screen (inside the «Публікації» tab) and of «Літопис випробувань» */
export const tagPath = (id: number): string => `/articles/tag/${id}`;
/** cloud_49 T11: the reader's route of a site link: /bible, /bible/<slug>, /bible/<slug>/<ch>[?r=][&lang=] (the site's own forms) */
export const biblePath = (b: { slug: string | null; ch: number | null; r: string | null; lang: string | null }): string => {
  if (!b.slug) return BIBLE_ROOT;
  if (!b.ch) return bookPath(b.slug);
  const q = new URLSearchParams();
  if (b.r) q.set('r', b.r);
  if (b.lang) q.set('lang', b.lang);
  return `${BIBLE_ROOT}/${b.slug}/${b.ch}${q.toString() ? `?${q}` : ''}`;
};
/** cloud_49 T6: the calendar page on a day (YYYY-MM-DD), month (YYYY-MM) or year (YYYY); none = the current month */
export const calendarPath = (key?: string | null): string => (key ? `${CALENDAR_PATH}/${key}` : CALENDAR_PATH);
export const CHRONICLE_PATH = '/articles/chronicle'; // inside the «Публікації» tab (board 08)
/** cloud_47 (T13, 602 (2)): the commission screen scrolled to its «Контакти» (the old «Ще → Контакти», the site's /about/contacts/) */
export const CONTACTS_PATH = '/more/commission?at=contacts';

const LIST_ROUTES: Record<SiteList, LinkRoute['to']> = {
  monasteries: '/monasteries', eparchies: '/more/eparchies', streams: '/streams', publication: '/articles', video: '/articles', news: '/articles', all: '/articles',
};

/** THE in-app screen of a site link (A-21(а), R-39, A-76, A-138): a card / an eparchy in the DB -> its page; an article -> `/articles?id=`
 *  (the screen asks the server for an id its cache lacks, R-35); a LIST page -> its list screen, reset; anything else -> null = the browser. */
export async function linkRoute(db: Db, href: string, now: () => number = Date.now): Promise<LinkRoute | null> {
  const quick = quickRoute(href); // cloud_41 (A-133 C1): a quick action on the app icon = its tab
  const play = quickPlay(href); // A-161 (3): the widget's live row - the stream on top of «Трансляції»
  if (quick) return play ? { to: quick, play } : { to: quick };
  const to = linkTarget(href);
  if (to?.kind === 'card') return (await getMonastery(db, to.code)) ? { to: `/monasteries/${to.code}`, ...(to.gallery ? { entry: { gallery: now() } } : {}) } : null;
  if (to?.kind === 'article') return { to: `/articles?id=${to.id}` };
  if (to?.kind === 'eparchy') return (await getEparchy(db, to.id)) ? { to: `/more/eparchies/${to.id}` } : null;
  // cloud_47 (T5): a tag page = the app's tag screen when its slug is known (the id is what the API takes; a slug alone = 404) - else the browser
  if (to?.kind === 'tag') { const id = await tagIdOf(db, to.of, to.slug); return id != null ? { to: tagPath(id) } : null; }
  if (to?.kind === 'chronicle') return { to: CHRONICLE_PATH }; // T10: the app's «Літопис випробувань»
  if (to?.kind === 'theme') return { to: '/articles', entry: { reset: now(), kind: 'news', theme: to.code } }; // cloud_49 T5 (A-214)
  if (to?.kind === 'calendar') return { to: calendarPath(to.key ?? kyivToday()) }; // cloud_49 T6 (A-219): the app's calendar page on that day / month / year; the site's bare /calendar/ = today's DAY (A-278 (1))
  if (to?.kind === 'bible') return { to: biblePath(to), ...(to.slug ? {} : { entry: OPENED_FROM }) }; // cloud_49 T11 (A-220 (6)): the reader at the book / chapter / reading; A-282: the list of books (a tab root) walks back to the link's screen
  if (to?.kind === 'about') return { to: to.contacts ? CONTACTS_PATH : '/more/commission' }; // T13: «Про Комісію» (its «Контакти»)
  if (to?.kind === 'list') {
    const kind = to.list === 'monasteries' || to.list === 'eparchies' || to.list === 'streams' ? undefined : to.list;
    return { to: LIST_ROUTES[to.list], entry: { reset: now(), ...(kind ? { kind } : {}) } };
  }
  return null;
}
