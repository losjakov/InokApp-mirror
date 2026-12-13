import { bookOutline, calendarOutline, documentTextOutline, gridOutline, mapOutline, pricetagOutline } from 'ionicons/icons';
import { WideLink } from './WideLink';
import { useNavigate } from 'react-router-dom';
import { BIBLE_PATH, CALENDAR_PATH, EPARCHIES_PATH } from '@/app/nav';
import { CHRONICLE_PATH } from '@/app/linkRoute';
import { SCRIPTURE_1022 } from '@/app/features1022';
import type { AppConfig } from '@/data/api/types';
import type { Translate } from '@/i18n';
import { useApp } from '@/state/AppContext';

/** THE route of «Інші розділи» (A-193 (1)) */
export const SECTIONS_PATH = '/more/sections';
export const SECTIONS_ICON = gridOutline;
/** R-77: THE routes of the «Теги» picker and result (the «Ще» stack) */
export const TAGS_PATH = '/more/tags';
export const TAGS_LIST_PATH = '/more/tags/list';

export type SectionKey = 'scripture' | 'calendar' | 'eparchies' | 'chronicle' | 'tags';
export interface Section { k: SectionKey; icon: string; to: string; name: string; text: string }

/**
 * cloud_49 T3 (A-212 / A-217 (2)): THE list of «Інші розділи» in its order - Святе Письмо (behind `features1022`), Церковний календар,
 * Єпархії УПЦ, Літопис випробувань, Теги (only with `features.tags_multi`). The cards AND the subtitle are drawn from it (one source).
 */
export function shownSections(t: Translate, config: AppConfig | null | undefined, scripture = SCRIPTURE_1022): Section[] {
  const all: (Section | false)[] = [
    scripture && { k: 'scripture', icon: bookOutline, to: BIBLE_PATH, name: t('scripture.title'), text: t('sections.scripture_text') },
    { k: 'calendar', icon: calendarOutline, to: CALENDAR_PATH, name: t('streams.calendar'), text: t('sections.calendar_text') },
    { k: 'eparchies', icon: mapOutline, to: EPARCHIES_PATH, name: t('more.eparchies'), text: t('sections.eparchies_text') },
    { k: 'chronicle', icon: documentTextOutline, to: CHRONICLE_PATH, name: t('more.chronicle'), text: t('sections.chronicle_text') },
    config?.features.tags_multi === true && { k: 'tags', icon: pricetagOutline, to: TAGS_PATH, name: t('tags.title'), text: t('sections.tags_text') },
  ];
  return all.filter((s): s is Section => !!s);
}

/** A-194 / A-196 + T3: ONE source of the title and the subtitle of «Інші розділи» - the «Ще» row and the «Головна» button say the same;
 *  the subtitle = the names of the cards SHOWN, joined by « · » (derived, never typed) */
export const sectionsWords = (t: Translate, config: AppConfig | null | undefined, scripture = SCRIPTURE_1022): { title: string; sub: string } =>
  ({ title: t('more.sections'), sub: shownSections(t, config, scripture).map((s) => s.name).join(' · ') });

/** A-194 (frame 25): the wide tonal button at the end of «Головна» - after the configurable blocks, before «Ми в мережах»; ONE link */
export function SectionsButton() {
  const { t, config } = useApp();
  const navigate = useNavigate();
  const w = sectionsWords(t, config);
  return <WideLink icon={SECTIONS_ICON} title={w.title} sub={w.sub} onClick={() => navigate(SECTIONS_PATH)} testId="home-sections" />;
}
