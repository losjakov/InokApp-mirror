import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

/**
 * cloud_49 T14 (A-222, A-225 (2)): THE speech engine of «Слухати» - one native plugin «InokSpeech» on both platforms:
 *  - Android (android/.../SpeechPlugin.java + ReadAloudService.java): TextToSpeech + a foreground service of type mediaPlayback + a MediaSession
 *    media notification (⏮ ▶❚❚ ⏭ ✕) on the channel «Читання вголос»; audio focus (a call / another app pauses), headphones out = pause.
 *  - iOS (ios/App/App/InokSpeechPlugin.swift): `AVSpeechSynthesizer.write(_:toBufferCallback:)` -> ONE AVAudioEngine + AVAudioPlayerNode with a
 *    `.playback` session (never a direct `speak()`: it pauses on lock), Now Playing + the remote commands, interruptions and route changes.
 *  - the web (browser screens): `speechSynthesis` - the same calls and events, so the player is tested in Playwright.
 * The app gives the paragraphs ALREADY filtered (src/state/readAloudText.ts); the engine reads them in order from `index` and tells each step.
 */
export type SpeechLang = 'uk' | 'ru' | 'en';
export type SpeechState = 'playing' | 'paused' | 'stopped' | 'ended';
export interface SpeechEvent { state: SpeechState; index: number }
export interface SpeechWords { channel: string; app: string; play: string; pause: string; prev: string; next: string; stop: string }
/**
 * A-249 (2)-(5): a voice of the text's language. Android: every installed engine's voices (`engine` = its package, `engineLabel` its name,
 * `net` = needs the internet; the name shown is «Голос n» by the stable order of `id`); iOS: Apple's voices (`name`, `quality`; novelty and
 * Personal Voice left out); the browser: speechSynthesis' voices. `VoicePick` = what is stored per language (`readVoice.<lang>`).
 */
export interface VoiceInfo { id: string; name: string; engine?: string; engineLabel?: string; net?: boolean; quality?: 'default' | 'enhanced' | 'premium' }
export interface VoicePick { id: string; engine?: string }
export interface SpeechPlugin {
  /** `voice` missing on the device -> the phone's default is used and `voice: 'missing'` answered (the app clears the stored pick) */
  start(o: { paras: string[]; index: number; lang: SpeechLang; rate: number; title: string; words: SpeechWords; voice?: VoicePick | null }): Promise<{ voice?: 'ok' | 'missing' } | void>;
  voices(o: { lang: SpeechLang }): Promise<{ voices: VoiceInfo[] }>;
  /** «Прослухати»: the sample in the text's language with that voice (the reading is paused first; nothing resumes by itself) */
  sample(o: { lang: SpeechLang; text: string; voice: VoicePick | null }): Promise<void>;
  /** the voice changed while reading: the current paragraph restarts with it */
  setVoice(o: { voice: VoicePick | null }): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  seek(o: { index: number }): Promise<void>;
  setRate(o: { rate: number }): Promise<void>;
  /** a voice of the language on the device (never another language's voice) */
  hasVoice(o: { lang: SpeechLang }): Promise<{ ok: boolean }>;
  /** the system's text-to-speech settings (to add a voice) */
  openSettings(): Promise<void>;
  addListener(ev: 'state', fn: (e: SpeechEvent) => void): Promise<PluginListenerHandle>;
}

const BCP: Record<SpeechLang, string> = { uk: 'uk-UA', ru: 'ru-RU', en: 'en-GB' };

/** the browser's engine behind the same calls (the screens; a desktop) */
class WebSpeech {
  private paras: string[] = [];
  private i = 0;
  private lang: SpeechLang = 'uk';
  private rate = 1;
  private pick: VoicePick | null = null;
  private playing = false;
  private gen = 0;
  private fns = new Set<(e: SpeechEvent) => void>();
  private emit(state: SpeechState) { this.fns.forEach((f) => f({ state, index: this.i })); }
  private get synth(): SpeechSynthesis | null { return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null; }
  private mine(lang: SpeechLang): SpeechSynthesisVoice[] { return (this.synth?.getVoices() ?? []).filter((v) => v.lang.toLowerCase().startsWith(lang)); }
  private voice(): SpeechSynthesisVoice | null { const vs = this.mine(this.lang); return (this.pick && vs.find((v) => v.voiceURI === this.pick?.id)) || vs[0] || null; }
  private say() {
    const s = this.synth; if (!s) return;
    const my = ++this.gen;
    s.cancel();
    const u = new SpeechSynthesisUtterance(this.paras[this.i]);
    u.lang = BCP[this.lang]; u.rate = this.rate;
    const v = this.voice(); if (v) u.voice = v;
    u.onend = () => {
      if (my !== this.gen) return;
      if (this.i + 1 < this.paras.length) { this.i++; this.emit('playing'); this.say(); } else { this.gen++; this.emit('ended'); }
    };
    s.speak(u);
    this.playing = true;
    this.emit('playing');
  }
  async start(o: { paras: string[]; index: number; lang: SpeechLang; rate: number; voice?: VoicePick | null }) {
    this.paras = o.paras; this.i = Math.max(0, Math.min(o.index, o.paras.length - 1)); this.lang = o.lang; this.rate = o.rate;
    const gone = !!o.voice && !this.mine(o.lang).some((v) => v.voiceURI === o.voice?.id);
    this.pick = gone ? null : o.voice ?? null;
    this.say();
    return { voice: gone ? 'missing' as const : 'ok' as const };
  }
  async voices(o: { lang: SpeechLang }) { return { voices: this.mine(o.lang).map((v) => ({ id: v.voiceURI, name: v.name })) }; }
  async sample(o: { lang: SpeechLang; text: string; voice: VoicePick | null }) {
    const s = this.synth; if (!s) return;
    if (this.playing) await this.pause();
    s.cancel();
    const u = new SpeechSynthesisUtterance(o.text); u.lang = BCP[o.lang];
    const v = o.voice && this.mine(o.lang).find((x) => x.voiceURI === o.voice?.id); if (v) u.voice = v;
    s.speak(u);
  }
  async setVoice(o: { voice: VoicePick | null }) { this.pick = o.voice; if (this.playing) this.say(); }
  async pause() { this.gen++; this.playing = false; this.synth?.cancel(); this.emit('paused'); }
  async resume() { this.say(); }
  async stop() { this.gen++; this.playing = false; this.synth?.cancel(); this.emit('stopped'); }
  async seek(o: { index: number }) { this.i = Math.max(0, Math.min(o.index, this.paras.length - 1)); this.say(); }
  async setRate(o: { rate: number }) { this.rate = o.rate; }
  async hasVoice(o: { lang: SpeechLang }) {
    const s = this.synth; if (!s) return { ok: false };
    let vs = s.getVoices();
    if (!vs.length) vs = await new Promise<SpeechSynthesisVoice[]>((res) => { const t = setTimeout(() => res(s.getVoices()), 600); s.addEventListener?.('voiceschanged', () => { clearTimeout(t); res(s.getVoices()); }, { once: true }); });
    return { ok: vs.some((v) => v.lang.toLowerCase().startsWith(o.lang)) };
  }
  async openSettings() { /* the browser has none to open */ }
  async addListener(_ev: 'state', fn: (e: SpeechEvent) => void): Promise<PluginListenerHandle> { this.fns.add(fn); return { remove: async () => { this.fns.delete(fn); } }; }
}

export const Speech = registerPlugin<SpeechPlugin>('InokSpeech', { web: () => new WebSpeech() as unknown as SpeechPlugin });

/** the speeds of the chip (A-222), one tap = the next */
export const SPEEDS = [0.75, 1, 1.25, 1.5] as const;
export const nextSpeed = (r: number): number => SPEEDS[(SPEEDS.indexOf(r as (typeof SPEEDS)[number]) + 1) % SPEEDS.length];
/** «~N хв»: the words at 150 a minute, rounded, at least 1 (A-222) */
export const minutesOf = (paras: string[]): number => Math.max(1, Math.round(paras.join(' ').split(/\s+/).filter(Boolean).length / 150));

/** A-249 (3): the rows of the voice sheet - Android groups by engine and names «Голос n» by the stable order of the id; elsewhere the name +
 *  the quality word; never another language's voice (the engine already filtered by the text's language) */
export interface VoiceRow { pick: VoicePick; label: string; sub: string; group: string }
export function voiceRows(vs: VoiceInfo[], words: { n: (i: number) => string; net: string; enhanced: string; premium: string }): VoiceRow[] {
  const groups = new Map<string, VoiceInfo[]>();
  for (const v of vs) groups.set(v.engine ?? '', [...(groups.get(v.engine ?? '') ?? []), v]);
  const out: VoiceRow[] = [];
  for (const [engine, list] of groups) {
    const sorted = engine ? [...list].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) : list;
    sorted.forEach((v, i) => out.push({
      pick: { id: v.id, ...(engine ? { engine } : {}) }, group: v.engineLabel ?? '',
      label: engine ? words.n(i + 1) : v.name,
      sub: [v.net ? words.net : '', v.quality === 'enhanced' ? words.enhanced : v.quality === 'premium' ? words.premium : ''].filter(Boolean).join(' · '),
    }));
  }
  return out;
}
export const VOICE_KEY = (lang: SpeechLang): string => `readVoice.${lang}`;
export const samePick = (a: VoicePick | null | undefined, b: VoicePick | null | undefined): boolean => (!a && !b) || (!!a && !!b && a.id === b.id && (a.engine ?? '') === (b.engine ?? ''));
