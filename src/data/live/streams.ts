import type { LiveStatus } from '@/data/api/types';
import type { ChannelRow } from '@/data/repo/types';
import { pickLang, type Lang } from '@/i18n';
import { KYIV_TZ } from '@/i18n/date';

export type LiveItem = LiveStatus['live'][number];
export type ScheduledItem = NonNullable<LiveStatus['scheduled']>[number];
export interface Grouped {
  online: { channel: ChannelRow; live: LiveItem }[];
  scheduled: { channel: ChannelRow; at: string; title: LiveItem['title'] | undefined; video_id?: string }[]; // T8: the reminder's key
  offline: ChannelRow[];
}

/** the items of each channel, in the answer's order */
function byChannel<T extends { channel_id: number }>(items: T[] | undefined): Map<number, T[]> {
  const m = new Map<number, T[]>();
  for (const x of items ?? []) m.set(x.channel_id, [...(m.get(x.channel_id) ?? []), x]);
  return m;
}
const byStart = (a: { scheduled_at: string }, b: { scheduled_at: string }): number => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at);

/**
 * The site's /live/ page in three groups (D7), one ROW per broadcast (A-294: YouTube lets a channel be on air ten times at once).
 * «Онлайн» = the channels in the site's ONE order for the app's language (`listChannels`, R-13 `sort_lang`), a channel's broadcasts together
 * in the answer's order; «Заплановані» = every planned one by its start over all channels (equal starts: the channels' order), also of a
 * channel on air; «Не в ефірі» = the channels with neither.
 */
export function groupChannels(channels: ChannelRow[], status: LiveStatus | null | undefined): Grouped {
  const live = byChannel(status?.live);
  const sched = byChannel(status?.scheduled);
  return {
    online: channels.flatMap((channel) => (live.get(channel.id) ?? []).map((l) => ({ channel, live: l }))),
    scheduled: channels.flatMap((channel) => (sched.get(channel.id) ?? []).map((s) => ({ channel, s }))).sort((a, b) => byStart(a.s, b.s))
      .map(({ channel, s }) => ({ channel, at: s.scheduled_at, title: s.title, video_id: s.video_id })),
    offline: channels.filter((c) => !live.has(c.id) && !sched.has(c.id)),
  };
}

/** A-294: what the site gives WITHOUT `all=1`, for the widgets (one row per channel): the first broadcast of each channel, the nearest
 *  planned one of each channel that is not on air - the same as their own fetches bring while the app is closed. */
export function onePerChannel(status: Pick<LiveStatus, 'live' | 'scheduled'>): { live: LiveItem[]; scheduled: ScheduledItem[] } {
  const live = byChannel(status.live);
  const nearest = new Set(Array.from(byChannel(status.scheduled).values(), (l) => [...l].sort(byStart)[0]));
  return { live: Array.from(live.values(), (l) => l[0]), scheduled: (status.scheduled ?? []).filter((s) => nearest.has(s) && !live.has(s.channel_id)) };
}

/** The test ids of a list's rows: the first row of a channel keeps the id it always had, the next ones get `-2`, `-3`. One per drawing. */
export const rowIds = (): ((id: string) => string) => {
  const n = new Map<string, number>();
  return (id) => { const k = (n.get(id) ?? 0) + 1; n.set(id, k); return k === 1 ? id : `${id}-${k}`; };
};

/** THE address of a YouTube video (A-4.2: the YouTube app opens it) — articles' videos, a live broadcast, a stream push. */
export const videoUrl = (id: string): string => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;

/**
 * A-37 (owner 02.11.2026): what a tap on a channel opens, on EVERY screen — the broadcast itself while the channel is live NOW
 * (`live[].video_id` of the last live-status, polled 120 s), else the channel's page. Scheduled is not live: the channel page.
 * A-294: `video` = the row's OWN broadcast (never another one of the channel); null = a planned row: the page, also while the channel is on
 * air with something else; absent = the channel as a whole (the card, the quick sheet): its first broadcast.
 */
export function channelUrl(channel: Pick<ChannelRow, 'id' | 'youtube_url'>, status: LiveStatus | null | undefined, video?: string | null): string {
  const v = video === null ? undefined : status?.live.find((l) => l.channel_id === channel.id && (!video || l.video_id === video))?.video_id;
  return v ? videoUrl(v) : channel.youtube_url;
}

/** A-294: a tapped reminder plays ITS broadcast when that one is on air; another broadcast of the channel is not opened. */
export const reminderVideo = (r: { channel_id?: number; video_id?: string }, status: LiveStatus | null | undefined): string | undefined =>
  status?.live.find((l) => l.channel_id === r.channel_id && l.video_id === r.video_id)?.video_id;

/** The calendar strip: «неділя, 1 листопада · <first clause>» with the rest behind «…ще» (D7: one compact line, expands on tap). */
export function calendarStrip(cal: LiveStatus['calendar'], lang: Lang): { date: string; first: string; rest: string } | null {
  if (!cal) return null;
  const title = pickLang(cal.title, lang) ?? '';
  const d = new Date(`${cal.date}T00:00:00`);
  const date = Number.isNaN(d.getTime()) ? cal.date : new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  // the first clause ends at the first «. » that is not part of an abbreviation like «Прор.», «Мч.», «єп.», «р.»
  const m = /^(.*?[^\s.]{3,}\.)\s+(?=\S)/.exec(title);
  const first = m ? m[1] : title;
  const rest = m ? title.slice(m[0].length) : '';
  return { date, first, rest };
}

/** THE time zone of Kyiv - one source in `src/i18n/date.ts` (A-15), re-exported for the calendar's callers. */
export { KYIV_TZ };

/** «2026-11-02» — today's date in Kyiv (the calendar's own day boundary, contract §3 R-24) */
export const kyivToday = (now: Date = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: KYIV_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/**
 * A-25 #5 (R-24): the saints calendar as /live/ prints it on a phone — its paragraphs (html-lite: the date bold, the week underlined,
 * the fast bold, the readings italic), the first `summary_paragraphs` folded, every paragraph unfolded; `tomorrow` = the site's
 * cron already shows the next day (after 16:00 Kyiv: `date` later than today in Kyiv) — the app says so. null body → null.
 */
export function calendarView(cal: LiveStatus['calendar'], lang: Lang, now: Date = new Date()): { paragraphs: string[]; summary: number; tomorrow: boolean } | null {
  const html = cal ? pickLang(cal.body ?? null, lang) : null;
  if (!cal || !html) return null;
  const paragraphs = html.match(/<p\b[^>]*>[\s\S]*?<\/p>/g) ?? [html];
  const summary = Math.min(paragraphs.length, Math.max(1, cal.summary_paragraphs ?? 2));
  return { paragraphs, summary, tomorrow: cal.date > kyivToday(now) };
}

/** D14: the row's second line is the stream's OWN title — YouTube titles often end in « † <channel name>», which the row
 *  already prints as its title; that tail is cut. */
export const streamTitle = (title: string | null | undefined): string => {
  const t = (title ?? '').trim();
  return t.replace(/\s*†.*$/s, '').trim() || t;
};

/** «Початок 09:00» — a local wall-clock time for the stream's start. */
export const timeOf = (iso: string, lang: Lang): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' }).format(d);
};

/** A-294: a start with its day, by the phone's own zone as the hour is: today «09:00», «завтра 09:00», else «29 грудня 09:00». */
export const startOf = (iso: string, lang: Lang, tomorrow: string, now: Date = new Date()): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const midnight = (x: Date, add = 0): number => new Date(x.getFullYear(), x.getMonth(), x.getDate() + add).getTime();
  const time = timeOf(iso, lang);
  if (midnight(d) === midnight(now)) return time;
  return `${midnight(d) === midnight(now, 1) ? tomorrow : new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long' }).format(d)} ${time}`;
};
