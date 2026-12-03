import { IonButton, IonCheckbox, IonContent, IonIcon, IonPage } from '@ionic/react';
import { closeCircle, downloadOutline } from 'ionicons/icons';
import { useCallback, useEffect, useId, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { ChipButton } from '@/components/ChipButton';
import { HtmlLite } from '@/components/HtmlLite';
import { NetNotice } from '@/components/NetNotice';
import { StatusNote } from '@/components/StatusNote';
import { Busy } from '@/components/Busy';
import { FormSheet } from '@/components/FormSheet';
import { PlaceSheet, namedPlaces, type Place } from '@/components/PlaceSheet';
import { SplitContent } from '@/components/SplitContent';
import { ArticleView } from '@/components/ArticleView';
import { ShareFooter } from '@/components/ShareFooter';
import { useOnline } from '@/components/SiteFormButton';
import { sideRow } from '@/components/sideRow';
import { CHRONICLE_DEFAULT, FILE_TYPES, fetchFile, fileName, fileUrl, monthsOf, readChronicle, type Chronicle, type ChronicleQuery } from '@/data/repo/chronicle';
import { netFailure, netMessageKey, type NetFailure } from '@/data/netFailure';
import { ApiError, SITE_URL } from '@/data/api/client';
import { shareFile } from '@/native/fileShare';
import { siteUrl } from '@/native/intents';
import { shortDate } from '@/i18n/date';
import { useWide } from '@/state/useWide';
import { useApp } from '@/state/AppContext';
import type { Lang } from '@/i18n';

/** the month's names in the interface language: «Листопад 2026» (a heading) / «Лист» (a jump chip) */
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const monthTitle = (key: string, lang: Lang): string => cap(new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${key}-01T00:00:00Z`)).replace(/\s+(р\.|г\.)/u, ''));
export const monthChip = (key: string, lang: Lang): string => cap(new Intl.DateTimeFormat(lang, { month: 'short', timeZone: 'UTC' }).format(new Date(`${key}-01T00:00:00Z`)).replace(/\.$/, ''));
type Sheet = 'period' | 'kinds' | 'eparchy' | 'monastery' | 'file' | null;

/**
 * R-72 (cloud_47, T10; InokSite 596 (3), 597 (3)-(4); boards 08, 09): «Літопис випробувань» - NEWEST first; the chips «<рік> ▾», «Види ▾»,
 * «Єпархія ▾», «Обитель ▾»; the site's intro and «Записів: N · від нових до давніх · оновлено …»; the months as level-2 headings with
 * their counts and a strip of month chips (a jump); each entry = its date (opens the news) + the site's lead (links through the app). The
 * download icon = «Завантажити файл» (.pdf / .docx made by the site, handed to the system's «Поділитися»). Offline = the kept answer + the note.
 */
export function ChroniclePage() {
  const { db, t, lang, dict } = useApp();
  const wide = useWide();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const net = useOnline();
  const opened = params.get('a') ? Number(params.get('a')) : null;
  const [q, setQ] = useState<ChronicleQuery>(CHRONICLE_DEFAULT);
  const [read, setRead] = useState<{ data: Chronicle; offline: boolean } | null>(null);
  const [fail, setFail] = useState<NetFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [places, setPlaces] = useState<{ eparchy: Place[]; monastery: Place[] }>({ eparchy: [], monastery: [] });
  useEffect(() => {
    let on = true;
    readChronicle(db, lang, q).then((r) => { if (on) { setRead(r); setFail(null); } }, async (e) => { const f = await netFailure(e); if (on) setFail(f); });
    return () => { on = false; };
  }, [db, lang, q, attempt]);
  const data = read?.data ?? null;
  useEffect(() => {
    let on = true;
    if (data) void Promise.all([namedPlaces(db, lang, dict, 'eparchy', data.facets.eparchies), namedPlaces(db, lang, dict, 'monastery', data.facets.monasteries)])
      .then(([e, m]) => { if (on) setPlaces({ eparchy: e, monastery: m }); });
    return () => { on = false; };
  }, [db, lang, dict, data]);
  const months = data ? monthsOf(data.entries) : [];
  const openItem = (id: number) => navigate(`/articles/chronicle?a=${id}`);
  const jump = (key: string) => document.querySelector(`.ion-page:not(.ion-page-hidden) [data-month="${key}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  const placeName = (k: 'eparchy' | 'monastery', id: number | null) => (id == null ? null : places[k].find((p) => p.id === id)?.name ?? null);
  const yearLabel = q.start && q.end && !data?.bad ? `${shortDate(data?.period.from ?? q.start)}–${shortDate(data?.period.to ?? q.end)}` : String(data?.year ?? q.year ?? '');
  const offline = !!read?.offline || !net;
  const chip = (id: Exclude<Sheet, null>, label: string, on: boolean, extra?: { clear?: () => void; disabled?: boolean }) => (
    <span className="chron__chipwrap" key={id}>
      <ChipButton color={on ? 'primary' : undefined} outline={!on} className="chron__chip" onClick={() => { if (!extra?.disabled) setSheet(id); }} aria-disabled={extra?.disabled ? 'true' : undefined}
        aria-haspopup="dialog" data-testid={`chron-chip-${id}`}>{label} ▾</ChipButton>
      {extra?.clear && <ChipButton className="chron__x" onClick={extra.clear} aria-label={t('chron.clear_place', { name: label })} data-testid={`chron-clear-${id}`}><IonIcon icon={closeCircle} aria-hidden="true" /></ChipButton>}
    </span>
  );
  const ep = placeName('eparchy', q.epa), mo = placeName('monastery', q.mon);
  const offKinds = data ? data.kinds.filter((k) => !k.on).length : 0;
  const list = (
    <div className="chron" data-testid="chronicle">
      <div className="chron__chips" ref={sideRow} role="toolbar" aria-label={t('chron.title')}>
        {chip('period', yearLabel, true)}
        {chip('kinds', offKinds ? `${t('chron.kinds')} (${(data?.kinds.length ?? 0) - offKinds})` : t('chron.kinds'), offKinds > 0)}
        {chip('eparchy', ep ?? t('chron.eparchy'), q.epa != null, { disabled: offline, ...(q.epa != null ? { clear: () => setQ({ ...q, epa: null, mon: null }) } : {}) })}
        {chip('monastery', mo ?? t('chron.monastery'), q.mon != null, { disabled: offline, ...(q.mon != null ? { clear: () => setQ({ ...q, mon: null }) } : {}) })}
      </div>
      <p className="chron__intro">{t('chron.intro')}</p>
      {data && <p className="chron__stats" data-testid="chron-stats">{t('chron.stats', { n: data.total, order: t(data.sort === 'desc' ? 'chron.desc' : 'chron.asc'), date: shortDate(data.updated_at) })}</p>}
      {data?.bad && <p className="chron__bad" role="status" data-testid="chron-bad">{t('chron.bad', { year: data.year })}</p>}
      <StatusNote text={offline && data ? t('chron.offline') : false} testId="chron-offline" />
      {months.length > 1 && (
        <div className="chron__months" ref={sideRow} role="navigation" aria-label={t('chron.month_jump')}>
          {months.map((m) => <ChipButton key={m.key} outline className="chron__month" onClick={() => jump(m.key)} aria-label={`${monthChip(m.key, lang)} — ${monthTitle(m.key, lang)}`} data-testid={`chron-month-${m.key}`}>{monthChip(m.key, lang)}</ChipButton>)}
        </div>
      )}
      {!data ? (fail ? <NetNotice failure={fail} onRetry={() => { setFail(null); setAttempt((n) => n + 1); }} testId="chron-net" /> : <div className="empty"><Busy /></div>)
        : data.entries.length === 0 ? <div className="empty" role="status" data-testid="chron-empty">{t('chron.empty')}</div>
        : months.map((m) => (
          <section key={m.key} className="chron__month-block" aria-labelledby={`m-${m.key}`}>
            <h2 id={`m-${m.key}`} className="chron__mhead" data-month={m.key} data-testid={`chron-head-${m.key}`}><span>{monthTitle(m.key, lang)}</span><span className="chron__mcount">{m.entries.length}</span></h2>
            {m.entries.map((e) => (
              <div key={`${e.date}-${e.item_id}`} className="chron__entry" data-testid={`chron-entry-${e.item_id}`}>
                <button type="button" className="chron__date" onClick={() => openItem(e.item_id)} aria-label={t('chron.open_news', { date: shortDate(e.date) })}>{shortDate(e.date)}</button>
                <HtmlLite html={e.lead} className="chron__lead selectable" />
              </div>
            ))}
          </section>
        ))}
      {data && <ShareFooter title={t('chron.title')} url={siteUrl(`${SITE_URL}articles/news/chronicle/`, lang)} />}
      {data && <PeriodSheet open={sheet === 'period'} data={data} q={q} onClose={() => setSheet(null)} onApply={(n) => { setSheet(null); setQ(n); }} />}
      {data && <KindsSheet open={sheet === 'kinds'} data={data} q={q} onClose={() => setSheet(null)} onApply={(n) => { setSheet(null); setQ(n); }} />}
      <PlaceSheet open={sheet === 'eparchy'} title={t('chron.eparchy')} places={places.eparchy} value={q.epa} onClose={() => setSheet(null)} testId="chron-eparchy"
        onPick={(id) => { setSheet(null); if (id !== q.epa) setQ({ ...q, epa: id, mon: null }); }} />
      <PlaceSheet open={sheet === 'monastery'} title={t('chron.monastery')} places={places.monastery} value={q.mon} onClose={() => setSheet(null)} testId="chron-monastery"
        onPick={(id) => { setSheet(null); if (id !== q.mon) setQ({ ...q, mon: id }); }} />
      {data && <FileSheet open={sheet === 'file'} data={data} net={net} onClose={() => setSheet(null)} />}
    </div>
  );
  const end = <IonButton onClick={() => setSheet('file')} disabled={!data} aria-label={t('chron.file')} data-testid="chron-file"><IonIcon slot="icon-only" icon={downloadOutline} aria-hidden="true" /></IonButton>;
  if (opened != null && !wide)
    return <IonPage><PageHeader title={t('chron.title')} /><IonContent><ArticleView key={opened} id={opened} /></IonContent></IonPage>;
  return (
    <IonPage>
      <PageHeader title={t('chron.title')} end={end} />
      <SplitContent wide={wide} list={list} detailKey={opened} detail={opened != null ? <ArticleView key={opened} id={opened} /> : <div className="empty">{t('articles.pick')}</div>} />
    </IonPage>
  );
}

/** board 09 «Період»: the years, «Останні 3 місяці», «Увесь літопис», from / to within the site's bounds, the order */
type SheetProps = { open: boolean; data: Chronicle; q: ChronicleQuery; onClose: () => void; onApply: (q: ChronicleQuery) => void };
function PeriodSheet(p: SheetProps) {
  const { t } = useApp();
  return <FormSheet open={p.open} onClose={p.onClose} title={t('chron.period')} testId="chron-period">{p.open && <PeriodBody {...p} />}</FormSheet>;
}
function PeriodBody({ data, q, onClose, onApply }: SheetProps) {
  const { t } = useApp();
  const id = useId();
  const [d, setD] = useState<ChronicleQuery>(() => ({ ...q, start: q.start ?? data.period.from, end: q.end ?? data.period.to })); // the shown period, editable
  const year = (y: number) => setD({ ...d, year: y, start: null, end: null });
  const isYear = (y: number) => !q.start && (q.year ?? data.year) === y && d.start === data.period.from && d.end === data.period.to;
  const apply = () => onApply(d.start === data.period.from && d.end === data.period.to && !q.start ? { ...d, start: null, end: null } : d);
  return (
    <>
      <div className="chron__sheetchips">
        {data.years.map((y) => <ChipButton key={y} color={isYear(y) || (d.year === y && !d.start) ? 'primary' : undefined} outline={!(isYear(y) || (d.year === y && !d.start))} onClick={() => year(y)} data-testid={`chron-year-${y}`}>{y}</ChipButton>)}
        <ChipButton outline onClick={() => setD({ ...d, year: null, start: data.recent.from, end: data.recent.to })} data-testid="chron-recent">{t('chron.recent')}</ChipButton>
        <ChipButton outline onClick={() => setD({ ...d, year: null, start: data.bounds.first, end: data.bounds.today })} data-testid="chron-all">{t('chron.all')}</ChipButton>
      </div>
      <div className="chron__dates">
        <label htmlFor={`${id}-f`}>{t('chron.from')}</label>
        <input id={`${id}-f`} className="form-sheet__field" type="date" min={data.bounds.first} max={data.bounds.today} value={d.start ?? ''} onChange={(e) => setD({ ...d, start: e.target.value || null })} data-testid="chron-start" />
        <label htmlFor={`${id}-t`}>{t('chron.to')}</label>
        <input id={`${id}-t`} className="form-sheet__field" type="date" min={data.bounds.first} max={data.bounds.today} value={d.end ?? ''} onChange={(e) => setD({ ...d, end: e.target.value || null })} data-testid="chron-end" />
      </div>
      <p className="form-sheet__note">{t('chron.bounds', { first: shortDate(data.bounds.first), last: shortDate(data.span?.last ?? data.bounds.today) })}</p>
      <fieldset className="chron__order"><legend className="form-sheet__label">{t('chron.order')}</legend>
        {(['desc', 'asc'] as const).map((s) => (
          <label key={s} className="chron__radio"><input type="radio" name={`${id}-o`} checked={d.sort === s} onChange={() => setD({ ...d, sort: s })} data-testid={`chron-sort-${s}`} />{t(`chron.${s}`)}</label>
        ))}
      </fieldset>
      <div className="form-sheet__actions">
        <IonButton fill="outline" expand="block" onClick={onClose}>{t('common.cancel')}</IonButton>
        <IonButton expand="block" onClick={apply} data-testid="chron-period-done">{t('chron.done')}</IonButton>
      </div>
    </>
  );
}

/** board 09 «Види»: the kinds with their counts; «Скасувати всі» / «Вибрати всі» */
function KindsSheet(p: SheetProps) {
  const { t } = useApp();
  return <FormSheet open={p.open} onClose={p.onClose} title={t('chron.kinds')} testId="chron-kinds">{p.open && <KindsBody {...p} />}</FormSheet>;
}
function KindsBody({ data, q, onClose, onApply }: SheetProps) {
  const { t } = useApp();
  const [off, setOff] = useState<Set<number>>(() => new Set(q.hide));
  const all = off.size === 0;
  return (
    <>
      <button type="button" className="rate-link chron__allkinds" onClick={() => setOff(all ? new Set(data.kinds.map((k) => k.id)) : new Set())} data-testid="chron-kinds-all">{t(all ? 'chron.clear_kinds' : 'chron.all_kinds')}</button>
      <ul className="place-list">
        {data.kinds.map((k) => (
          <li key={k.id} className="chron__kind">
            <IonCheckbox checked={!off.has(k.id)} onIonChange={(e) => setOff((s) => { const n = new Set(s); if (e.detail.checked) n.delete(k.id); else n.add(k.id); return n; })}
              aria-label={`${k.name}, ${k.count}`} data-testid={`chron-kind-${k.id}`} />
            <span className="chron__kname">{k.name}</span><span className="place-list__n">{k.count}</span>
          </li>
        ))}
      </ul>
      <div className="form-sheet__actions">
        <IonButton fill="outline" expand="block" onClick={onClose}>{t('common.cancel')}</IonButton>
        <IonButton expand="block" onClick={() => onApply({ ...q, hide: [...off] })} data-testid="chron-kinds-done">{t('chron.done')}</IonButton>
      </div>
    </>
  );
}

/** board 09 «Завантажити файл»: the site's own .pdf / .docx of what is shown, «Прибрати посилання», then the system's «Поділитися» */
function FileSheet({ open, data, net, onClose }: { open: boolean; data: Chronicle; net: boolean; onClose: () => void }) {
  const { t } = useApp();
  const [noLinks, setNoLinks] = useState(false);
  const [busy, setBusy] = useState<'pdf' | 'docx' | null>(null);
  const [line, setLine] = useState<string | null>(null);
  const get = useCallback(async (format: 'pdf' | 'docx') => {
    setBusy(format); setLine(null);
    try {
      const bytes = await fetchFile(fileUrl(data, format, !noLinks));
      await shareFile({ bytes, name: fileName(data, format), mime: FILE_TYPES[format], title: t('chron.title') });
      onClose();
    } catch (e) {
      setLine(e instanceof ApiError && e.status === 429 ? t('chron.file_limit') : t(netMessageKey(await netFailure(e))));
    } finally { setBusy(null); }
  }, [data, noLinks, onClose, t]);
  return (
    <FormSheet open={open} onClose={onClose} title={t('chron.file')} testId="chron-file-sheet">
      <p className="form-sheet__text" data-testid="chron-file-n">{t('chron.file_n', { n: data.total })}</p>
      <div className="form-sheet__check"><IonCheckbox checked={noLinks} onIonChange={(e) => setNoLinks(e.detail.checked)} aria-label={t('chron.no_links')} data-testid="chron-nolinks" /><span>{t('chron.no_links')}</span></div>
      {!net && <p className="form-sheet__error" role="status" data-testid="chron-file-net">{t('chron.file_net')}</p>}
      {line && <p className="form-sheet__error" role="alert" data-testid="chron-file-fail">{line}</p>}
      <div className="form-sheet__actions">
        <IonButton expand="block" disabled={!net || busy != null} onClick={() => void get('pdf')} data-testid="chron-pdf">{busy === 'pdf' ? <Busy name="dots" /> : '.pdf'}</IonButton>
        <IonButton expand="block" disabled={!net || busy != null} onClick={() => void get('docx')} data-testid="chron-docx">{busy === 'docx' ? <Busy name="dots" /> : '.docx'}</IonButton>
      </div>
      <p className="form-sheet__note">{t('chron.file_note')}</p>
    </FormSheet>
  );
}
