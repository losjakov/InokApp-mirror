import { IonButton, IonContent, IonPage, useIonViewDidEnter } from '@ionic/react';
import { useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { openLink } from '@/native/intents';
import { SITE_URL } from '@/data/api/client';
import { ShareFooter } from '@/components/ShareFooter';
import { SocialLinks } from '@/components/SocialLinks';
import { SITE_PAGES, sitePageUrl } from '@/data/links/sitePages';
import { WideLink } from '@/components/WideLink';
import { globeOutline } from 'ionicons/icons';
import { useApp } from '@/state/AppContext';
import { ContactsSection } from './Contacts';

/**
 * «Про Комісію» (spec §2) + since cloud_47 (InokSite 599, 602 (2); board 18) its «Контакти» as a level-2 section (THE ContactsSection - the
 * old «Ще → Контакти» screen moved here, no copy), «У соціальних мережах» ONCE (A-120 / A-126: one block, it used to be on both screens),
 * the site's button, «Поділитися» = the commission page. `?at=contacts` (the old route, a quick action, the site's /about/contacts/) =
 * the screen scrolled to «Контакти».
 */
/** A-195: the commission's page on the site - THE address of the routes table (no new URL in the code); shown without the scheme */
const ABOUT_URL = SITE_URL + SITE_PAGES['/more/commission'];
const ABOUT_SHOWN = ABOUT_URL.replace(/^https?:\/\//, '');

export function CommissionPage() {
  const { t, lang } = useApp();
  const [params] = useSearchParams();
  const content = useRef<HTMLIonContentElement>(null);
  useIonViewDidEnter(() => {
    if (params.get('at') !== 'contacts') return;
    window.setTimeout(() => { const h = document.querySelector<HTMLElement>('.ion-page:not(.ion-page-hidden) [data-testid="contacts-heading"]');
      if (h && content.current) void content.current.scrollToPoint(0, h.offsetTop - 8, 300); }, 120);
  });
  return (
    <IonPage>
      <PageHeader title={t('commission.title')} />
      <IonContent ref={content}>
        <div className="ion-padding commission__text"><p>{t('commission.text')}</p></div>
        {/* A-195 (frame 27): the site's own /about/ page in the app language, BEFORE «Контакти» - through openLink (the app's router would
            open THIS screen for /about/); the bottom «Відкрити inok.info» stays */}
        <WideLink icon={globeOutline} title={t('commission.site_more')} sub={ABOUT_SHOWN} external onClick={() => openLink(ABOUT_URL, lang)} testId="commission-about"
          note={t('common.opens_browser')} />
        <ContactsSection />
        <SocialLinks />
        <div className="ion-padding" data-testid="commission-site-box"><IonButton expand="block" fill="outline" onClick={() => openLink(SITE_URL, lang)} data-testid="commission-site">{t('commission.open_site')}</IonButton></div>
        <ShareFooter title={t('commission.title')} url={sitePageUrl('/more/commission', lang)} />
      </IonContent>
    </IonPage>
  );
}
