import { IonButton, IonButtons, IonHeader, IonIcon, IonToolbar } from '@ionic/react';
import { arrowBackSharp, chevronBack } from 'ionicons/icons';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useT } from '@/state/AppContext';
import { useGoBack } from '@/app/nav';
import { useWholeWords } from './useWholeWords';
import logo from '@/assets/brand/inok.svg?url'; // ONE brand source: the launcher icons are made from it too (scripts/make_icons.mjs)

/**
 * One compact toolbar for every screen (REVIEW cloud_02 D4): no large title; a tab root may put its search field in the
 * toolbar instead of the title (`search`), a detail screen keeps back-arrow + title. One colour in both themes (D11).
 * The brand icon sits left of the title on every screen (A-12) except where the search takes the toolbar (A-13: the list);
 * off the home screen it is the way home (the owner's word 01.11: the common «logo = home» convention; «Ще → Головна» as well).
 * A-25 #6: the back arrow on EVERY screen but «Головна», the SAME handler as the system Back (`useGoBack`, one history).
 */
export function PageHeader({ title, name, end, search, fit, hidden, noBack }: { title: string; end?: ReactNode; search?: ReactNode;
  /** cloud_51 T8 (A-259 (6)): an open search's own ✕ stands at the end - no arrow beside the field (it would leave the list and lose the search) */
  noBack?: boolean;
  /** A-243: the full name a short title stands for (the toolbar's and the heading's accessible name; `title` = what is shown) */
  name?: string;
  /** A-97: the title's TEXT is dropped (never cut, never wrapped) where it does not fit beside the buttons - the toolbar keeps its name */
  fit?: boolean;
  /** cloud_49 T8 (757): the reader hides the header while the text is scrolled down (shown again on any scroll up) */
  hidden?: boolean }) {
  const { t } = useT();
  const h1 = useRef<HTMLHeadingElement>(null);
  useWholeWords(h1, title, !fit);
  useLayoutEffect(() => {
    const el = h1.current;
    if (!fit || !el || typeof ResizeObserver === 'undefined') return;
    const check = () => { el.dataset.dropped = el.scrollWidth > el.clientWidth + 1 ? '1' : '0'; }; // fit: measured with the text laid out (transparent, not removed)
    const ro = new ResizeObserver(check);
    ro.observe(el); check();
    return () => ro.disconnect();
  }, [fit, title]);
  const navigate = useNavigate();
  const goBack = useGoBack();
  const atHome = useLocation().pathname === '/home';
  return (
    <IonHeader className={hidden ? 'pghdr--hidden' : undefined} data-hidden={hidden ? '1' : undefined}>
      <IonToolbar color="primary" className={search ? 'toolbar--search' : undefined} aria-label={name ?? title}>
        {(!atHome || !search) && !noBack && (
          <IonButtons slot="start">
            {!atHome && <IonButton onClick={goBack} aria-label={t('common.back')} data-testid="back"><IonIcon slot="icon-only" ios={chevronBack} md={arrowBackSharp} aria-hidden="true" /></IonButton>}
            {!search && (atHome
              ? <img src={logo} className="toolbar__logo" alt="" aria-hidden="true" data-testid="toolbar-logo" />
              : <button type="button" className="toolbar__home" onClick={() => navigate('/home')} aria-label={t('nav.home')} title={t('nav.home')} data-testid="toolbar-home">
                  <img src={logo} className="toolbar__logo" alt="" data-testid="toolbar-logo" />
                </button>)}
          </IonButtons>
        )}
        {/* A-28: a search's own button (filters) sits right BESIDE the field on every width, not at the far end of a tablet's toolbar */}
        {search ? <div className="toolbar__search">{search}{end && <IonButtons>{end}</IonButtons>}</div> : <h1 ref={h1} className={`toolbar__title${fit ? ' toolbar__title--fit' : ''}`} data-testid="page-title" aria-label={name} title={name}>{title}</h1>}
        {!search && end && <IonButtons slot="end">{end}</IonButtons>}
      </IonToolbar>
    </IonHeader>
  );
}
