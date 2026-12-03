import { IonIcon } from '@ionic/react';
import { chevronDown, chevronUp, pricetagOutline } from 'ionicons/icons';
import { useId, useState } from 'react';
import { ChipButton } from './ChipButton';

/**
 * InokSite 438 (6) + 596 (1) (cloud_47, T5; boards 01, 04, 05, 11): THE ONE collapsed tag block of the app - the article / video / news
 * view («Теги») and the tag screen («Пов'язані теми»). One row: the tag icon, the label, the count, a chevron; COLLAPSED on every screen
 * (the state is never remembered); a tap opens the chips in place, a second tap closes. The row is a button with `aria-expanded` (the
 * reader: «Теги, 3, згорнуто, кнопка»); each chip is a button (>= 44 px). An empty list prints nothing.
 */
export function TagFold({ label, items, testId }: { label: string; items: { key: string; label: string; onOpen: () => void }[]; testId: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!items.length) return null;
  return (
    <section className={`tagfold${open ? ' tagfold--open' : ''}`} data-testid={testId}>
      <button type="button" className="tagfold__head" aria-expanded={open} aria-controls={`${id}-c`} onClick={() => setOpen((o) => !o)} data-testid={`${testId}-head`}>
        <IonIcon icon={pricetagOutline} aria-hidden="true" className="tagfold__icon" />
        <span className="tagfold__label">{label}</span>
        <span className="tagfold__count">{items.length}</span>
        <IonIcon icon={open ? chevronUp : chevronDown} aria-hidden="true" className="tagfold__chev" />
      </button>
      <div id={`${id}-c`} className="tagfold__chips" hidden={!open}>
        {open && items.map((t) => <ChipButton key={t.key} outline className="tagfold__chip" onClick={t.onOpen} data-testid={`${testId}-chip-${t.key}`}>{t.label}</ChipButton>)}
      </div>
    </section>
  );
}
