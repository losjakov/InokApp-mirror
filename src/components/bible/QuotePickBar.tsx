import { IonIcon } from '@ionic/react';
import { closeOutline } from 'ionicons/icons';
import { createPortal } from 'react-dom';
import { useApp } from '@/state/AppContext';

/**
 * cloud_49 T19 (A-232 (2), A-234 (3)): the verse menu - the picked verses' head «Мф. 5:4-5 · 2 вірші», «Додати в цитати», «… з коментарем»,
 * «Скопіювати» (the app's own copy word) and ✕. A dock above the tab bar (the read-aloud player's place and look: `.ra-bar`), in ion-app.
 */
export function QuotePickBar({ head, onAdd, onAddComment, onCopy, onClose }: { head: string; onAdd(): void; onAddComment(): void; onCopy(): void; onClose(): void }) {
  const { t } = useApp();
  return createPortal(
    <div className="ra-bar qpick" role="region" aria-label={head} data-testid="qpick">
      <div className="qpick__head">
        <p className="ra-bar__line" data-testid="qpick-head">{head}</p>
        <button type="button" className="ra-btn" onClick={onClose} aria-label={t('common.close')} data-testid="qpick-close"><IonIcon icon={closeOutline} aria-hidden="true" /></button>
      </div>
      <div className="qpick__acts">
        <button type="button" className="qpick__btn qpick__btn--main" onClick={onAdd} data-testid="qpick-add">{t('quotes.add')}</button>
        <button type="button" className="qpick__btn" onClick={onAddComment} data-testid="qpick-comment">{t('quotes.add_comment')}</button>
        <button type="button" className="qpick__btn" onClick={onCopy} data-testid="qpick-copy">{t('card.copy')}</button>
      </div>
    </div>,
    document.querySelector('ion-app') ?? document.body,
  );
}
