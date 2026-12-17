import { IonButton } from '@ionic/react';
import { useId, useMemo, useState } from 'react';
import { FormSheet } from './FormSheet';
import type { PlaceFacet } from '@/data/repo/chronicle';
import { getEparchy, eparchyTitle } from '@/data/repo/eparchies';
import { listByCodes } from '@/data/repo/monasteries';
import { field } from '@/data/repo/types';
import { normalize } from '@/data/search/normalize';
import { useApp } from '@/state/AppContext';

/** a place of a facet with its name in the interface language (the DB's eparchy / house by the facet's `code`) */
export interface Place { id: number; code: number; count: number; name: string }
/** THE names of a facet list (R-72 / R-73: `code` = the export's eparchy id / monastery code; `id` = what the request sends) */
export async function namedPlaces(db: Parameters<typeof getEparchy>[0], lang: Parameters<typeof field>[2], dict: Record<string, string>, kind: 'eparchy' | 'monastery', f: PlaceFacet[]): Promise<Place[]> {
  if (kind === 'monastery') {
    const rows = await listByCodes(db, f.map((x) => x.code));
    const by = new Map(rows.map((r) => [r.code, field(r, 'name', lang)]));
    return f.flatMap((x) => (by.has(x.code) ? [{ ...x, name: by.get(x.code)! }] : []));
  }
  const out: Place[] = [];
  for (const x of f) { const e = await getEparchy(db, x.code); if (e) out.push({ ...x, name: eparchyTitle(e, lang, dict) }); }
  return out;
}

/**
 * cloud_47 (T10 + T11, board 09): THE place sheet - «Єпархія» / «Обитель» of «Літопис випробувань» AND of «Новини» (ONE component): a search
 * field, «Усі» (no filter), every value that gives a result with its count (most first - the site's order); a tap = the choice, the sheet
 * closes. The counts are the server's (under the OTHER place filter).
 */
export function PlaceSheet({ open, title, places, value, onPick, onClose, testId }: {
  open: boolean; title: string; places: Place[]; value: number | null; onPick: (id: number | null) => void; onClose: () => void; testId: string;
}) {
  const { t } = useApp();
  return (
    <FormSheet open={open} onClose={onClose} title={title} testId={testId} done={t('common.close')}>
      {open && <PlaceList places={places} value={value} onPick={onPick} testId={testId} />}
    </FormSheet>
  );
}
function PlaceList({ places, value, onPick, testId }: { places: Place[]; value: number | null; onPick: (id: number | null) => void; testId: string }) {
  const { t } = useApp();
  const id = useId();
  const [q, setQ] = useState('');
  const shown = useMemo(() => { const n = normalize(q).trim(); return n ? places.filter((p) => normalize(p.name).includes(n)) : places; }, [q, places]);
  return (
    <>
      <label htmlFor={`${id}-q`} className="sr-only">{t('chron.search')}</label>
      <input id={`${id}-q`} className="form-sheet__field" type="search" placeholder={t('chron.search')} value={q} onChange={(e) => setQ(e.target.value)} data-testid={`${testId}-search`} />
      <ul className="place-list" role="listbox" aria-label={t('chron.search')}>
        <li><button type="button" role="option" aria-selected={value == null} className={`place-list__row${value == null ? ' place-list__row--on' : ''}`} onClick={() => onPick(null)} data-testid={`${testId}-all`}>
          <span>{t('common.all')}</span></button></li>
        {shown.map((p) => (
          <li key={p.id}><button type="button" role="option" aria-selected={value === p.id} className={`place-list__row${value === p.id ? ' place-list__row--on' : ''}`} onClick={() => onPick(p.id)} data-testid={`${testId}-${p.id}`}>
            <span>{p.name}</span><span className="place-list__n">{p.count}</span></button></li>
        ))}
      </ul>
      <div className="form-sheet__actions"><IonButton fill="outline" expand="block" onClick={() => onPick(value)} data-testid={`${testId}-close`}>{t('common.close')}</IonButton></div>
    </>
  );
}
