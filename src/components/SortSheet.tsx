import { IonIcon, useIonActionSheet } from '@ionic/react';
import { checkmark, close } from 'ionicons/icons';
import type { ArticleSort } from '@/data/repo/articleOrder';
import { useT } from '@/state/AppContext';

/** A-97 / A-179: THE sort sheet of a publications list («Публікації», cloud_47: the tag screen) - the orders the server takes, the chosen one
 *  checked (a radio for the reader); «Новини» never offer «за рейтингом» (news are not rated). */
export function useSortSheet(): (o: { sorts: ArticleSort[]; news: boolean; sort: ArticleSort; onPick: (s: ArticleSort) => void }) => void {
  const { t } = useT();
  const [sheet] = useIonActionSheet();
  return (o) => void sheet({
    header: t('articles.sort'), cssClass: 'sort-sheet',
    buttons: [...o.sorts.filter((s) => !o.news || s !== 'rating').map((s) => ({ text: t(`articles.sort_${s}`), icon: s === o.sort ? checkmark : undefined, cssClass: s === o.sort ? 'sort-sheet__on' : undefined,
      htmlAttributes: { role: 'radio', 'aria-checked': s === o.sort ? 'true' : 'false', 'data-testid': `sort-${s}` }, handler: () => o.onPick(s) })),
    { text: t('common.cancel'), role: 'cancel' }],
  });
}

/** A-172: a non-default order SHOWN above the list - a tap opens the sheet, ✕ (44 x 44) = the default */
export function SortStrip({ sort, onOpen, onReset }: { sort: ArticleSort; onOpen: () => void; onReset: () => void }) {
  const { t } = useT();
  if (sort === 'published') return null;
  return (
    <div className="sort-strip" data-testid="sort-strip">
      <button type="button" className="sort-strip__text" onClick={onOpen} data-testid="sort-strip-open">{t('articles.sort_strip', { name: t(`articles.sort_${sort}`) })}</button>
      <button type="button" className="sort-strip__x" onClick={onReset} aria-label={t('articles.sort_reset')} data-testid="sort-reset">
        <IonIcon icon={close} aria-hidden="true" />
      </button>
    </div>
  );
}
