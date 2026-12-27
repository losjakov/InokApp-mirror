import { IonIcon } from '@ionic/react';
import { closeOutline } from 'ionicons/icons';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBackCloses } from '@/app/nav';
import { useApp } from '@/state/AppContext';
import { ActionRow, type Acts } from '@/components/SelectionBar';

/**
 * cloud_49 T19 (A-232 (2), A-234 (3)): the verse menu - the picked verses' head «Мф. 5:4-5 · 2 вірші» and ✕; A-246 (cloud_50): its actions
 * are THE selection bar's (one list, one icon set; A-287: `below` = the row «Паралельні місця» under the head: Копіювати · В цитати · З коментарем · Поділитися · Ще). A dock above the tab bar (the
 * read-aloud player's place and look: `.ra-bar`), in ion-app.
 */
export function QuotePickBar({ head, acts, onClose, mark, below }: { head: string; acts: Acts; onClose(): void; mark?: ReactNode; below?: ReactNode }) {
  const { t } = useApp();
  // T9 (A-264 (2g)): the menu stands ABOVE the read-aloud player (its pause stays reachable); Back closes the menu first
  const [up, setUp] = useState(0);
  useEffect(() => {
    const on = () => setUp(document.querySelector<HTMLElement>('[data-testid="ra-bar"]')?.offsetHeight ?? 0);
    on();
    const h = window.setInterval(on, 300);
    return () => window.clearInterval(h);
  }, []);
  useBackCloses(true, onClose, 150);
  return createPortal(
    <div className="ra-bar qpick" style={up ? { marginBottom: up } : undefined} role="region" aria-label={head} data-testid="qpick">
      <div className="qpick__head">
        <p className="ra-bar__line" data-testid="qpick-head">{head}</p>
        {mark}
        <button type="button" className="ra-btn" onClick={onClose} aria-label={t('common.close')} data-testid="qpick-close"><IonIcon icon={closeOutline} aria-hidden="true" /></button>
      </div>
      {below}
      <div role="toolbar" aria-label={head}><ActionRow acts={acts} testId="qpick" /></div>
    </div>,
    document.querySelector('ion-app') ?? document.body,
  );
}
