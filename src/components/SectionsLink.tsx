import { gridOutline } from 'ionicons/icons';
import { WideLink } from './WideLink';
import { useNavigate } from 'react-router-dom';
import type { Translate } from '@/i18n';
import { useApp } from '@/state/AppContext';

/** THE route of «Інші розділи» (A-193 (1)) */
export const SECTIONS_PATH = '/more/sections';
export const SECTIONS_ICON = gridOutline;
/** A-194 / A-196: ONE source of the title and the subtitle of «Інші розділи» - the «Ще» row and the «Головна» button say the same
 *  (the subtitle = the three sections' own names, the existing keys) */
export const sectionsWords = (t: Translate): { title: string; sub: string } =>
  ({ title: t('more.sections'), sub: [t('more.eparchies'), t('more.chronicle'), t('tags.title')].join(' · ') });

/** A-194 (frame 25): the wide tonal button at the end of «Головна» - after the configurable blocks, before «Ми в мережах»; ONE link */
export function SectionsButton() {
  const { t } = useApp();
  const navigate = useNavigate();
  const w = sectionsWords(t);
  return <WideLink icon={SECTIONS_ICON} title={w.title} sub={w.sub} onClick={() => navigate(SECTIONS_PATH)} testId="home-sections" />;
}
