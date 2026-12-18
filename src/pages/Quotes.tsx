import { IonButton, IonCheckbox, IonContent, IonIcon, IonNote, IonPage, IonTextarea, useIonActionSheet, useIonAlert } from '@ionic/react';
import { useManifestQuiet } from '@/components/bible/useBible';
import { useBookmarks } from '@/state/bookmarks';
import { addCopyBookmarks, planBookmarks } from '@/data/repo/bookmarks';
import { chatbubbleOutline, ellipsisVertical } from 'ionicons/icons';
import { Preferences } from '@capacitor/preferences';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useListEntry } from '@/app/nav';
import { AllLink } from '@/components/AllLink';
import { useLocation, useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/PageHeader';
import { SearchField } from '@/components/SearchField';
import { ChipButton } from '@/components/ChipButton';
import { SplitContent, useListDetail } from '@/components/SplitContent';
import { FormSheet } from '@/components/FormSheet';
import { useToast } from '@/components/toast';
import {
  addComment, applyMerge, copyFileName, deleteComment, deleteQuote, editComment, parseCopyFile, planMerge, quoteFrom, quoteShareText, quoteText, reminder,
  toCopyFile, viewQuotes, type Quote, type QuoteFilter, type QuoteSort,
} from '@/data/repo/quotes';
import type { TextKey } from '@/data/bible/types';
import { chapterPath, LANG_ATTR } from '@/data/bible/refs';
import { shareFile } from '@/native/fileShare';
import { copyText, shareTextLink } from '@/native/intents';
import { quotesPdf } from '@/native/quotesPdf';
import { APP_VERSION } from '@/app/version';
import { longDate } from '@/i18n/date';
import { tCount } from '@/i18n';
import { quotePath, QUOTES_PATH, useQuotes } from '@/state/quotes';
import { useWide } from '@/state/useWide';
import { useApp } from '@/state/AppContext';

/**
 * cloud_49 T20 (A-233): «Мої цитати» - search in the quotes AND all comments, chips Усі · Святе Письмо · Публікації · З коментарями, the order
 * «Новіші спочатку» (under «Святе Письмо» also «За порядком книг» + the books' chips); a row = the place line, the quote, the comments' count and
 * the latest; the ⋯ menu: Зберегти копію в файл · Відновити з файлу · PDF · Як не втратити цитати; the reminder strip (A-233 (3)) only here.
 * A phone: list -> the card's own page; >= 600 dp: list | card. Everything on the phone, offline (nothing is sent).
 */
const COPY_AT = 'quotes.copy_at';
const LATER_AT = 'quotes.later_at';
const prefNum = async (key: string): Promise<number | null> => { try { const v = Number((await Preferences.get({ key })).value); return v > 0 ? v : null; } catch { return null; } };

export function QuotesPage() {
  const { t, lang } = useApp();
  const wide = useWide();
  const { selected, open } = useListDetail('id', wide, quotePath);
  const { quotes } = useQuotes();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<QuoteFilter>('all');
  const [sort, setSort] = useState<QuoteSort>('new');
  const [book, setBook] = useState<string | null>(null);
  useListEntry(() => { setQ(''); setFilter('all'); setSort('new'); setBook(null); }); // A-260: «Усі цитати ›» = the list as if just opened
  const tools = useQuoteTools();
  const shown = useMemo(() => viewQuotes(quotes, { q, filter, sort, book }), [quotes, q, filter, sort, book]);
  const books = useMemo(() => {
    const m = new Map<string, string>();
    for (const x of quotes) if (x.anchor.kind === 'scripture' && !m.has(x.anchor.book)) m.set(x.anchor.book, x.place.replace(/\s*\d+(:[\d,-]+)?$/, ''));
    return [...m.entries()];
  }, [quotes]);
  const sel = selected != null ? quotes.find((x) => x.id === selected) ?? null : null;
  const shownSel = sel ?? (wide ? shown[0] ?? null : null); // 600 dp: the pane is never blank while there is a quote
  if (!wide && selected != null) return <IonPage><PageHeader title={t('more.quotes')} /><IonContent>{sel ? <QuoteCard q={sel} all /> : null}</IonContent></IonPage>;

  const chip = (f: QuoteFilter, label: string) => (
    <ChipButton key={f} pressed={filter === f} className={filter === f ? 'chip--on' : undefined} onClick={() => { setFilter(f); setBook(null); if (f !== 'scripture') setSort('new'); }}
      data-testid={`quotes-f-${f}`}>{label}</ChipButton>
  );
  const search = <SearchField value={q} placeholder={t('quotes.search')} debounce={0} onIonInput={(e) => setQ(e.detail.value ?? '')} inputmode="search" data-testid="quotes-search" />;
  const menu = <IonButton fill="clear" onClick={tools.menu} aria-label={t('quotes.menu_a11y')} data-testid="quotes-menu"><IonIcon slot="icon-only" icon={ellipsisVertical} aria-hidden="true" /></IonButton>;
  return (
    <IonPage>
      <PageHeader title={t('more.quotes')} end={menu} search={quotes.length ? search : undefined} />
      <SplitContent wide={wide} detailKey={selected} detailTestId="quote-pane" list={<>
        <Reminder n={quotes.length} onSave={tools.save} />
        {quotes.length > 0 && (
          <div className="quotes__chips" data-testid="quotes-chips">
            {chip('all', t('common.all'))}{chip('scripture', t('quotes.f_scripture'))}{chip('publication', t('quotes.f_publications'))}{chip('comments', t('quotes.f_comments'))}
          </div>
        )}
        {filter === 'scripture' && (
          <div className="quotes__chips" data-testid="quotes-sort">
            {(['new', 'books'] as const).map((s) => <ChipButton key={s} pressed={sort === s} className={sort === s ? 'chip--on' : undefined} onClick={() => setSort(s)} data-testid={`quotes-sort-${s}`}>
              {t(s === 'new' ? 'quotes.sort_new' : 'quotes.sort_books')}</ChipButton>)}
            {sort === 'books' && books.length > 1 && books.map(([code, name]) => (
              <ChipButton key={code} pressed={book === code} className={book === code ? 'chip--on' : undefined} onClick={() => setBook(book === code ? null : code)} data-testid={`quotes-book-${code}`}>{name}</ChipButton>
            ))}
          </div>
        )}
        {quotes.length > 0 && <div className="filters__row"><IonNote className="filters__count" data-testid="quotes-count" aria-live="polite">{tCount(t, lang, 'quotes.count', shown.length)}</IonNote></div>}
        {quotes.length === 0 ? <div data-testid="quotes-empty"><p className="empty">{t('quotes.empty')}</p><HelpSteps /></div>
          : shown.length === 0 ? <div className="empty" data-testid="quotes-none">{t('quotes.none')}</div> : (
            <ul className="qlist" data-testid="quotes-list">{shown.map((x) => <li key={x.id}><QuoteRow q={x} onOpen={() => open(x.id)} selected={wide && x.id === shownSel?.id} /></li>)}</ul>
          )}
        {tools.node}
      </>}
      detail={shownSel ? <QuoteCard q={shownSel} /> : <HelpSteps />} />
    </IonPage>
  );
}

/** the help sheet's steps - also the empty list's body (one source) */
function HelpSteps() {
  const { t } = useApp();
  return <ol className="qhelp">{['quotes.help_2', 'quotes.help_3', 'quotes.help_4'].map((k) => <li key={k}>{t(k)}</li>)}</ol>;
}

function QuoteRow({ q, onOpen, selected }: { q: Quote; onOpen: () => void; selected: boolean }) {
  const { t } = useApp();
  const last = q.comments[q.comments.length - 1];
  return (
    <button type="button" className={`qrow${selected ? ' qrow--on' : ''}`} onClick={onOpen} aria-current={selected ? 'true' : undefined} data-testid={`qrow-${q.id}`}>
      <span className="qrow__place">{q.place}{q.kind === 'scripture' ? ` · ${quoteText(q, t)}` : ''}{q.removed && <span className="qrow__gone" data-testid="qrow-gone"> · {t('quotes.removed')}</span>}</span>
      <span className="qrow__text" lang={q.textKey ? LANG_ATTR[q.textKey as TextKey] : q.lang}>{q.text}</span>
      {last && <span className="qrow__com"><IonIcon icon={chatbubbleOutline} aria-hidden="true" /> {q.comments.length} · {last.text}</span>}
    </button>
  );
}

/** A-233 (3): the strip - 10+ quotes and no copy (or a copy older than a month); «Пізніше» = 30 days; only inside «Мої цитати» */
function Reminder({ n, onSave }: { n: number; onSave: () => void }) {
  const { t } = useApp();
  const [st, setSt] = useState<'none' | 'never' | 'old'>('none');
  const [tick, setTick] = useState(0);
  useEffect(() => { let on = true; void Promise.all([prefNum(COPY_AT), prefNum(LATER_AT)]).then(([c, l]) => { if (on) setSt(reminder(n, c, l)); }); return () => { on = false; }; }, [n, tick]);
  useEffect(() => { const h = () => setTick((x) => x + 1); window.addEventListener('inok-quotes-copy', h); return () => window.removeEventListener('inok-quotes-copy', h); }, []);
  if (st === 'none') return null;
  return (
    <div className="qremind" role="note" data-testid="quotes-remind">
      <p>{st === 'never' ? t('quotes.remind', { n }) : t('quotes.remind_old')}</p>
      <div className="qremind__acts">
        <IonButton size="small" onClick={onSave} data-testid="quotes-remind-save">{t(st === 'never' ? 'quotes.remind_save' : 'quotes.remind_save_new')}</IonButton>
        <IonButton size="small" fill="clear" onClick={() => void Preferences.set({ key: LATER_AT, value: String(Date.now()) }).then(() => setTick((x) => x + 1))} data-testid="quotes-remind-later">{t('quotes.later')}</IonButton>
      </div>
    </div>
  );
}

/** the ⋯ menu's actions: the copy file (save / restore with its summary), the PDF, «Як не втратити цитати»; cloud_51 T10 (A-264 (12)): the
 *  file carries the bookmarks too, and «Мої закладки» shows the same two items (`copyOnly`) */
export function useQuoteTools(copyOnly = false): { menu: () => void; save: () => void; node: React.ReactNode } {
  const { t, lang, db } = useApp();
  const bms = useBookmarks();
  const man = useManifestQuiet();
  const { quotes, reload } = useQuotes();
  const [sheet] = useIonActionSheet();
  const [alert] = useIonAlert();
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [help, setHelp] = useState(false);
  const save = async () => {
    const bytes = new TextEncoder().encode(JSON.stringify(toCopyFile(quotes, APP_VERSION, new Date(), bms.all), null, 1));
    const r = await shareFile({ bytes, name: copyFileName(), mime: 'application/json', title: t('quotes.copy_title') }).catch(() => 'cancel' as const);
    if (r === 'shared') { await Preferences.set({ key: COPY_AT, value: String(Date.now()) }).catch(() => undefined); window.dispatchEvent(new Event('inok-quotes-copy')); }
  };
  const restore = async (text: string) => {
    const p = parseCopyFile(text);
    if (!p.ok) { void alert({ message: t(p.why === 'newer' ? 'quotes.newer' : 'quotes.foreign'), buttons: [t('common.close')], htmlAttributes: { 'data-testid': 'quotes-restore-bad' } }); return; }
    const plan = await planMerge(db, p.file);
    const fb = p.file.bookmarks ?? [];
    const bFresh = planBookmarks(bms.all, fb);
    // A-264 (12m): «Усі цитати … вже є» ends the work only when the file brings no new bookmark either
    if (!plan.fresh.length && !bFresh.length) { void alert({ message: t('quotes.restore_all'), buttons: [t('common.close')], htmlAttributes: { 'data-testid': 'quotes-restore-all' } }); return; }
    const a = plan.fresh.length;
    // CD S406 (Q2): the quote count counts quotes ONLY; the bookmarks have their own approved line beside it; 0 new quotes = that line alone
    const bmLine = fb.length ? t('bookmarks.restore_sum', { n: fb.length, a: bFresh.length }) : '';
    const sum = [plan.n ? t('quotes.restore_sum', { n: plan.n, date: longDate(plan.date, lang), a, b: plan.known.length }) : '',
      bmLine].filter(Boolean).join(' ');
    void alert({
      message: sum, htmlAttributes: { 'data-testid': 'quotes-restore-sum' },
      buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: a ? t('quotes.restore_add', { a }) : bmLine, handler: () => {
        void (async () => {
          const k = await applyMerge(db, plan);
          if (bFresh.length) { await addCopyBookmarks(db, bFresh); bms.reload(); }
          reload(); toast([k ? t('quotes.restored', { a: k }) : '', bFresh.length ? bmLine : ''].filter(Boolean).join(' '), { testId: 'quotes-restored' });
        })();
      } }],
    });
  };
  const pdf = async () => {
    toast(t('quotes.pdf_wait'), { testId: 'quotes-pdf-wait' });
    const ok = await quotesPdf(quotes, t, lang, man).catch(() => false);
    if (!ok) toast(t('quotes.pdf_error'), { testId: 'quotes-pdf-error' });
  };
  const menu = () => void sheet({
    htmlAttributes: { 'data-testid': 'quotes-menu-sheet' },
    buttons: [
      ...(quotes.length || bms.all.length ? [{ text: t('quotes.m_save'), handler: () => void save() }] : []),
      { text: t('quotes.m_restore'), handler: () => file.current?.click() },
      ...(quotes.length && !copyOnly ? [{ text: t('quotes.pdf'), handler: () => void pdf() }] : []),
      ...(copyOnly ? [] : [{ text: t('quotes.m_help'), handler: () => setHelp(true) }]),
      { text: t('common.cancel'), role: 'cancel' },
    ],
  });
  const node = (
    <>
      {/* the system's own file chooser (Android's WebView file chooser, iOS's document picker) - one path on both, no storage permission */}
      <input ref={file} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="quotes-file"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void f.text().then(restore); }} />
      <FormSheet open={help} onClose={() => setHelp(false)} title={t('quotes.help_title')} testId="quotes-help" done={t('common.close')}>
        <p>{t('quotes.help_1')}</p>
        <HelpSteps />
        <div className="form-sheet__actions"><IonButton onClick={() => setHelp(false)} data-testid="quotes-help-close">{t('common.close')}</IonButton></div>
      </FormSheet>
    </>
  );
  return { menu, save: () => void save(), node };
}

/** the card: the full quote, ALL its comments (each dated; add / edit / delete - a delete asked), «Перейти до місця в тексті», «Поділитися»,
 *  «Видалити цитату» (asked) */
export function QuoteCard({ q, all = false }: { q: Quote; all?: boolean }) {
  const { t, lang, db } = useApp();
  const { reload } = useQuotes();
  const navigate = useNavigate();
  const loc = useLocation();
  const [alert] = useIonAlert();
  const startOpen = !!(loc.state as { comment?: boolean } | null)?.comment;
  const [edit, setEdit] = useState<{ id: number | null; text: string } | null>(startOpen ? { id: null, text: '' } : null);
  const [share, setShare] = useState(false);
  const saveComment = async () => {
    if (!edit || !edit.text.trim()) { setEdit(null); return; }
    if (edit.id == null) await addComment(db, q.id, edit.text.trim()); else await editComment(db, edit.id, edit.text.trim());
    setEdit(null); reload();
  };
  const askDelComment = (id: number) => void alert({ header: t('quotes.comment_delete_q'), message: t('quotes.no_undo'), htmlAttributes: { 'data-testid': 'quote-comment-del-ask' },
    buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t('quotes.del'), role: 'destructive', handler: () => { void deleteComment(db, id).then(reload); } }] });
  const askDelete = () => void alert({ header: t('quotes.delete_q'), message: t('quotes.delete_text', { place: q.place }), htmlAttributes: { 'data-testid': 'quote-del-ask' },
    buttons: [{ text: t('common.cancel'), role: 'cancel' }, { text: t('quotes.del'), role: 'destructive', handler: () => { void deleteQuote(db, q.id).then(() => { reload(); navigate(QUOTES_PATH, { replace: true }); }); } }] });
  const go = () => {
    const a = q.anchor;
    if (a.kind === 'scripture') navigate(chapterPath(a.slug, a.ch), { state: { text: a.text, quote: { id: q.id, v1: a.v1, v2: a.v2, place: q.place } } });
    else navigate(`/articles?id=${a.id}`, { state: { quote: { id: q.id, anchor: a, place: q.place, text: q.text } } });
  };
  return (
    <article className="qcard" data-testid="quote-card">
      <p className="qcard__line">{t('quotes.added_line', { text: q.kind === 'scripture' ? quoteText(q, t) : q.title, date: longDate(q.created, lang) })}</p>
      {all ? <AllLink to={QUOTES_PATH} label={t('quotes.all')} testId="all-quotes"><h2 className="qcard__place">{q.place}</h2></AllLink> : <h2 className="qcard__place">{q.place}</h2>}
      {q.removed && <p className="qrow__gone" data-testid="quote-removed">{t('quotes.removed')}</p>}
      <blockquote className="q-quote selectable" lang={q.textKey ? LANG_ATTR[q.textKey as TextKey] : q.lang} data-testid="quote-text">{q.text}</blockquote>
      <IonButton expand="block" onClick={go} data-testid="quote-goto">{t('quotes.goto')}</IonButton>
      <h3 className="qcard__h">{t('quotes.comments', { n: q.comments.length })}</h3>
      <ul className="qcoms" data-testid="quote-comments">
        {q.comments.map((c) => (
          <li key={c.id} className="qcom" data-testid={`quote-comment-${c.id}`}>
            {edit?.id === c.id ? <CommentEditor edit={edit} setEdit={setEdit} onSave={() => void saveComment()} /> : (<>
              <button type="button" className="qcom__text" onClick={() => setEdit({ id: c.id, text: c.text })}>{c.text}</button>
              <span className="qcom__meta">{longDate(c.edited ?? c.created, lang)}
                <button type="button" className="qcom__del" onClick={() => askDelComment(c.id)} data-testid={`quote-comment-del-${c.id}`}>{t('quotes.del')}</button></span>
            </>)}
          </li>
        ))}
      </ul>
      {edit?.id === null ? <CommentEditor edit={edit} setEdit={setEdit} onSave={() => void saveComment()} />
        : <IonButton fill="clear" onClick={() => setEdit({ id: null, text: '' })} data-testid="quote-comment-add">{t('quotes.comment_add')}</IonButton>}
      <div className="qcard__acts">
        <IonButton fill="outline" onClick={() => setShare(true)} data-testid="quote-share">{t('common.share')}</IonButton>
        <IonButton fill="clear" color="danger" onClick={askDelete} data-testid="quote-delete">{t('quotes.delete')}</IonButton>
      </div>
      <QuoteShare q={q} open={share} onClose={() => setShare(false)} />
    </article>
  );
}

function CommentEditor({ edit, setEdit, onSave }: { edit: { id: number | null; text: string }; setEdit: (e: { id: number | null; text: string } | null) => void; onSave: () => void }) {
  const { t } = useApp();
  return (
    <div className="qcom-edit" data-testid="quote-comment-edit">
      <IonTextarea value={edit.text} autoGrow rows={3} placeholder={t('quotes.comment_field')} aria-label={t('quotes.comment_field')} fill="outline"
        onIonInput={(e) => setEdit({ ...edit, text: e.detail.value ?? '' })} data-testid="quote-comment-field" />
      <div className="form-sheet__actions">
        <IonButton fill="outline" onClick={() => setEdit(null)} data-testid="quote-comment-cancel">{t('common.cancel')}</IonButton>
        <IonButton onClick={onSave} data-testid="quote-comment-save">{t('quotes.save')}</IonButton>
      </div>
    </div>
  );
}

/** T22 (A-234): «Поділитися цитатою» - the words + «— place, text» + the exact link; the comments only when ticked (off on every open) */
function QuoteShare({ q, open, onClose }: { q: Quote; open: boolean; onClose: () => void }) {
  const { t } = useApp();
  const man = useManifestQuiet();
  const toast = useToast();
  const [withC, setWithC] = useState(false);
  const text = quoteShareText(q, quoteFrom(q, t, man), withC);
  const close = () => { setWithC(false); onClose(); };
  return (
    <FormSheet open={open} onClose={close} title={t('quotes.share_title')} testId="quote-share-sheet">
      <p className="qshare__text" data-testid="quote-share-text">{text}<br />{q.url}</p>
      {q.comments.length > 0 && (
        <IonCheckbox checked={withC} onIonChange={(e) => setWithC(e.detail.checked)} labelPlacement="end" justify="start" data-testid="quote-share-comments">
          {t('quotes.share_comments', { n: q.comments.length })}</IonCheckbox>
      )}
      <p className="qshare__note">{t('quotes.share_note')}</p>
      <div className="form-sheet__actions">
        <IonButton fill="outline" onClick={() => void copyText(`${text}\n${q.url}`).then((ok) => { if (ok) toast(t('quotes.copied'), { testId: 'quote-copied' }); close(); })} data-testid="quote-share-copy">{t('quotes.copy_text')}</IonButton>
        <IonButton onClick={() => { void shareTextLink(t('quotes.share_title'), text, q.url); close(); }} data-testid="quote-share-go">{t('quotes.share_go')}</IonButton>
      </div>
    </FormSheet>
  );
}
