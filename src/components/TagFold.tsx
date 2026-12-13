import { IonIcon } from '@ionic/react';
import { chevronDown, chevronForward, chevronUp, pricetagOutline } from 'ionicons/icons';
import { useId, useState } from 'react';
import { ChipButton } from './ChipButton';

export type TagFoldItem = { key: string; label: string; onOpen: () => void; /** A-213: the section's tags show their counts (as the site) */ count?: number; /** A-214: the grey theme chip */ theme?: boolean };
/** A-213 (cloud_49 T5): a group of chips under a heading that opens its own list («Події · 383 новини ›»); no heading = a plain last group */
export type TagFoldGroup = { key: string; head?: { label: string; onOpen: () => void }; items: TagFoldItem[] };

/**
 * InokSite 438 (6) + 596 (1) (cloud_47, T5; boards 01, 04, 05, 11): THE ONE collapsed tag block of the app - the article / video / news
 * view («Теги»), the tag screen («Пов'язані теми») and (cloud_49 T5, A-213) the «Теги розділу» row at the end of the «Публікації» tabs.
 * One row: the tag icon, the label, the count, a chevron; COLLAPSED on every screen (the state is never remembered); a tap opens the chips
 * in place, a second tap closes. The row is a button with `aria-expanded` (the reader: «Теги, 3, згорнуто, кнопка»); each chip is a
 * button (>= 44 px). `groups` (news themes) print their heading buttons between the chips; `extra` = the item's theme chips after a divider
 * (A-214). An empty list prints nothing.
 */
export function TagFold({ label, items = [], groups, extra = [], testId }: { label: string; items?: TagFoldItem[]; groups?: TagFoldGroup[]; extra?: TagFoldItem[]; testId: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const all = groups ? groups.flatMap((g) => g.items) : items;
  if (!all.length) return null;
  const chip = (t: TagFoldItem) => (
    <ChipButton key={t.key} outline={!t.theme} className={`tagfold__chip${t.theme ? ' tagfold__chip--theme' : ''}`} onClick={t.onOpen} data-testid={`${testId}-chip-${t.key}`}>
      {t.label}{t.count != null && <><span className="sr-only">, </span><span className="tagfold__n">{t.count}</span></>}
    </ChipButton>
  );
  return (
    <section className={`tagfold${open ? ' tagfold--open' : ''}`} data-testid={testId}>
      <button type="button" className="tagfold__head" aria-expanded={open} aria-controls={`${id}-c`} onClick={() => setOpen((o) => !o)} data-testid={`${testId}-head`}>
        <IonIcon icon={pricetagOutline} aria-hidden="true" className="tagfold__icon" />
        <span className="tagfold__label">{label}</span>
        <span className="tagfold__count">{all.length}</span>
        <IonIcon icon={open ? chevronUp : chevronDown} aria-hidden="true" className="tagfold__chev" />
      </button>
      <div id={`${id}-c`} className="tagfold__chips" hidden={!open}>
        {open && !groups && items.map(chip)}
        {open && groups?.map((g) => (
          <div key={g.key} className="tagfold__group" data-testid={`${testId}-group-${g.key}`}>
            {g.head && (
              <button type="button" className="tagfold__ghead" onClick={g.head.onOpen} data-testid={`${testId}-ghead-${g.key}`}>
                <span>{g.head.label}</span><IonIcon icon={chevronForward} aria-hidden="true" />
              </button>
            )}
            {g.items.map(chip)}
          </div>
        ))}
        {open && extra.length > 0 && <><hr className="tagfold__hr" aria-hidden="true" />{extra.map(chip)}</>}
      </div>
    </section>
  );
}
