import { IonButton, IonIcon } from '@ionic/react';
import { shareSocialOutline } from 'ionicons/icons';
import { useApp } from '@/state/AppContext';
import { shareUrl } from '@/native/intents';
import { shareApp } from '@/native/play';

/**
 * A-43: THE «Поділитися» of a list or item screen - one full-width button with the share icon at the END of the screen's content
 * (after its last block), the system share sheet with the address of the same page on inok.info (`url` from src/data/links/sitePages.ts
 * or the item's own `site_url` through `siteUrl`). The card keeps its own share action.
 * A-211 (cloud_49): the SAME button ends «Головна» in its app mode (`app`) - worded «Поділитися застосунком» (`about.share`, the «Ще» row's
 * key) and sharing the APP (`shareApp`: the intro text + the smart link in the app's language, A-210).
 */
export function ShareFooter(p: { title: string; url: string } | { app: true }) {
  const { t, lang, config } = useApp();
  const app = 'app' in p;
  return (
    <div className="share-footer" data-testid={app ? 'share-app' : 'share-footer'} data-url={app ? undefined : p.url}>
      <IonButton expand="block" fill="outline" onClick={() => void (app ? shareApp(t, lang, config) : shareUrl(p.title, p.url))}>
        <IonIcon slot="start" icon={shareSocialOutline} aria-hidden="true" />
        {app ? t('about.share') : t('common.share')}
      </IonButton>
    </div>
  );
}
