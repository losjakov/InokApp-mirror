import { UpdateOffer } from '@/components/UpdateOffer';
import { BookmarksProvider, BOOKMARKS_PATH } from '@/state/bookmarks';
import { BookmarksPage } from '@/pages/Bookmarks';
import { overlayOpen } from '@/components/overlays';
import { maybeAskReview, noteStart } from '@/state/reviewAsk';
import { requestStoreReview } from '@/native/inAppReview';
import { checkUpdate } from '@/native/play';
import { isIos } from '@/native/platform';
import { online } from '@/native/network';
import { DoorGate } from '@/components/Door';
import { NetHost } from '@/components/NetNotice';
import { IonApp, IonContent, IonIcon, IonLabel, IonPage, IonRouterOutlet, IonTabBar, IonTabs } from '@ionic/react';
import { Busy } from '@/components/Busy';
import { IonReactRouter } from '@ionic/react-router';
import { Navigate, Route, useLocation, useNavigate } from 'react-router-dom';
import { bookOutline, ellipsisHorizontalOutline, newspaperOutline, videocamOutline } from 'ionicons/icons';
import { churchOutline } from '@/components/icons';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useFitTabLabels } from './tabLabels';
import { routeForPush } from '@/data/live/pushRoute';
import { BibleBookPage, BiblePage } from '@/pages/Bible';
import { BibleChapterPage } from '@/pages/BibleChapter';
import { BIBLE_PATH, CALENDAR_PATH, EPARCHIES_PATH, MAP_PATH, SETTINGS_PATH, TabButton, useHardwareBack } from './nav';
import { ledByLink, StartRoute, useAppLinks } from './links';
import { PageHeader } from '@/components/PageHeader';
import { RouteGuard } from './RouteGuard';
import { streamsPlay } from './streamsPlay';
import { openVideo } from '@/native/intents';
import { logScreen, screenName, setAnalytics } from '@/native/analytics';
import { AppProvider, useApp } from '@/state/AppContext';
import { HomePage } from '@/pages/Home';
import { MonasteriesPage } from '@/pages/Monasteries';

import { StreamsPage } from '@/pages/Streams';
import { MorePage } from '@/pages/More';
import { FavouritesPage, UnfinishedPage, VisitedPage } from '@/pages/Favourites';
import { ReadingProvider } from '@/state/reading';
import { ReadAloudProvider } from '@/state/readAloud';
import { ReadAloudBar } from '@/components/ReadAloud';
import { RemindersProvider } from '@/state/reminders';
import { WidgetsHost } from '@/components/WidgetsHost';
import { SpotlightHost } from '@/components/SpotlightHost';
import { onReminderTap } from '@/native/reminders';
import { channelUrl } from '@/data/live/streams';
import { UNFINISHED_PATH } from '@/components/ContinueReading';
import { LanguagePage } from '@/pages/Language';
import { NotificationsPage } from '@/pages/Notifications';
import { CommissionPage } from '@/pages/Commission';
import { CONTACTS_PATH } from '@/app/linkRoute';
import { SettingsPage } from '@/pages/Settings';
import { SectionsPage } from '@/pages/Sections';
import { CalendarPage } from '@/pages/Calendar';
import { TagsPage, TagsResultPage } from '@/pages/Tags';
import { SECTIONS_PATH, TAGS_LIST_PATH, TAGS_PATH } from '@/components/SectionsLink';
import { EparchiesPage } from '@/pages/Eparchies';
import { AboutPage } from '@/pages/About';
import { TagPage } from '@/pages/TagPage';
import { ChroniclePage } from '@/pages/Chronicle';
import { ArticlesPage } from '@/pages/Articles';
import { QuotesPage } from '@/pages/Quotes';
import { QuoteHost, QuotesProvider, QUOTES_PATH } from '@/state/quotes';

// MapLibre (~800 kB) loads only when the map opens
const MapPage = lazy(() => import('@/pages/Map').then((m) => ({ default: m.MapPage })));

/** A-36: the switch applied at every start and change; then one screen name per page opened (the route only). A LEAF component:
 *  its state never re-renders the tabs' tree (inside Tabs it re-rendered IonTabs right after the first home → D22 blank on API 34). */
function ScreenAnalytics(): null {
  const { settings } = useApp();
  const { pathname, search } = useLocation();
  const on = !settings.incognito; // A-96 W-7: incognito ON = no collection
  const [applied, setApplied] = useState<boolean | null>(null);
  useEffect(() => { let live = true; void setAnalytics(on).then(() => live && setApplied(on)); return () => { live = false; }; }, [on]);
  useEffect(() => { if (applied) logScreen(screenName(pathname, search)); }, [applied, pathname, search]);
  return null;
}

/** cloud_41 (A-133 C2): back on «Головна» from another screen = the one moment the store's rating window may be asked (src/state/reviewAsk.ts).
 *  A LEAF inside the tabs: the first-run screen and the reserve door never mount it. */
function ReviewAsk(): null {
  const { pathname } = useLocation();
  const prev = useRef<string | null>(null);
  useEffect(() => { void noteStart(); }, []);
  useEffect(() => {
    const was = prev.current;
    prev.current = pathname;
    if (pathname !== '/home' || was == null || was === '/home') return;
    void (async () => {
      const play = isIos() ? null : (await checkUpdate()).state;
      const fromStore = isIos() || play === 'available' || play === 'none'; // Android: Play knows this install
      await maybeAskReview({ backOnHome: true, overlay: overlayOpen(), door: false, firstRun: false, online: await online(), fromStore }, requestStoreReview);
    })();
  }, [pathname]);
  return null;
}

function Tabs() {
  const { t, liveChannelIds, pushTap, clearPushTap, live } = useApp();
  const navigate = useNavigate();
  useFitTabLabels([t]); // NOTE 3 (cloud_38): the five labels whole at any width and text size
  useHardwareBack();
  useAppLinks(); // A-76: an inok.info article / card link from Telegram, mail… opens here (a cold start's: StartRoute, A-78 1)
  // a tapped notification (contract §4): stream → «Трансляції» + the stream on top (A-161 (3), THE rule of streamsPlay); article → the article
  useEffect(() => {
    if (!pushTap) return;
    const r = routeForPush(pushTap, live?.status);
    ledByLink();
    clearPushTap();
    if (r?.kind === 'streams-play') streamsPlay((p) => navigate(p), r.video); else if (r?.kind === 'navigate') navigate(r.to);
  }, [pushTap, clearPushTap, navigate, live]);
  // T8: a tapped reminder -> «Трансляції»; the stream itself when it is live by then (the row's own action, A-37)
  const liveRef = useRef(live);
  useEffect(() => { liveRef.current = live; }, [live]);
  useEffect(() => onReminderTap((x) => {
    ledByLink();
    navigate('/streams');
    const st = liveRef.current?.status;
    if (x.channel_id != null && st?.live.some((l) => l.channel_id === x.channel_id)) void openVideo(channelUrl({ id: x.channel_id, youtube_url: '' }, st));
  }), [navigate]);
  return (
    <>
    <UpdateOffer />
    <ReviewAsk />
    <NetHost />
    <QuoteHost />{/* cloud_49 T19: the system selection menu's «В цитати» */}
    <WidgetsHost />
    <SpotlightHost />
    <ReadAloudBar />{/* cloud_49 T15: THE player, above the tab bar (fixed) */}
    <IonTabs>
      <IonRouterOutlet>
        <Route path="/home" element={<RouteGuard><HomePage /></RouteGuard>} />
        <Route path="/monasteries/:code?" element={<RouteGuard><MonasteriesPage /></RouteGuard>} />
        <Route path={MAP_PATH} element={<RouteGuard><MapRoute /></RouteGuard>} />
        <Route path="/streams" element={<RouteGuard><StreamsPage /></RouteGuard>} />
        <Route path="/more" element={<RouteGuard><MorePage /></RouteGuard>} />
        <Route path="/articles" element={<RouteGuard><ArticlesPage /></RouteGuard>} />
        <Route path="/articles/tag/:id" element={<RouteGuard><TagPage /></RouteGuard>} />
        <Route path="/articles/chronicle" element={<RouteGuard><ChroniclePage /></RouteGuard>} />
        <Route path={UNFINISHED_PATH} element={<RouteGuard><UnfinishedPage /></RouteGuard>} />
        <Route path="/more/articles" element={<Navigate to="/articles" replace />} />
        <Route path="/more/favourites" element={<RouteGuard><FavouritesPage /></RouteGuard>} />
        <Route path="/more/visited" element={<RouteGuard><VisitedPage /></RouteGuard>} />
        <Route path={`${QUOTES_PATH}/:id?`} element={<RouteGuard><QuotesPage /></RouteGuard>} />
        <Route path={BOOKMARKS_PATH} element={<RouteGuard><BookmarksPage /></RouteGuard>} />
        <Route path="/more/language" element={<RouteGuard><LanguagePage /></RouteGuard>} />
        <Route path="/more/notifications" element={<RouteGuard><NotificationsPage /></RouteGuard>} />
        <Route path="/more/commission" element={<RouteGuard><CommissionPage /></RouteGuard>} />
        <Route path="/more/contacts" element={<Navigate to={CONTACTS_PATH} replace />} />
        <Route path={`${EPARCHIES_PATH}/:id?`} element={<RouteGuard><EparchiesPage /></RouteGuard>} />
        <Route path="/more/about" element={<RouteGuard><AboutPage /></RouteGuard>} />
        <Route path={SETTINGS_PATH} element={<RouteGuard><SettingsPage /></RouteGuard>} />
        <Route path={SECTIONS_PATH} element={<RouteGuard><SectionsPage /></RouteGuard>} />
        <Route path={`${CALENDAR_PATH}/:key?`} element={<RouteGuard><CalendarPage /></RouteGuard>} />
        <Route path={BIBLE_PATH} element={<RouteGuard><BiblePage /></RouteGuard>} />
        <Route path={`${BIBLE_PATH}/search`} element={<RouteGuard><BiblePage /></RouteGuard>} />
        <Route path={`${BIBLE_PATH}/:slug`} element={<RouteGuard><BibleBookPage /></RouteGuard>} />
        <Route path={`${BIBLE_PATH}/:slug/:ch`} element={<RouteGuard><BibleChapterPage /></RouteGuard>} />
        <Route path={TAGS_PATH} element={<RouteGuard><TagsPage /></RouteGuard>} />
        <Route path={TAGS_LIST_PATH} element={<RouteGuard><TagsResultPage /></RouteGuard>} />
        <Route path="/" element={<StartRoute />} />
        <Route path="*" element={<Navigate to="/home" replace />} />
      </IonRouterOutlet>
      <IonTabBar slot="bottom">
        <TabButton tab="articles">
          <IonIcon icon={newspaperOutline} aria-hidden="true" />
          <IonLabel>{t('tabs.articles')}</IonLabel>
        </TabButton>
        <TabButton tab="monasteries">
          <IonIcon icon={churchOutline} aria-hidden="true" />
          <IonLabel>{t('tabs.monasteries')}</IonLabel>
        </TabButton>
        <TabButton tab="streams">
          <IonIcon icon={videocamOutline} aria-hidden="true" />
          <IonLabel>{t('tabs.streams')}</IonLabel>
          {liveChannelIds.size > 0 && <span className="tab-live-dot" title={t('home.live_hint')} role="img" aria-label={t('home.live_hint')} data-testid="tab-live" />}
        </TabButton>
        <TabButton tab="scripture">
          <IonIcon icon={bookOutline} aria-hidden="true" />
          <IonLabel>{t('tabs.scripture')}</IonLabel>
        </TabButton>
        <TabButton tab="more">
          <IonIcon icon={ellipsisHorizontalOutline} aria-hidden="true" />
          <IonLabel>{t('tabs.more')}</IonLabel>
        </TabButton>
      </IonTabBar>
    </IonTabs>
    {/* A-88: a service starting / ending is said once, politely (the dot above is only seen) */}
    <div role="status" className="sr-only" data-testid="live-status">{liveChannelIds.size > 0 ? t('home.live_hint') : ''}</div>
    </>
  );
}

/** T7 (A-282): the map's own page stands BEFORE its lazy chunk (MapLibre) has come: a page that appears late, after the person already tapped a
 *  section of the bar, stayed drawn over that section (measured: a tab 50-200 ms after the first «Карта»; 1.0.24 had it from the tile too) */
function MapRoute() {
  const { t } = useApp();
  return <IonPage><Suspense fallback={<><PageHeader title={t('map.full')} /><IonContent><Splash /></IonContent></>}><MapPage /></Suspense></IonPage>;
}

const Splash = () => (
  <div className="first-run" data-testid="splash">
    <Busy name="crescent" />
  </div>
);

export function App() {
  return (
    <IonApp>
      <AppProvider fallback={<Splash />}>
        {/* A-132: the reserve door renders INSTEAD of the app (never over it) - a hard door leaves no router to reach behind it */}
        <DoorGate fallback={<Splash />}>
          <ReadingProvider>
          <ReadAloudProvider>
          <QuotesProvider>
          <BookmarksProvider>
          <RemindersProvider>
          <IonReactRouter>
            <IonRouterOutlet>
              <Route path="/*" element={<><ScreenAnalytics /><Tabs /></>} />
            </IonRouterOutlet>
          </IonReactRouter>
          </RemindersProvider>
          </BookmarksProvider>
          </QuotesProvider>
          </ReadAloudProvider>
          </ReadingProvider>
        </DoorGate>
      </AppProvider>
    </IonApp>
  );
}
