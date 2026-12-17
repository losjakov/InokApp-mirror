import { IonContent, IonIcon, IonItem, IonLabel, IonList, IonPage } from '@ionic/react';
import { BOOKMARKS_PATH, useBookmarks } from '@/state/bookmarks';
import { FEATURES_1024 } from '@/app/features1024';
import { bookmarkOutline, chatboxEllipsesOutline, checkmarkCircleOutline, heartOutline, informationCircleOutline, openOutline, peopleOutline, settingsOutline, starOutline } from 'ionicons/icons';
import { Fragment } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { SECTIONS_ICON, SECTIONS_PATH, sectionsWords } from '@/components/SectionsLink';
import { openLink } from '@/native/intents';
import { SETTINGS_PATH } from '@/app/nav';
import { useApp } from '@/state/AppContext';
import { QUOTES_PATH, useQuotes } from '@/state/quotes';
import { tCount } from '@/i18n';

type Row = { k: string; icon: string; to?: string; ext?: string; title?: string; sub?: string };

/**
 * A-196 (frame 28, replaces A-190's order): «Ще» = «Інші розділи» first, then three groups under level-2 headings - «Моє» (Обрані, Я тут
 * був, Мої цитати), «Налаштування» (ONE row -> its own screen), «Про нас» (Про Комісію, Про застосунок, Підтримати ↗). No «Головна» (the logo of every
 * screen and Back go home); «Єпархії» / «Літопис» live in «Інші розділи», «Мова» / «Сповіщення» / the theme / photos / incognito / update in
 * «Налаштування» (moved, not copied - src/pages/Settings.tsx).
 */
export function MorePage() {
  const { t, lang, config } = useApp();
  const navigate = useNavigate();
  const sec = sectionsWords(t, config);
  const { quotes } = useQuotes();
  const { all: bms } = useBookmarks();
  const groups: { head: string | null; rows: Row[] }[] = [
    { head: null, rows: [{ k: 'sections', icon: SECTIONS_ICON, to: SECTIONS_PATH, title: sec.title, sub: sec.sub }] },
    { head: 'more.group_mine', rows: [{ k: 'favourites', icon: starOutline, to: '/more/favourites' }, { k: 'visited', icon: checkmarkCircleOutline, to: '/more/visited' },
      // cloud_49 T20 (A-233): «Мої цитати» third, with its count
      // cloud_51 T10 (A-264 (9)): «Мої закладки» between «Я тут був» and «Мої цитати», with its count
      ...(FEATURES_1024.bookmarks ? [{ k: 'bookmarks', icon: bookmarkOutline, to: BOOKMARKS_PATH, title: t('bookmarks.title'), sub: bms.length ? tCount(t, lang, 'bookmarks.count', bms.length) : undefined }] : []),
      { k: 'quotes', icon: chatboxEllipsesOutline, to: QUOTES_PATH, sub: quotes.length ? tCount(t, lang, 'quotes.count', quotes.length) : undefined }] },
    { head: 'more.settings', rows: [{ k: 'settings', icon: settingsOutline, to: SETTINGS_PATH, sub: t('more.settings_sub') }] },
    { head: 'more.group_about', rows: [
      { k: 'commission', icon: peopleOutline, to: '/more/commission' },
      { k: 'about', icon: informationCircleOutline, to: '/more/about' },
      ...(config?.donate_url ? [{ k: 'donate', icon: heartOutline, ext: config.donate_url }] : []), // A-8: URL from config only
    ] },
  ];
  return (
    <IonPage>
      <PageHeader title={t('more.title')} />
      <IonContent>
        {/* one list per group under its level-2 heading (a heading inside a list breaks the list's roles - axe aria-required-children) */}
        <div data-testid="more-list">
          {groups.map((g, i) => (
            <Fragment key={i}>
              {g.head && <h2 className="more__group" data-testid={`more-head-${g.head.slice(5)}`}>{t(g.head)}</h2>}
              <IonList>
                {g.rows.map((r) => (
                  <IonItem key={r.k} button detail={!r.ext} onClick={() => (r.ext ? openLink(r.ext, lang) : navigate(r.to!))} data-testid={`more-${r.k}`}>
                    <IonIcon slot="start" icon={r.icon} aria-hidden="true" />
                    <IonLabel className="ion-text-wrap">{r.title ?? t(`more.${r.k}`)}{r.sub && <p>{r.sub}</p>}</IonLabel>
                    {r.ext && <IonIcon slot="end" icon={openOutline} className="more__ext" aria-hidden="true" />}
                  </IonItem>
                ))}
              </IonList>
            </Fragment>
          ))}
        </div>
      </IonContent>
    </IonPage>
  );
}
