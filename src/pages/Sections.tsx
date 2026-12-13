import { IonContent, IonIcon, IonPage } from '@ionic/react';
import { chevronForward } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { shownSections, type SectionKey } from '@/components/SectionsLink';
import { listEparchies } from '@/data/repo/eparchies';
import { fetchIndex, keptIndex } from '@/data/repo/tagIndex';
import { tCount } from '@/i18n';
import { useApp } from '@/state/AppContext';

/**
 * A-193 (1) + cloud_49 T3 (A-212 / A-217 (2)): «Інші розділи» - the cards of `shownSections` (icon in a tinted square, name, one line,
 * chevron), each ONE link. A live number only where it is the section's own size: the eparchies in the DB, the tag index's length.
 * No chronicle count and no «НОВЕ» (A-212). Offline: the last numbers received; none = no number line.
 */
export function SectionsPage() {
  const { t, lang, db, config, exportVersion } = useApp();
  const navigate = useNavigate();
  const tagsOn = config?.features.tags_multi === true;
  const [eparchies, setEparchies] = useState<number | null>(null);
  const [topics, setTopics] = useState<number | null>(null);
  useEffect(() => { let on = true; void listEparchies(db, lang).then((r) => on && setEparchies(r.length || null)); return () => { on = false; }; }, [db, lang, exportVersion]);
  useEffect(() => {
    if (!tagsOn) return undefined;
    let on = true;
    void keptIndex(db, lang, false).then((k) => on && k && setTopics(k.length));
    fetchIndex(db, lang, false).then((k) => on && setTopics(k.length), () => undefined);
    return () => { on = false; };
  }, [db, lang, tagsOn]);
  const counts: Partial<Record<SectionKey, string | null>> = {
    eparchies: eparchies != null ? tCount(t, lang, 'sections.eparchies_n', eparchies) : null,
    tags: topics != null ? tCount(t, lang, 'sections.tags_n', topics) : null,
  };
  return (
    <IonPage>
      <PageHeader title={t('more.sections')} />
      <IonContent className="sections">
        <div className="sections__list" data-testid="sections">
          {shownSections(t, config).map((c) => {
            const n = counts[c.k];
            return (
              <button key={c.k} type="button" className="section-card" onClick={() => navigate(c.to)} data-testid={`section-${c.k}`}>
                {/* named by its OWN visible words (axe label-in-name); the pauses for the ear only */}
                <span className="section-card__icon"><IonIcon icon={c.icon} aria-hidden="true" /></span>
                <span className="section-card__body">
                  <span className="section-card__name">{c.name}</span>
                  <span className="sr-only">. </span><span className="section-card__text">{c.text}</span>
                  {n && <><span className="sr-only">. </span><span className="section-card__n" data-testid={`section-${c.k}-n`}>{n}</span></>}
                </span>
                <IonIcon className="section-card__end" icon={chevronForward} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </IonContent>
    </IonPage>
  );
}
