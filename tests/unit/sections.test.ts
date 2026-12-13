import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makeT } from '@/i18n';
import { sectionsWords, shownSections } from '@/components/SectionsLink';
import { SCRIPTURE_1022 } from '@/app/features1022';
import type { AppConfig } from '@/data/api/types';

// cloud_49 T3 (A-212 / A-217 (2), A-223): «Інші розділи» - order, no count line, no «НОВЕ», the subtitle derived from the cards shown
const on = { features: { tags_multi: true } } as unknown as AppConfig;
const off = { features: { tags_multi: false } } as unknown as AppConfig;
const json = (l: string) => JSON.parse(readFileSync(`src/i18n/${l}.json`, 'utf8')) as Record<string, string>;

describe('«Інші розділи» (T3)', () => {
  it('order: Святе Письмо (flag), Церковний календар, Єпархії УПЦ, Літопис випробувань, Теги (tags_multi)', () => {
    const t = makeT('uk');
    expect(shownSections(t, on, true).map((s) => s.k)).toEqual(['scripture', 'calendar', 'eparchies', 'chronicle', 'tags']);
    expect(shownSections(t, on, false).map((s) => s.k)).toEqual(['calendar', 'eparchies', 'chronicle', 'tags']);
    expect(shownSections(t, off, false).map((s) => s.k)).toEqual(['calendar', 'eparchies', 'chronicle']);
    expect(shownSections(t, null, false).map((s) => s.to)).toEqual(['/calendar', '/more/eparchies', '/articles/chronicle']);
    expect(SCRIPTURE_1022, 'T12: the reader is built - the flag is on (part 5 deletes it)').toBe(true);
  });
  it('the subtitle = the names of the cards SHOWN, « · » (derived)', () => {
    const t = makeT('uk');
    expect(sectionsWords(t, on, false).sub).toBe('Церковний календар · Єпархії УПЦ · Літопис випробувань · Теги');
    expect(sectionsWords(t, off, false).sub).toBe('Церковний календар · Єпархії УПЦ · Літопис випробувань');
    expect(sectionsWords(t, on, true).sub.split(' · ')).toHaveLength(5);
    expect(sectionsWords(makeT('en'), on, true).sub).toBe(shownSections(makeT('en'), on, true).map((s) => s.name).join(' · '));
  });
  it('A-223 strings in three languages; the dropped keys are gone', () => {
    const want: Record<string, [string, string, string, string]> = {
      uk: ['Святе Письмо', 'Новий Завіт: читання дня і всі книги в кількох перекладах', 'Церковний календар', 'Свята, пам’ять святих, піст і читання на будь-який день'],
      ru: ['Священное Писание', 'Новый Завет: чтения дня и все книги в нескольких переводах', 'Церковный календарь', 'Праздники, память святых, пост и чтения на любой день'],
      en: ['Holy Scripture', 'New Testament: daily readings and all books in several translations', 'Church Calendar', 'Feasts, commemorations of saints, fasting and readings for any day'],
    };
    for (const [l, w] of Object.entries(want)) {
      const j = json(l);
      expect([j['scripture.title'], j['sections.scripture_text'], j['streams.calendar'], j['sections.calendar_text']]).toEqual(w);
      for (const k of ['sections.chronicle_n_one', 'sections.chronicle_n_few', 'sections.chronicle_n', 'sections.new']) expect(j[k], `${l} ${k}`).toBeUndefined();
    }
  });
  it('no chronicle summary, no badge in the sources (A-212: removed, not hidden)', () => {
    const src = ['src/pages/Sections.tsx', 'src/data/repo/tagIndex.ts', 'src/data/source.ts', 'src/data/api/types.ts', 'src/theme/app.css'].map((p) => readFileSync(p, 'utf8')).join('\n');
    expect(src).not.toMatch(/chronicleSummary|ChronicleSummary|TAGS_NEW_BADGE|section-card--new|section-new|chronicle\/summary/);
    expect(readFileSync('src/pages/More.tsx', 'utf8')).toContain('sectionsWords(t, config)');
  });
});
