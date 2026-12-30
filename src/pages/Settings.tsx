import { IonContent, IonIcon, IonItem, IonLabel, IonList, IonNote, IonPage, IonSegment, IonSegmentButton, IonSelect, IonSelectOption, IonToggle, useIonViewDidEnter } from '@ionic/react';
import { contrastOutline, eyeOffOutline, imagesOutline, languageOutline, notificationsOutline, refreshOutline, sunnyOutline } from 'ionicons/icons';
import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Busy } from '@/components/Busy';
import { PageHeader } from '@/components/PageHeader';
import { useDataRefresh } from '@/components/Refresh';
import { SavedPhotos } from '@/components/SavedPhotos';
import { checkedLabel } from '@/data/refresh';
import { PHOTO_MODES, type PhotoMode } from '@/data/photos/policy';
import { takePhotoChooser } from '@/state/photoChooser';
import { THEMES, type Theme } from '@/state/settings';
import { useApp } from '@/state/AppContext';

/**
 * A-196 (3) (frame 29): «Налаштування» - THE controls that stood at the bottom of «Ще» until 1.0.20, MOVED here (same test ids, same
 * behaviour): Мова (row -> the language screen, the current language's own name at the end), Тема (in place, A-16), Екран не гасне (A-309),
 * Сповіщення (row),
 * Автозавантаження фото (A-20) + «Очистити збережені фото» (A-111), Режим інкогніто (A-96 W-7), Оновити дані (A-52).
 */
export function SettingsPage() {
  const { t, lang, refreshing, lastCheck, exportVersion, settings, setSettings } = useApp();
  // A-52: the last check under «Оновити дані», the directory's own date (D9: «Дані від 31.10.2026 19:36») under it in small text
  const dataDate = exportVersion ? new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(exportVersion)) : null;
  const navigate = useNavigate();
  // A-20: a photo placeholder links here (A-196 (3): «Налаштування», no longer «Ще»): the choice opens at once - cloud_40 (A2): ONCE per
  // that entry (a one-shot intent consumed here, never in the URL), so Back from the language / notifications screens never opens it again
  const photosSel = useRef<HTMLIonSelectElement>(null);
  useIonViewDidEnter(() => { if (takePhotoChooser()) window.setTimeout(() => void photosSel.current?.open(), 300); });
  const doRefresh = useDataRefresh(); // A-52: the same full refresh as the Home screen's
  return (
    <IonPage>
      <PageHeader title={t('more.settings')} />
      <IonContent>
        <IonList data-testid="settings-list">
          <IonItem button onClick={() => navigate('/more/language')} data-testid="more-language">
            <IonIcon slot="start" icon={languageOutline} aria-hidden="true" />
            <IonLabel>{t('more.language')}</IonLabel>
            <IonNote slot="end" className="settings__value" data-testid="settings-lang">{t(`language.${lang}`)}</IonNote>
          </IonItem>
          {/* A-16: the theme in place (three choices fit one row; a page of its own would stand two-thirds empty) — applied at once */}
          <IonItem data-testid="more-theme">
            <IonIcon slot="start" icon={contrastOutline} aria-hidden="true" />
            <div className="more__theme-box">
            <div className="more__theme-label">{t('theme.title')}</div>
            <IonSegment value={settings.theme} onIonChange={(e) => void setSettings({ theme: e.detail.value as Theme })} className="more__theme" aria-label={t('theme.title')}>
              {THEMES.map((v) => <IonSegmentButton key={v} value={v} data-testid={`theme-${v}`}><IonLabel>{t(`theme.${v}`)}</IonLabel></IonSegmentButton>)}
            </IonSegment>
            </div>
          </IonItem>
          {/* A-309: «Екран не гасне» - the same choice as in the reader's panel */}
          <IonItem data-testid="more-awake">
            <IonIcon slot="start" icon={sunnyOutline} aria-hidden="true" />
            <IonToggle checked={settings.awake} onIonChange={(e) => void setSettings({ awake: e.detail.checked })} data-testid="awake-toggle" data-on={settings.awake ? '1' : '0'}>
              <IonLabel className="ion-text-wrap">{t('scripture.awake')}<p>{t('settings.awake_hint')}</p></IonLabel>
            </IonToggle>
          </IonItem>
          <IonItem button onClick={() => navigate('/more/notifications')} data-testid="more-notifications">
            <IonIcon slot="start" icon={notificationsOutline} aria-hidden="true" />
            <IonLabel className="ion-text-wrap">{t('more.notifications')}<p>{t('more.notifications_sub')}</p></IonLabel>
          </IonItem>
          {/* A-20: «Автозавантаження фото» in place (one select; the hint says what «Wi-Fi» means) */}
          <IonItem lines="none" data-testid="more-photos">
            <IonIcon slot="start" icon={imagesOutline} aria-hidden="true" />
            <IonSelect ref={photosSel} value={settings.photos} interface="alert" cancelText={t('common.cancel')} onIonChange={(e) => void setSettings({ photos: e.detail.value as PhotoMode })}
              label={t('photos.title')} labelPlacement="stacked" interfaceOptions={{ header: t('photos.title'), message: t('photos.hint'), cssClass: 'inok-dialog' }} data-testid="photos-mode">
              {PHOTO_MODES.map((m) => <IonSelectOption key={m} value={m}>{t(`photos.mode_${m}`)}</IonSelectOption>)}
            </IonSelect>
          </IonItem>
          {/* A-111: «Очистити збережені фото» inside the same block, under the choice (the line under the select is this row's) */}
          <SavedPhotos />
          {/* A-96 W-7 (replaces A-36): «Режим інкогніто» — OFF at first (collection as before); ON stops it at once and is remembered */}
          <IonItem data-testid="more-incognito">
            <IonIcon slot="start" icon={eyeOffOutline} aria-hidden="true" />
            <IonToggle checked={settings.incognito} onIonChange={(e) => void setSettings({ incognito: e.detail.checked })} data-testid="incognito-toggle" data-on={settings.incognito ? '1' : '0'}>
              <IonLabel className="ion-text-wrap">{t('more.incognito')}<p>{t('more.incognito_hint')}</p></IonLabel>
            </IonToggle>
          </IonItem>
          <IonItem button detail={false} onClick={() => void doRefresh()} disabled={refreshing} data-testid="more-update">
            <IonIcon slot="start" icon={refreshOutline} aria-hidden="true" />
            <IonLabel className="ion-text-wrap">
              {t('more.update')}
              {lastCheck && <p data-testid="more-checked">{checkedLabel(t, lang, lastCheck)}</p>}
              <p className="more__dir-date" data-testid="data-date">{dataDate ? t('more.data_from', { date: dataDate }) : t('about.data_none')}</p>
            </IonLabel>
            {refreshing && <Busy slot="end" />}
          </IonItem>
        </IonList>
      </IonContent>
    </IonPage>
  );
}
