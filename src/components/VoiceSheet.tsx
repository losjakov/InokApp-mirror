import { useEffect, useState } from 'react';
import { FormSheet } from '@/components/FormSheet';
import { useApp } from '@/state/AppContext';
import { useReadAloud } from '@/state/readAloud';
import { samePick, Speech, voiceRows, type SpeechLang, type VoicePick, type VoiceRow } from '@/native/speech';
import { isIos } from '@/native/platform';

/**
 * A-249 (3) (cloud_50): «Читання вголос» - the voice of the texts in the language being read (never another language's voices): «Як у
 * телефоні» first, then the voices (Android: every engine's, grouped by the engine's name, «Голос n», «потрібен інтернет»; iOS: Apple's names +
 * «покращений» / «преміум»); each a radio + «Прослухати» (the sample in that language with that voice; the reading is paused first). Footer:
 * Android - the phone's TTS settings; iOS - the path in words (Apple forbids opening that page: no `App-Prefs:`).
 */
export function VoiceSheet({ open, lang, onClose }: { open: boolean; lang: SpeechLang; onClose(): void }) {
  const { t } = useApp();
  const ra = useReadAloud();
  const [rows, setRows] = useState<VoiceRow[] | null>(null);
  useEffect(() => {
    if (!open) return;
    let on = true;
    void Speech.voices({ lang }).then((r) => r.voices, () => []).then((vs) => {
      if (on) setRows(voiceRows(vs, { n: (i) => t('read.voice_n', { n: i }), net: t('read.voice_net'), enhanced: t('read.voice_enhanced'), premium: t('read.voice_premium') }));
    });
    return () => { on = false; };
  }, [open, lang, t]);
  const chosen = ra.voiceOf(lang);
  const pick = (v: VoicePick | null) => ra.setVoice(lang, v);
  const trySample = (v: VoicePick | null) => void Speech.sample({ lang, text: t('read.voice_sample'), voice: v }).catch(() => undefined);
  const row = (key: string, v: VoicePick | null, label: string, sub: string, i: number) => (
    <li key={key} className="vs-row">
      <label className="vs-row__pick">
        <input type="radio" name="inok-voice" checked={samePick(chosen, v)} onChange={() => pick(v)} data-testid={`voice-${i}`} />
        <span className="vs-row__text"><span className="vs-row__name">{label}</span>{sub && <span className="vs-row__sub">{sub}</span>}</span>
      </label>
      <button type="button" className="vs-row__try" onClick={() => trySample(v)} aria-label={`${t('read.voice_try')}: ${label}`} data-testid={`voice-try-${i}`}>{t('read.voice_try')}</button>
    </li>
  );
  return (
    <FormSheet open={open} onClose={onClose} title={t('read.channel')} testId="voice-sheet" done={t('chron.done')}>
      <p className="vs-for" data-testid="voice-for">{t(`read.voice_for_${lang}`)}</p>
      <ul className="vs-list" role="list" aria-label={t(`read.voice_for_${lang}`)} data-testid="voice-list">
        {row('default', null, t('read.voice_default'), t('read.voice_default_sub'), 0)}
        {(rows ?? []).map((r, i) => {
          const head = r.group && r.group !== (rows ?? [])[i - 1]?.group ? <li key={`g${i}`} className="vs-group" role="presentation">{r.group}</li> : null;
          return [head, row(`${r.pick.engine ?? ''}|${r.pick.id}`, r.pick, r.label, r.sub, i + 1)];
        })}
      </ul>
      {isIos() ? <p className="vs-foot" data-testid="voice-more-ios">{t('read.voice_more_ios')}</p>
        : <button type="button" className="vs-add" onClick={() => void Speech.openSettings()} data-testid="voice-add">{t('read.voice_add')}</button>}
    </FormSheet>
  );
}
