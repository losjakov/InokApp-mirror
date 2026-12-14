import type { ReactNode } from 'react';
import { IonContent, IonPage } from '@ionic/react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '@/state/AppContext';
import { RouteBoundary, ScreenError } from './crash';

/** A-245 (2): every route's screen inside its OWN boundary - a render error stays inside that screen (tabs, Back and the others work). */
export function RouteGuard({ children }: { children: ReactNode }) {
  const { t } = useApp();
  const navigate = useNavigate();
  return (
    <RouteBoundary view={(c, retry) => (
      <ScreenError c={c} t={t} retry={retry} home={() => navigate('/home')}
        page={(body) => <IonPage><IonContent className="crash-in-page">{body}</IonContent></IonPage>} />
    )}>{children}</RouteBoundary>
  );
}
