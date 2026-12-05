import { IonIcon } from '@ionic/react';
import { useId } from 'react';
import { tileRow } from '@/components/sideRow';
import { SOCIAL_LINKS, splitLabel } from '@/data/links/social';
import { openLink } from '@/native/intents';
import { useApp } from '@/state/AppContext';

export interface SocialItem { id: string; url: string; label: string; icon: string }
const OURS: SocialItem[] = SOCIAL_LINKS.map((s) => ({ id: s.id, url: s.url, label: s.name, icon: s.icon }));

/**
 * A-120 (1), variant В: «У соціальних мережах» - THE block of the social pages: inok.info's own on «Про Комісію» / «Про застосунок» (a level-2
 * heading and captioned buttons in one row, the home tiles' look and rule, D56) AND (cloud_47, R-68, board 06) an eparchy's own pages as a row
 * of round logo buttons (`round`, no heading - the eparchy's resources block names them). Each button is a LINK named by its caption / the
 * export's `label` (TalkBack / VoiceOver: «Telegram — @name, посилання»), the logo hidden from the reader; THE openLink opens it.
 */
export function SocialLinks({ items = OURS, round = false, labelled = false, testId = 'social' }: { items?: SocialItem[]; round?: boolean; labelled?: boolean; testId?: string }) {
  const { t, lang } = useApp();
  const head = useId();
  if (!items.length) return null;
  // A-198 (frame 32): a house's pages on its card - LABELLED buttons two per row (one at 200 % / a long name): the logo in the network's
  // colour, the name in bold, the handle under it; ONE link each, named by its visible words = the whole `label` (axe label-in-name)
  if (labelled) return (
    <div className="social__labelled" data-testid={testId}>
      {items.map((s, i) => { const l = splitLabel(s.label); return (
        <a key={`${s.id}-${i}`} href={s.url} className={`social__lbtn social__lbtn--${s.id}`} data-testid={`${testId}-${s.id}-${i}`}
          onClick={(e) => { e.preventDefault(); void openLink(s.url, lang); }}>
          <IonIcon icon={s.icon} className="social__logo" aria-hidden="true" />
          <span className="social__ltext"><b>{l.name}</b>{l.handle && <><span className="sr-only"> — </span><span>{l.handle}</span></>}</span>
        </a>
      ); })}
    </div>
  );
  const buttons = items.map((s, i) => (
    <a key={`${s.id}-${i}`} href={s.url} className={round ? 'social__round' : `tile social__btn social__btn--${s.id}`} data-testid={`${testId}-${s.id}${round ? `-${i}` : ''}`}
      aria-label={round ? s.label : undefined} onClick={(e) => { e.preventDefault(); void openLink(s.url, lang); }}>
      <IonIcon icon={s.icon} aria-hidden="true" />
      {!round && <span>{s.label}</span>}
    </a>
  ));
  if (round) return <div className="social__rounds" data-testid={testId}>{buttons}</div>;
  return (
    <section className="social" aria-labelledby={head} data-testid={testId}>
      <h2 id={head} className="inok-heading">{t('social.title')}</h2>
      <div className="tiles tiles--3" ref={tileRow} data-testid="social-row">{buttons}</div>
    </section>
  );
}
