import { IonIcon, IonInput } from '@ionic/react';
import { trashOutline } from 'ionicons/icons';
import type { ReactNode } from 'react';
import { COLORS, freeColor, inRule, SCOPES, type Bookmark, type Place, type Scope } from '@/data/bible/bookmarks';
import { Ribbon } from '@/components/bible/Ribbon';
import { useApp } from '@/state/AppContext';

/**
 * cloud_52 T1 / T2 (A-270 (5), A-271): THE form of a bookmark - new and edit, «Мої закладки» and the reader's sheet: the name, how much to
 * read a day, the ribbon's colour; edit: + «Видалити закладку». It is the BODY of a FormSheet (whose «Готово» saves, `draftRow`).
 */
export interface Draft { was: Bookmark | null; scope: Scope | null; name: string; portion: number; color: number }
export const editDraft = (b: Bookmark): Draft => ({ was: b, scope: b.scope, name: b.name, portion: b.portion, color: b.color });
export const newDraft = (all: Bookmark[], scopes: Scope[]): Draft => ({ was: null, scope: scopes[0] ?? null, name: '', portion: 0, color: freeColor(all) });
export const freeScopes = (all: Bookmark[]): Scope[] => SCOPES.filter((s) => !all.some((b) => b.scope === s));

/** the row to write; null = the name is empty (nothing is saved, the form stays) */
export function draftRow(d: Draft, place: Place, all: Bookmark[], word: (s: Scope) => string, now: number): Bookmark | null {
  const name = (d.was || !d.scope ? d.name.trim() : word(d.scope)).slice(0, 40);
  if (!name) return null;
  if (d.was) return { ...d.was, name, color: d.color, ...(inRule(all, d.was.id) ? {} : { portion: d.portion, rule: null }) };
  return { id: Math.max(now, ...all.map((b) => b.id + 1)), name, color: d.color, scope: d.scope, code: place.code, ch: place.ch, v: place.v, created: now, moved: now,
    prev: null, day: null, from: null, portion: d.portion, rule: null };
}

function Chip({ on, label, onTap, testId }: { on: boolean; label: string; onTap(): void; testId: string }) {
  return <button type="button" role="radio" aria-checked={on} className={`rpanel__pill${on ? ' rpanel__pill--on' : ''}`} onClick={onTap} data-testid={testId}>{label}</button>;
}

export function BookmarkForm({ d, set, scopes, all, start, onDelete }: { d: Draft; set: (d: Draft) => void; /** the names a new one may take */ scopes: Scope[]; all: Bookmark[];
  /** the line «Почнеться з …» of a bookmark made away from the text */ start?: ReactNode; onDelete?: (b: Bookmark) => void }) {
  const { t } = useApp();
  const ruled = !!d.was && inRule(all, d.was.id);
  return (
    <>
      <span className="rpanel__label" id="bm-l-name">{t('bookmarks.name')}</span>
      {!d.was && (
        <div className="rpanel__choices" role="radiogroup" aria-labelledby="bm-l-name">
          {scopes.map((s) => <Chip key={s} on={d.scope === s} label={t(`bookmarks.name_${s}`)} onTap={() => set({ ...d, scope: s })} testId={`bm-name-${s}`} />)}
          <Chip on={!d.scope} label={t('bookmarks.name_own')} onTap={() => set({ ...d, scope: null })} testId="bm-name-own" />
        </div>
      )}
      {(d.was || !d.scope) && <IonInput fill="outline" maxlength={40} value={d.name} aria-label={t('bookmarks.name')} onIonInput={(e) => set({ ...d, name: String(e.detail.value ?? '') })}
        className="bm-own" data-testid="bm-own" />}
      {start}
      <span className="rpanel__label bm-lab" id="bm-l-por">{t('bookmarks.portion')}</span>
      {ruled ? <p className="bm-sub" data-testid="bm-rule-sets">{t('bookmarks.rule_sets')}</p> : (
        <div className="rpanel__choices" role="radiogroup" aria-labelledby="bm-l-por">
          {[0, 1, 2, 3].map((n) => <Chip key={n} on={d.portion === n} label={t(`bookmarks.portion_${n}`)} onTap={() => set({ ...d, portion: n })} testId={`bm-por-${n}`} />)}
        </div>
      )}
      <span className="rpanel__label bm-lab" id="bm-l-col">{t('bookmarks.color')}</span>
      <div className="bm-cols" role="radiogroup" aria-labelledby="bm-l-col">
        {COLORS.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={d.color === n} aria-label={t(`bookmarks.color_${n}`)} className={`bm-col${d.color === n ? ' bm-col--on' : ''}`}
            onClick={() => set({ ...d, color: n })} data-testid={`bm-col-${n}`}><Ribbon c={n} s={28} /></button>
        ))}
      </div>
      {d.was && onDelete && <button type="button" className="bm-del" onClick={() => onDelete(d.was!)} data-testid="bm-delete"><IonIcon icon={trashOutline} aria-hidden="true" />{t('bookmarks.delete')}</button>}
    </>
  );
}
