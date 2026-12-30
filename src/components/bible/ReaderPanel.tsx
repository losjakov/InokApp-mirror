import { IonButton, IonToggle } from '@ionic/react';
import { OPENBIBLE } from '@/components/bible/Parallels';
import { useId, type ReactNode } from 'react';
import { FormSheet } from '@/components/FormSheet';
import { useManifest } from './useBible';
import { editionOf, LANG_ATTR, partText } from '@/data/bible/refs';
import type { Verse } from '@/data/bible/types';
import { GROUNDS, keyOf, OFFERED, READER_SIZES, type OfferedText, type ReaderSettings } from '@/state/readerSettings';
import { useApp } from '@/state/AppContext';

/** a row of mutually exclusive choices (the site's pill buttons): role radiogroup, the chosen one aria-checked */
function Choice<V extends string>({ label, value, items, onPick, testId }: { label: string; value: V; items: { v: V; name: string; lang?: string }[]; onPick: (v: V) => void; testId: string }) {
  const id = useId();
  return (
    <div className="rpanel__row">
      <span className="rpanel__label" id={id}>{label}</span>
      <div className="rpanel__choices" role="radiogroup" aria-labelledby={id} data-testid={testId}>
        {items.map((i) => (
          <button key={i.v} type="button" role="radio" aria-checked={i.v === value} lang={i.lang} className={`rpanel__pill${i.v === value ? ' rpanel__pill--on' : ''}`}
            onClick={() => onPick(i.v)} data-testid={`${testId}-${i.v}`}>{i.name}</button>
        ))}
      </div>
    </div>
  );
}

const Toggle = ({ on, set, children, testId }: { on: boolean; set: (v: boolean) => void; children: ReactNode; testId: string }) => (
  <IonToggle className="rpanel__toggle" checked={on} onIonChange={(e) => set(e.detail.checked)} data-testid={testId} justify="space-between">{children}</IonToggle>
);

/**
 * cloud_49 T8 (A-220 (2), A-237, A-240, 767 / InokSite 796): THE reader's panel = the site's controls, in the site's order and words: Текст,
 * Другий текст поруч, A− / A+ with the SAMPLE under them (the chapter's first verse in the first text and its script, aria-hidden, cut at three
 * lines, following size / ground / letters / spacing), Фон, Букви (only while cs is shown), Відстань між рядками, Номери віршів, Наголоси (uk),
 * По віршах, Екран не гасне, Тільки читання / Уся глава (a reading open), «Про текст» (the manifest's name + edition), «Готово».
 * A bottom sheet over the dimmed chapter (FormSheet: aria-modal, the focus kept inside, the chapter's scroll locked; scrim / Back / «Готово»).
 */
export function ReaderPanel({ open, onClose, s, set, sample, hasReading, groundShown }: {
  open: boolean; onClose: () => void; s: ReaderSettings; set: (p: Partial<ReaderSettings>) => void; sample: Verse | null; hasReading: boolean; groundShown: string;
}) {
  const { t, settings, setSettings } = useApp();
  const m = useManifest();
  const name = (k: OfferedText) => t(`scripture.name_${k}`);
  const texts = OFFERED.map((k) => ({ v: k, name: name(k), lang: LANG_ATTR[k] }));
  const csShown = s.text === 'cs' || s.second === 'cs';
  const first = keyOf(s.text, s.civil);
  const sampleText = sample?.parts.map((p) => partText(p, first, s.stress)).join(' ') ?? '';
  return (
    <FormSheet open={open} onClose={onClose} title={t('scripture.settings')} testId="reader-panel" done={t('chron.done')}>
      <div className="rpanel">
        <Choice label={t('scripture.text')} value={s.text} items={texts} testId="rp-text"
          onPick={(v) => set({ text: v, second: s.second === v ? null : s.second })} />
        <Choice label={t('scripture.second')} value={s.second ?? 'none'} testId="rp-second"
          items={[{ v: 'none', name: t('scripture.none') }, ...texts.filter((x) => x.v !== s.text)]}
          onPick={(v) => set({ second: v === 'none' ? null : (v as OfferedText) })} />
        <div className="rpanel__row">
          <div className="rpanel__size">
            <IonButton fill="outline" disabled={s.size <= 0} onClick={() => set({ size: s.size - 1 })} aria-label={`A− ${t('scripture.smaller')}`} data-testid="rp-smaller">A−</IonButton>
            <IonButton fill="outline" disabled={s.size >= READER_SIZES.length - 1} onClick={() => set({ size: s.size + 1 })} aria-label={`A+ ${t('scripture.bigger')}`} data-testid="rp-bigger">A+</IonButton>
          </div>
          {sampleText && (
            <p className={`rpanel__sample rd--${groundShown}${s.spacing === 'more' ? ' rd--loose' : ''}`} aria-hidden="true" lang={LANG_ATTR[first]}
              style={{ fontSize: `${READER_SIZES[s.size] / 16}rem` }} data-testid="rp-sample">{sampleText}</p>
          )}
        </div>
        <Choice label={t('scripture.ground')} value={groundShown} testId="rp-ground"
          items={GROUNDS.map((g) => ({ v: g, name: t(`scripture.ground_${g}`) }))} onPick={(g) => set({ ground: g as ReaderSettings['ground'] })} />
        {csShown && (
          <Choice label={t('scripture.letters')} value={s.civil ? 'civil' : 'church'} testId="rp-letters"
            items={[{ v: 'civil', name: t('scripture.letters_civil') }, { v: 'church', name: t('scripture.letters_church') }]} onPick={(v) => set({ civil: v === 'civil' })} />
        )}
        <Choice label={t('scripture.spacing')} value={s.spacing} testId="rp-spacing"
          items={[{ v: 'normal', name: t('scripture.spacing_normal') }, { v: 'more', name: t('scripture.spacing_more') }]} onPick={(v) => set({ spacing: v })} />
        <Toggle on={s.numbers} set={(v) => set({ numbers: v })} testId="rp-numbers">{t('scripture.numbers')}</Toggle>
        {(s.text === 'uk' || s.second === 'uk') && <Toggle on={s.stress} set={(v) => set({ stress: v })} testId="rp-stress">{t('scripture.stress')}</Toggle>}
        <Toggle on={s.byVerse} set={(v) => set({ byVerse: v })} testId="rp-byverse">{t('scripture.by_verse')}</Toggle>
        <Toggle on={settings.awake} set={(v) => void setSettings({ awake: v })} testId="rp-awake">{t('scripture.awake')}</Toggle>
        {hasReading && (
          <Choice label={t('scripture.reading', { ref: '' }).replace(/[:\s]+$/, '')} value={s.readingOnly ? 'only' : 'whole'} testId="rp-reading"
            items={[{ v: 'only', name: t('scripture.reading_only') }, { v: 'whole', name: t('scripture.whole') }]} onPick={(v) => set({ readingOnly: v === 'only' })} />
        )}
        {m && (
          <details className="rpanel__about" data-testid="rp-about">
            <summary>{t('scripture.about_text')}</summary>
            <ul>{m.texts.filter((x) => x.key !== 'csg').map((x) => <li key={x.key}><b>{name(x.key as OfferedText)}</b>: {x.name}{editionOf(x.edition) ? `. ${editionOf(x.edition)}` : ''}</li>)}</ul>
            <p className="rpanel__fonts" data-testid="rp-fonts">{t('scripture.fonts')}</p>{/* T10: the licence texts ship in the app: public/licenses/ */}
            <p className="rpanel__fonts" data-testid="rp-lists">{t('scripture.forms_source')}<br />{t('par.source', { list: `${t('par.eusebius')}; ${OPENBIBLE}` })}</p>
          </details>
        )}
      </div>
    </FormSheet>
  );
}
