import { IonButton, IonList } from '@ionic/react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MonasteryRow } from './MonasteryRow';
import { listMonasteries } from '@/data/repo/monasteries';
import type { MonasteryListRow } from '@/data/repo/types';
import { askPlace, placeWords, usePlace, type Position } from '@/native/geolocation';
import { useApp } from '@/state/AppContext';
import { focusFirst } from '@/data/map/showRequest';

const PAGE = 30;

/**
 * A-182 (cloud_46): the «Карта» tab on a device whose WebGL cannot draw the map (no WebGL at all, or MapLibre's shaders failed - iPhone 7 /
 * iOS 15): ONE line saying so + the houses as the «Монастирі» rows (by distance when the location is granted or asked, else by name; an
 * eparchy's scope kept), a row opens the card (its «Маршрут» = the maps apps). `onRetry` (only after a GL failure, not without WebGL):
 * «Спробувати показати карту» - the flag cleared, the map tried once more.
 */
export function MapFallback({ pos, asked, eparchyId, onRetry, focus = null }: { pos: Position | null; asked: boolean; eparchyId: number | null; onRetry?: () => void;
  /** A-186 (4): «Показати на карті» here = the house first and highlighted */
  focus?: number | null }) {
  const { db, fts, t, lang } = useApp();
  const navigate = useNavigate();
  const [rows, setRows] = useState<MonasteryListRow[] | null>(null);
  const [shown, setShown] = useState(PAGE);
  // a location the person already granted is used quietly; never a permission prompt from here (the header's «near me» asks)
  useEffect(() => { void askPlace(false); }, []);
  const place = usePlace();
  const at = pos ?? (place.s === 'known' ? place.pos : null);
  const words = asked ? placeWords(place) : null;
  useEffect(() => {
    let on = true;
    void listMonasteries(db, fts, { lang, sort: at ? 'distance' : 'name', at, filters: eparchyId != null ? { eparchy_id: eparchyId } : {} })
      .then((r) => { if (on) setRows(r); });
    return () => { on = false; };
  }, [db, fts, lang, at, eparchyId]);
  const open = (code: number) => navigate(`/monasteries/${code}`);
  return (
    <div className="map-fallback" data-testid="map-fallback">
      <p className="map-fallback__note" role="note" data-testid="map-gl-note">{t('map.gl_failed')}</p>
      {onRetry && <IonButton fill="outline" size="small" className="map-fallback__retry" onClick={onRetry} data-testid="map-gl-retry">{t('map.gl_retry')}</IonButton>}
      <div role="status">{words && <p className="map-fallback__note" data-testid="map-place">{t(words)}</p>}</div>
      {rows && (
        <IonList data-testid="map-fallback-list">
          {focusFirst(rows, focus).slice(0, shown).map((r) => <MonasteryRow key={r.code} row={r} onSelect={open} onPage={open} selected={r.code === focus} />)}
        </IonList>
      )}
      {rows && rows.length > shown && (
        <IonButton fill="clear" expand="block" onClick={() => setShown((n) => n + PAGE)} data-testid="map-fallback-more">
          {t('common.more_n', { n: Math.min(PAGE, rows.length - shown) })}
        </IonButton>
      )}
    </div>
  );
}
