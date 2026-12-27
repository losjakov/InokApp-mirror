import { IonIcon } from '@ionic/react';
import { chevronForward, gitCompareOutline } from 'ionicons/icons';
import { useEffect, useRef, useState } from 'react';
import { Busy } from '@/components/Busy';
import { FormSheet } from '@/components/FormSheet';
import { useManifest } from '@/components/bible/useBible';
import { chapterOf, listOf } from '@/data/bible/store';
import { bookByCode, chOf, LANG_ATTR, partsLabel, partText, vkey, vOf } from '@/data/bible/refs';
import type { Parallels, Place, TextKey } from '@/data/bible/types';
import type { Db } from '@/data/db/types';
import { useApp } from '@/state/AppContext';

/** a verse's places: [in the other Gospels (the canons of Eusebius), close in meaning (OpenBible.info)] */
export type Groups = [Place[], Place[]];
/** A-290: shown whole up to so many verses, a longer place = its first two and « …» */
export const WHOLE = [10, 4] as const;
/** the way to the second group stands only when more than so many verses are shown before it (the site's rule, 890) */
export const JUMP_OVER = 10;

/** the places of the picked verses (their keys), each once */
export function parallelsOf(p: Parallels | null, code: string, verses: number[]): Groups {
  const out: Groups = [[], []];
  const seen = new Set<string>();
  for (const k of verses) p?.places[`${code}.${chOf(k)}.${vOf(k)}`]?.forEach((g, i) => g.forEach((x) => { const id = x.join('.'); if (!seen.has(id)) { seen.add(id); out[i].push(x); } }));
  return out;
}
/** a place with its words in one text: the verses that text really has (by their keys), `cut` = only the first two are shown */
export const OPENBIBLE = 'OpenBible.info (CC BY)'; // a name and a licence: not translated
export interface PlaceWords { p: Place; from: number; to: number; words: string; shown: number; cut: boolean }
/** the groups with their words; a place this text does not have is left out, never an empty row */
export async function placeWords(db: Db, k: TextKey, stress: boolean, gs: Groups): Promise<[PlaceWords[], PlaceWords[]]> {
  const one = async (p: Place, whole: number): Promise<PlaceWords | null> => {
    const vs: { key: number; s: string }[] = [];
    for (let c = p[1]; c <= p[3]; c++) {
      for (const v of (await chapterOf(db, k, p[0], c))?.verses ?? []) {
        const key = vkey(c, v.v);
        if (v.parts.length && key >= vkey(p[1], p[2]) && key <= vkey(p[3], p[4])) vs.push({ key, s: v.parts.map((x) => partText(x, k, stress)).join(' ') });
      }
    }
    const cut = vs.length > whole, show = cut ? vs.slice(0, 2) : vs;
    return vs.length ? { p, from: vs[0].key, to: vs[vs.length - 1].key, words: show.map((x) => x.s).join(' ') + (cut ? ' …' : ''), shown: show.length, cut } : null;
  };
  const [a, b] = await Promise.all(gs.map((g, i) => Promise.all(g.map((p) => one(p, WHOLE[i])))));
  const real = (x: PlaceWords | null): x is PlaceWords => !!x;
  return [a.filter(real), b.filter(real)];
}
/** the list of the parallel places, read at a calm moment once a chapter is on the screen (it is the app's own file: no network) */
export function useParallels(on: boolean): Parallels | null {
  const { db } = useApp();
  const [p, setP] = useState<Parallels | null>(null);
  useEffect(() => {
    if (!db || !on || p) return;
    let live = true;
    const h = window.setTimeout(() => { void listOf(db, 'parallels').then((x) => { if (live && x) setP(x.list); }, () => undefined); }, 500);
    return () => { live = false; window.clearTimeout(h); };
  }, [db, on, p]);
  return p;
}

/** the verse menu's own row under its head: «Паралельні місця: 4 ›» */
export function ParallelsRow({ n, onOpen }: { n: number; onOpen(): void }) {
  const { t } = useApp();
  return (
    <button type="button" className="par-row" onClick={onOpen} data-testid="qpick-par">
      <IonIcon icon={gitCompareOutline} aria-hidden="true" /><span>{t('par.row', { n })}</span><IonIcon icon={chevronForward} aria-hidden="true" />
    </button>
  );
}

export const partsOf = (from: number, to: number): [number, number, number, number] => [chOf(from), vOf(from), chOf(to), vOf(to)];
/**
 * A-287 / A-290: the sheet over the chapter - every place = its reference and its words in the text being read; a tap = its chapter with all its
 * verses lit, Back = this verse and this list where it was (`scroll`). «Близькі за змістом: N ↓» stands in the head that never scrolls.
 */
export function ParallelsSheet({ at, label, k, stress, scroll, onClose, go }: {
  at: Groups | null; label: string; k: TextKey; stress: boolean; scroll: number; onClose(): void; go(x: PlaceWords, scroll: number): void;
}) {
  const { t, lang, db } = useApp();
  const m = useManifest();
  const id = at ? JSON.stringify([k, stress, at]) : '';
  const [got, setGot] = useState<{ id: string; gs: [PlaceWords[], PlaceWords[]] } | null>(null);
  useEffect(() => {
    if (!db || !id) return;
    let on = true;
    const [k0, s0, gs] = JSON.parse(id) as [TextKey, boolean, Groups];
    void placeWords(db, k0, s0, gs).then((x) => { if (on) setGot({ id, gs: x }); }, () => { if (on) setGot({ id, gs: [[], []] }); });
    return () => { on = false; };
  }, [db, id]);
  const gs = got?.id === id ? got.gs : null;
  const box = useRef<HTMLDivElement>(null);
  const second = useRef<HTMLHeadingElement>(null);
  const scroller = () => box.current?.closest<HTMLElement>('.form-sheet__scroll') ?? null;
  useEffect(() => { // back from a place: the list where it was (the sheet is still being laid out: until it holds, 2 s at most)
    if (!gs || !scroll) return;
    let raf = 0; const until = Date.now() + 2000;
    const put = () => { const s = scroller(); if (s) s.scrollTop = scroll; if ((!s || Math.abs(s.scrollTop - scroll) > 1) && Date.now() < until) raf = requestAnimationFrame(put); };
    put();
    return () => cancelAnimationFrame(raf);
  }, [gs, scroll]);
  const both = !!gs && gs[0].length > 0 && gs[1].length > 0;
  const jump = both && gs[0].reduce((a, x) => a + x.shown, 0) > JUMP_OVER;
  const toSecond = () => {
    const s = scroller(), h = second.current;
    if (!s || !h) return;
    s.scrollTop += h.getBoundingClientRect().top - s.getBoundingClientRect().top;
    h.focus({ preventScroll: true });
  };
  const sources = [gs?.[0].length ? t('par.eusebius') : '', gs?.[1].length ? OPENBIBLE : ''].filter(Boolean).join('; ');
  const [word, arrow] = [t('par.jump', { n: gs?.[1].length ?? 0 }).replace(/\s*↓$/, ''), '\u00a0↓'];
  const ref = label.replace(/ /g, '\u00a0'), title = t('par.title', { ref }).replace(` ${ref}`, `\u00a0${ref}`); // «к Мф. 14:19» never apart
  const list = (xs: PlaceWords[]) => (
    <ul className="bs__list">
      {xs.map((x) => {
        const b = m ? bookByCode(m, x.p[0]) : undefined;
        return b && (
          <li key={x.p.join('.')}>
            <button type="button" className="bs__hit" onClick={() => go(x, scroller()?.scrollTop ?? 0)} data-testid={`par-${x.p.join('-')}`}>
              <span className="bs__ref">{partsLabel(b, lang, [partsOf(x.from, x.to)])}</span>
              <span className="bs__verse" lang={LANG_ATTR[k]}>{x.words}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
  return (
    <FormSheet open={!!at} onClose={onClose} title={title} testId="par" done={t('common.close')}
      under={jump && <button type="button" className="par-jump" onClick={toSecond} data-testid="par-jump">{word}<span aria-hidden="true">{arrow}</span></button>}>
      <div className="par" ref={box}>
        {!gs ? <Busy /> : (
          <>
            {both && <h3 className="par-h" data-testid="par-gospels">{t('par.gospels')}</h3>}
            {gs[0].length > 0 && list(gs[0])}
            {both && <h3 className="par-h" tabIndex={-1} ref={second} data-testid="par-sense">{t('par.sense')}</h3>}
            {gs[1].length > 0 && list(gs[1])}
            <p className="par-src" data-testid="par-source">{t('par.source', { list: sources })}</p>
          </>
        )}
      </div>
    </FormSheet>
  );
}
