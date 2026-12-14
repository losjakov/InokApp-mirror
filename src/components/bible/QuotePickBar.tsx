import { IonIcon } from '@ionic/react';
import { closeOutline } from 'ionicons/icons';
import { createPortal } from 'react-dom';
import { useApp } from '@/state/AppContext';
import { ActionRow, type Acts } from '@/components/SelectionBar';

/**
 * cloud_49 T19 (A-232 (2), A-234 (3)): the verse menu - the picked verses' head «Мф. 5:4-5 · 2 вірші» and ✕; A-246 (cloud_50): its actions
 * are THE selection bar's (one list, one icon set: Копіювати · В цитати · З коментарем · Поділитися · Ще). A dock above the tab bar (the
 * read-aloud player's place and look: `.ra-bar`), in ion-app.
 */
export function QuotePickBar({ head, acts, onClose }: { head: string; acts: Acts; onClose(): void }) {
  const { t } = useApp();
  return createPortal(
    <div className="ra-bar qpick" role="region" aria-label={head} data-testid="qpick">
      <div className="qpick__head">
        <p className="ra-bar__line" data-testid="qpick-head">{head}</p>
        <button type="button" className="ra-btn" onClick={onClose} aria-label={t('common.close')} data-testid="qpick-close"><IonIcon icon={closeOutline} aria-hidden="true" /></button>
      </div>
      <div role="toolbar" aria-label={head}><ActionRow acts={acts} testId="qpick" /></div>
    </div>,
    document.querySelector('ion-app') ?? document.body,
  );
}
