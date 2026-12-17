import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { quoteFrom, quoteText } from '@/data/repo/quotes';
import { makeT } from '@/i18n';
import type { BibleManifest } from '@/data/bible/types';
import type { Quote } from '@/data/repo/quotes';

/** cloud_51 T11 Q18 (A-268): which text a Scripture quote is from, in the INTERFACE's language; share / copy / PDF add the source the
 *  manifest names (blagovist.info for uk / cs / csg), never typed; a 1.0.23 quote's stored title is not shown and not rewritten */
const m = JSON.parse(readFileSync('fixtures/bible_manifest.json', 'utf8')) as BibleManifest;
const q = (textKey: string): Quote => ({ kind: 'scripture', textKey, title: 'Church Slavonic, church script (blagovist.info cs)', place: 'Мф. 5:3' } as unknown as Quote);

describe('Q18 the text\'s name', () => {
  it('5 texts x 3 languages: the row = the interface\'s name, no source; csg = the cs name', () => {
    for (const lang of ['uk', 'ru', 'en'] as const) {
      const t = makeT(lang);
      for (const k of ['uk', 'ru', 'en', 'cs', 'csg', 'grc']) {
        const s = quoteText(q(k), t);
        expect(s).toBe(t(`scripture.name_${k === 'csg' ? 'cs' : k}`));
        expect(s).not.toMatch(/blagovist|church script/);
      }
    }
  });
  it('share / copy / PDF: «(blagovist.info)» for uk / cs / csg from the manifest, nothing for ru / en / grc', () => {
    const t = makeT('ru');
    expect(quoteFrom(q('uk'), t, m)).toBe(`— Мф. 5:3, ${t('scripture.name_uk')} (blagovist.info)`);
    expect(quoteFrom(q('cs'), t, m)).toBe(`— Мф. 5:3, ${t('scripture.name_cs')} (blagovist.info)`);
    expect(quoteFrom(q('csg'), t, m)).toBe(`— Мф. 5:3, ${t('scripture.name_cs')} (blagovist.info)`);
    for (const k of ['ru', 'en', 'grc']) expect(quoteFrom(q(k), t, m)).toBe(`— Мф. 5:3, ${t(`scripture.name_${k}`)}`);
    expect(quoteFrom(q('uk'), t, null), 'no manifest (a broken pack): the name alone').toBe(`— Мф. 5:3, ${t('scripture.name_uk')}`);
  });
  it('a quote without a text key keeps its stored title', () => {
    expect(quoteText({ textKey: undefined, title: 'X' } as unknown as Quote, makeT('uk'))).toBe('X');
  });
});
