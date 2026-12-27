import { IonIcon } from '@ionic/react';
import { chevronForward, openOutline } from 'ionicons/icons';
import { useRef } from 'react';
import { useWholeWords } from './useWholeWords';

/** THE wide tonal button of a screen's end (A-194 «Інші розділи» on «Головна», A-195 the commission's site page): an icon, a title, a small
 *  second line, the chevron (in-app) or ↗ (outside the app); ONE button for the reader, named by its OWN visible words (axe label-in-name)
 *  + `note` for the ear only (e.g. «відкриється в браузері») */
export function WideLink({ icon, title, sub, external, onClick, testId, note }: { icon: string; title: string; sub: string; external?: boolean; onClick: () => void; testId: string; note?: string }) {
  const h = useRef<HTMLSpanElement>(null), s = useRef<HTMLSpanElement>(null);
  useWholeWords(h, title); useWholeWords(s, sub); // C13: 320 px at 200 %
  return (
    <button type="button" className="wide-link" onClick={onClick} data-testid={testId}>
      <span className="wide-link__icon"><IonIcon icon={icon} aria-hidden="true" /></span>
      <span className="wide-link__text"><span ref={h} className="wide-link__title">{title}</span><span className="sr-only">. </span><span ref={s} className="wide-link__sub">{sub}</span>
        {note && <span className="sr-only">, {note}</span>}</span>
      <IonIcon className="wide-link__end" icon={external ? openOutline : chevronForward} aria-hidden="true" />
    </button>
  );
}
