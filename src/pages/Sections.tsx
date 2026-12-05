import { IonContent, IonIcon, IonPage } from '@ionic/react';
import { chevronForward, documentTextOutline, mapOutline, pricetagOutline } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { EPARCHIES_PATH } from '@/app/nav';
import { CHRONICLE_PATH } from '@/app/linkRoute';
import { listEparchies } from '@/data/repo/eparchies';
import { chronicleSummary, fetchIndex, keptIndex, TAGS_NEW_BADGE } from '@/data/repo/tagIndex';
import type { ChronicleSummary } from '@/data/api/types';
import { tCount } from '@/i18n';
import { useApp } from '@/state/AppContext';

/** R-77: THE routes of the «Теги» picker and result (the «Ще» stack) */
export const TAGS_PATH = '/more/tags';
export const TAGS_LIST_PATH = '/more/tags/list';

/**
 * A-193 (1) (frame 21): «Інші розділи» - three cards (icon in a tinted square, name, one line, a live number, chevron), each ONE link:
 * «Єпархії УПЦ» (the eparchies in the DB), «Літопис випробувань» (`chronicle/summary`, R-72, kept), «Теги» with «НОВЕ» (the tag index's
 * length; only with `features.tags_multi`). Offline: the last numbers received; none = no number line.
 */
export function SectionsPage() {
  const { t, lang, db, config, exportVersion } = useApp();
  const navigate = useNavigate();
  const tagsOn = config?.features.tags_multi === true;
  const [eparchies, setEparchies] = useState<number | null>(null);
  const [chron, setChron] = useState<ChronicleSummary | null>(null);
  const [topics, setTopics] = useState<number | null>(null);
  useEffect(() => { let on = true; void listEparchies(db, lang).then((r) => on && setEparchies(r.length || null)); return () => { on = false; }; }, [db, lang, exportVersion]);
  useEffect(() => {
    let on = true;
    void chronicleSummary(db, lang, false).then((s) => on && s && setChron(s)); // the kept one at once, then the server's
    void chronicleSummary(db, lang).then((s) => on && s && setChron(s));
    return () => { on = false; };
  }, [db, lang]);
  useEffect(() => {
    if (!tagsOn) return undefined;
    let on = true;
    void keptIndex(db, lang, false).then((k) => on && k && setTopics(k.length));
    fetchIndex(db, lang, false).then((k) => on && setTopics(k.length), () => undefined);
    return () => { on = false; };
  }, [db, lang, tagsOn]);
  const cards = [
    { k: 'eparchies', icon: mapOutline, to: EPARCHIES_PATH, name: t('more.eparchies'), text: t('sections.eparchies_text'),
      n: eparchies != null ? tCount(t, lang, 'sections.eparchies_n', eparchies) : null },
    { k: 'chronicle', icon: documentTextOutline, to: CHRONICLE_PATH, name: t('more.chronicle'), text: t('sections.chronicle_text'),
      n: chron ? tCount(t, lang, 'sections.chronicle_n', chron.count).replace('{year}', String(chron.year)) : null },
    ...(tagsOn ? [{ k: 'tags', icon: pricetagOutline, to: TAGS_PATH, name: t('tags.title'), text: t('sections.tags_text'), badge: TAGS_NEW_BADGE ? t('sections.new') : null,
      n: topics != null ? tCount(t, lang, 'sections.tags_n', topics) : null }] : []),
  ] as { k: string; icon: string; to: string; name: string; text: string; badge?: string | null; n: string | null }[];
  return (
    <IonPage>
      <PageHeader title={t('more.sections')} />
      <IonContent className="sections">
        <div className="sections__list" data-testid="sections">
          {cards.map((c) => (
            <button key={c.k} type="button" className={`section-card${c.badge ? ' section-card--new' : ''}`} onClick={() => navigate(c.to)} data-testid={`section-${c.k}`}>
              {/* named by its OWN visible words (axe label-in-name); the pauses for the ear only */}
              <span className="section-card__icon"><IonIcon icon={c.icon} aria-hidden="true" /></span>
              <span className="section-card__body">
                <span className="section-card__name">{c.name}{c.badge && <><span className="sr-only">, </span><span className="section-card__badge" data-testid="section-new">{c.badge}</span></>}</span>
                <span className="sr-only">. </span><span className="section-card__text">{c.text}</span>
                {c.n && <><span className="sr-only">. </span><span className="section-card__n" data-testid={`section-${c.k}-n`}>{c.n}</span></>}
              </span>
              <IonIcon className="section-card__end" icon={chevronForward} aria-hidden="true" />
            </button>
          ))}
        </div>
      </IonContent>
    </IonPage>
  );
}
