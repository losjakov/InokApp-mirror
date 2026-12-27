import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { weekOf, weekParts } from '@/components/CalDay';
import { viewOfKey } from '@/pages/Calendar';
import { linkRoute } from '@/app/linkRoute';
import { kyivToday } from '@/data/live/streams';
import type { CalDay } from '@/data/api/types';
import type { Db } from '@/data/db/types';

/** cloud_52 T6 (A-278): every week line of the site's store 2025-2027 (CD's file) through the ONE function; what the keys open */
type Week = { html: string; days: number; first: string; no_readings_on: string[] };
const { weeks } = JSON.parse(readFileSync('tests/fixtures/calendar_weeks_2025_2027.json', 'utf8')) as { weeks: Record<'uk' | 'ru' | 'en', Week[]> };
const text = (h: string) => h.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const tags = (h: string) => (h.match(/<\/?[a-z]+/gi) ?? []).join(' ');
describe('A-278 the week line', () => {
  it.each(['uk', 'ru', 'en'] as const)('%s: 38 lines give their bracket to the readings, the others keep theirs; no full stop at the end; the emphasis whole', (l) => {
    const all = weeks[l].map((w) => ({ w, p: weekParts(w.html) }));
    const noted = all.filter((x) => x.p.note);
    expect(noted.reduce((n, x) => n + x.w.days, 0)).toBe(38);
    for (const { w, p } of all) {
      const t = text(p.name);
      expect(t, w.html).not.toMatch(/[.\s]$|\(\s*\)|\s[.,]/);
      expect(tags(p.name), w.html).toBe(tags(w.html));
      expect(t, 'the bracket of the readings is out').not.toMatch(/читання|чтения|readings/i);
      if (p.note) { expect(p.note).toMatch(/^[A-ZА-ЯІЇЄҐ][^()<>]*(читання|чтения|readings)[^()<>]*$/iu); expect(p.note[0]).toBe(p.note[0].toUpperCase()); expect(w.no_readings_on).toEqual([]); }
      const plain = text(w.html).replace(/\.$/, '');
      if (!p.note) expect(t, 'nothing else moves').toBe(plain);
      else expect(`${t} (${p.note})`.toLowerCase().replace(/[.\s]/g, '')).toBe(plain.toLowerCase().replace(/[.\s]/g, ''));
    }
    const kept = new Set(all.flatMap((x) => text(x.p.name).match(/\([^)]*\)/g) ?? []));
    expect(kept.size).toBeGreaterThanOrEqual(4);
  });
  it('no reading rows that day = the bracket stays at the week', () => {
    const html = '<strong>Седмиця 30-та після П\'ятидесятниці </strong>(рядові Євангельські читання 29-ї седмиці).';
    const day = (lines: unknown[]) => ({ week: { html, lang: 'uk' }, readings: { lang: 'uk', lines } }) as unknown as CalDay;
    expect(weekOf(day([]))).toEqual({ name: html.replace(/\.$/, ''), note: null });
    expect(weekOf(day([{ items: [{}] }]))).toEqual({ name: '<strong>Седмиця 30-та після П\'ятидесятниці</strong>', note: 'Рядові Євангельські читання 29-ї седмиці' });
  });
});
describe('A-278 (1) what opens', () => {
  it('no key = the current month; the block\'s day is the chosen one; the site\'s bare link = today\'s day', async () => {
    expect(viewOfKey(undefined, '2026-12-27')).toEqual({ view: 'month', date: '2026-12-27' });
    expect(viewOfKey('2026-12', '2026-12-20', '2026-12-21')).toEqual({ view: 'month', date: '2026-12-21' });
    expect(viewOfKey('2027-01', '2026-12-31', '2027-01-01')).toEqual({ view: 'month', date: '2027-01-01' });
    expect(viewOfKey('2026-11', '2026-12-20', '2026-12-21')).toEqual({ view: 'month', date: '2026-11-01' });
    expect(viewOfKey('2026-12-21', '2026-12-20')).toEqual({ view: 'day', date: '2026-12-21' });
    const db = {} as Db;
    expect(await linkRoute(db, 'https://inok.info/calendar/')).toEqual({ to: `/calendar/${kyivToday()}` });
    expect(await linkRoute(db, 'https://inok.info/calendar/2026-12/')).toEqual({ to: '/calendar/2026-12' });
  });
});
