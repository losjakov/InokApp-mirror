import { calendarOutline, documentTextOutline, gridOutline, mapOutline, pricetagOutline } from 'ionicons/icons';
import { eparchyOutline } from './icons';
import { WideLink } from './WideLink';
import { useNavigate } from 'react-router-dom';
import { CALENDAR_PATH, EPARCHIES_PATH, MAP_PATH } from '@/app/nav';
import { CHRONICLE_PATH } from '@/app/linkRoute';
import type { AppConfig } from '@/data/api/types';
import type { Translate } from '@/i18n';
import { useApp } from '@/state/AppContext';

/** THE route of «Інші розділи» (A-193 (1)) */
export const SECTIONS_PATH = '/more/sections';
export const SECTIONS_ICON = gridOutline;
/** R-77: THE routes of the «Теги» picker and result (the «Ще» stack) */
export const TAGS_PATH = '/more/tags';
export const TAGS_LIST_PATH = '/more/tags/list';

export type SectionKey = 'calendar' | 'map' | 'eparchies' | 'chronicle' | 'tags';
export interface Section { k: SectionKey; icon: string; to: string; name: string; text: string }

/**
 * cloud_49 T3 (A-212), A-282: THE list of «Інші розділи» in its order - Церковний календар, Карта монастирів,
 * Єпархії УПЦ, Літопис випробувань, Теги (only with `features.tags_multi`). The cards AND the subtitle are drawn from it (one source).
 */
export function shownSections(t: Translate, config: AppConfig | null | undefined): Section[] {
  const all: (Section | false)[] = [
    { k: 'calendar', icon: calendarOutline, to: CALENDAR_PATH, name: t('streams.calendar'), text: t('sections.calendar_text') },
    { k: 'map', icon: mapOutline, to: MAP_PATH, name: t('map.full'), text: t('sections.map_text') },
    { k: 'eparchies', icon: eparchyOutline, to: EPARCHIES_PATH, name: t('more.eparchies'), text: t('sections.eparchies_text') },
    { k: 'chronicle', icon: documentTextOutline, to: CHRONICLE_PATH, name: t('more.chronicle'), text: t('sections.chronicle_text') },
    config?.features.tags_multi === true && { k: 'tags', icon: pricetagOutline, to: TAGS_PATH, name: t('tags.title'), text: t('sections.tags_text') },
  ];
  return all.filter((s): s is Section => !!s);
}

/** A-194 / A-196 + T3: ONE source of the title and the subtitle of «Інші розділи» - the «Ще» row and the «Головна» button say the same;
 *  the subtitle = the names of the cards SHOWN, joined by « · » (derived, never typed) */
export const sectionsWords = (t: Translate, config: AppConfig | null | undefined): { title: string; sub: string } =>
  ({ title: t('more.sections'), sub: shownSections(t, config).map((s) => s.name).join(' · ') });

/** A-194 (frame 25): the wide tonal button at the end of «Головна» - after the configurable blocks, before «Ми в мережах»; ONE link */
export function SectionsButton() {
  const { t, config } = useApp();
  const navigate = useNavigate();
  const w = sectionsWords(t, config);
  return <WideLink icon={SECTIONS_ICON} title={w.title} sub={w.sub} onClick={() => navigate(SECTIONS_PATH)} testId="home-sections" />;
}
