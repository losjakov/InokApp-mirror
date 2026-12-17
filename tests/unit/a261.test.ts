import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dateLines, dayLead } from '@/components/CalDay';
import type { CalDay } from '@/data/api/types';

const fx = JSON.parse(readFileSync('fixtures/calendar.json', 'utf8')) as Record<string, CalDay>;
const src = (p: string) => readFileSync(p, 'utf8');

describe('A-261 the calendar block and «День»', () => {
  it('(2) the date line in its three lines: uk, ru, en; another text = one line', () => {
    expect(dateLines('1 листопада 2026 р. (19 жовтня ст. ст.), неділя')).toEqual(['1 листопада 2026 р.', '(19 жовтня ст. ст.)', 'неділя']);
    expect(dateLines('13 декабря 2026 г. (30 ноября ст. ст.), воскресенье')).toEqual(['13 декабря 2026 г.', '(30 ноября ст. ст.)', 'воскресенье']);
    expect(dateLines('Monday, November 2, 2026 (October 20, Old Style)')).toEqual(['November 2, 2026', '(October 20, Old Style)', 'Monday']);
    expect(dateLines('2 листопада 2026 р.')).toEqual(['2 листопада 2026 р.']);
    expect(dateLines('(no date)')).toEqual(['(no date)']);
    for (const [k, d] of Object.entries(fx)) if (k.startsWith('day|')) expect(dateLines(d.date_line.text).length, k).toBe(3);
  });
  it('(4) the order of the parts: the lead, the saints, the readings with each note under them, the source', () => {
    expect(dayLead(fx['day|2026-11-02|uk']).tone).toBe('Глас 5.');
    const s = src('src/components/CalDay.tsx');
    const body = s.slice(s.indexOf('export function CalBody'));
    const at = ['data-testid="cal-lead"', 'cal-saints', 'data-testid="cal-readings"', 'cal-rw__note', 'data-testid="calendar-source"'].map((x) => body.indexOf(x));
    expect(at.every((x) => x > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
  it('(3) the main commemoration, the chips and the visible headings are gone; the sr-only headings stay', () => {
    const s = src('src/components/CalDay.tsx') + src('src/theme/app.css');
    expect(s).not.toMatch(/cal-chips|cal-sec__h|CalHeading|dayChips/);
    expect(src('src/components/CalDay.tsx')).toMatch(/id="cal-saints-h" className="sr-only">/);
    expect(src('src/components/CalDay.tsx')).toMatch(/id="cal-readings-h" className="sr-only">/);
  });
  it('(5) a reading row is ONE link: label + zachalo + ref under one name', () => {
    const s = src('src/components/CalDay.tsx');
    expect(s).toMatch(/<a className="cal-rw__row"[^\n]*>\{parts\}<\/a>/);
    expect(s).not.toMatch(/<a className="cal-ref"/);
  });
  it('(1) one head for the block and the page; the picker is shared; (6) the buttons are one component', () => {
    for (const p of ['src/components/CalendarBlock.tsx', 'src/pages/Calendar.tsx']) {
      expect(src(p)).toMatch(/<CalHead /);
      expect(src(p)).toMatch(/<DatePick /);
    }
    expect(src('src/pages/Calendar.tsx')).not.toMatch(/function DatePick/);
    expect(src('src/components/CalendarBlock.tsx').match(/<CalButtons /g)?.length).toBe(2);
    expect(src('src/components/CalendarBlock.tsx')).not.toMatch(/MoreButton|card\.read_full/);
  });
});
