import { IonButton, IonCheckbox } from '@ionic/react';
import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { FormSheet, useTyped } from './FormSheet';
import { useCountLine } from './ReasonSheet';
import { TEXT_MAX, TEXT_MIN, acceptRules, commentProblem, lastName, rulesAccepted, sendComment, type CommentField } from '@/data/repo/commentWrite';
import { castMessage } from '@/data/repo/cast';
import { openLink } from '@/native/intents';
import { useApp } from '@/state/AppContext';

const ERR: Record<string, string> = { name: 'comments.err_name', short: 'comments.err_short', long: 'comments.err_long', links: 'comments.err_links' };

/**
 * R-71 (cloud_47, InokSite 597 (1), 600; board 12): «Новий коментар» - the name REQUIRED (2-50, prefilled with the last one used on this
 * device), the text (10-1000, the live counter), the rules checkbox with the rules link - asked ONCE per install, the note «з'явиться після
 * перевірки, посилання не допускаються». «Надіслати» = THE comment cast; 202 = `onSent` (the caller closes it and thanks); a problem = the
 * words under the field it names (the client's check, then the site's 400 message); a refusal / no network = the cast line in the sheet
 * with «Повторити». Nothing typed is kept after it closes (the name only after a 202).
 */
export function CommentSheet({ open, articleId, parent, rulesUrl, onClose, onSent }: {
  open: boolean; articleId: number; parent: { id: number; author: string } | null; rulesUrl: string | null; onClose: () => void; onSent: () => void;
}) {
  const { t } = useApp();
  const typedRef = useRef(false); // the text alone: the prefilled name is nothing to lose
  return (
    <FormSheet open={open} onClose={onClose} title={t('comments.new')} testId="comment-sheet" typedRef={typedRef}>
      {open && <CommentForm typedRef={typedRef} articleId={articleId} parent={parent} rulesUrl={rulesUrl} onClose={onClose} onSent={onSent} />}
    </FormSheet>
  );
}

function CommentForm({ typedRef, articleId, parent, rulesUrl, onClose, onSent }: { typedRef: RefObject<boolean>; articleId: number; parent: { id: number; author: string } | null; rulesUrl: string | null; onClose: () => void; onSent: () => void }) {
  const { db, t, lang } = useApp();
  const id = useId();
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [askRules, setAskRules] = useState<boolean | null>(null); // null = being read
  const [rulesOk, setRulesOk] = useState(false);
  const [err, setErr] = useState<{ field: CommentField; message: string } | null>(null);
  const [fail, setFail] = useState<{ line: string; retry: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { let on = true; void Promise.all([lastName(db), rulesAccepted(db)]).then(([n, r]) => { if (on) { setName(n); setAskRules(!r); } }); return () => { on = false; }; }, [db]);
  useTyped(typedRef, text);
  const c = useCountLine(text, TEXT_MIN, TEXT_MAX);
  const focusField = (f: CommentField) => window.setTimeout(() => (f === 'name' ? nameRef : textRef).current?.focus(), 30);
  const send = async () => {
    setFail(null);
    const p = commentProblem(name, text);
    if (p) { setErr({ field: p.field, message: t(ERR[p.key]) }); focusField(p.field); return; }
    setErr(null); setBusy(true);
    try {
      const r = await sendComment(db, articleId, { name, text, parent: parent?.id ?? null }, lang);
      if (r.ok) { if (askRules) await acceptRules(db); onSent(); return; }
      if ('field' in r) {
        const msg = r.message || t(ERR[r.key] ?? 'comments.err_form');
        if (r.field === 'form') setFail({ line: msg, retry: false }); else { setErr({ field: r.field, message: msg }); focusField(r.field); }
        return;
      }
      setFail({ line: t(castMessage(r.failure, 'comment')), retry: r.failure === 'offline' || r.failure === 'unreachable' });
    } finally { setBusy(false); }
  };
  const errFor = (f: CommentField) => (err?.field === f ? <p id={`${id}-${f}-e`} className="form-sheet__error" role="alert" data-testid={`comment-err-${f}`}>{err.message}</p> : null);
  const ready = askRules === false || rulesOk;
  return (
    <>
      {parent && <p className="form-sheet__text" data-testid="comment-reply-to">{t('comments.reply_to', { name: parent.author })}</p>}
      <label htmlFor={`${id}-n`} className="form-sheet__label">{t('comments.name')}</label>
      <input id={`${id}-n`} ref={nameRef} className="form-sheet__field" type="text" autoComplete="name" value={name} onChange={(e) => { setName(e.target.value); if (err?.field === 'name') setErr(null); }}
        aria-invalid={err?.field === 'name' ? true : undefined} aria-describedby={err?.field === 'name' ? `${id}-name-e` : undefined} aria-required="true" data-testid="comment-name" />
      {errFor('name')}
      <label htmlFor={`${id}-t`} className="form-sheet__label">{t('comments.text')}</label>
      <textarea id={`${id}-t`} ref={textRef} className="form-sheet__field" rows={4} value={text} onChange={(e) => { setText(e.target.value); if (err?.field === 'text') setErr(null); }}
        aria-invalid={err?.field === 'text' ? true : undefined} aria-describedby={`${id}-c${err?.field === 'text' ? ` ${id}-text-e` : ''}`} aria-required="true" data-testid="comment-text" />
      <p id={`${id}-c`} className={`form-sheet__count${c.ok ? ' form-sheet__count--ok' : ''}`} aria-live="polite" data-testid="comment-count">{c.line}</p>
      {errFor('text')}
      {askRules && (
        <div className="form-sheet__check">
          {/* the checkbox named by the visible sentence (Ionic's checkbox takes `aria-label`; the link beside it stays its own control) */}
          <IonCheckbox checked={rulesOk} onIonChange={(e) => setRulesOk(e.detail.checked)} aria-label={`${t('comments.rules_ack_1')}${t('comments.rules_ack_link')}${t('comments.rules_ack_2')}`} data-testid="comment-rules-ok" />
          <span>{t('comments.rules_ack_1')}{rulesUrl
            ? <a href={rulesUrl} onClick={(e) => { e.preventDefault(); void openLink(rulesUrl, lang); }} data-testid="comment-rules-open">{t('comments.rules_ack_link')}</a>
            : t('comments.rules_ack_link')}{t('comments.rules_ack_2')}</span>
        </div>
      )}
      <p className="form-sheet__note">{t('comments.note')}</p>
      {fail && (
        <p className="form-sheet__error" role="alert" data-testid="comment-fail">{fail.line}
          {fail.retry && <button type="button" className="rate-link" onClick={() => void send()} data-testid="comment-retry">{t('net.retry')}</button>}</p>
      )}
      <div className="form-sheet__actions">
        <IonButton fill="outline" expand="block" onClick={onClose} data-testid="comment-cancel">{t('common.cancel')}</IonButton>
        <IonButton expand="block" disabled={!ready || busy} onClick={() => void send()} data-testid="comment-send">{t('comments.send')}</IonButton>
      </div>
    </>
  );
}
