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
export interface SpeechPlugin {
  start(o: { paras: string[]; index: number; lang: SpeechLang; rate: number; title: string; words: SpeechWords }): Promise<void>;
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
  private gen = 0;
  private fns = new Set<(e: SpeechEvent) => void>();
  private emit(state: SpeechState) { this.fns.forEach((f) => f({ state, index: this.i })); }
  private get synth(): SpeechSynthesis | null { return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null; }
  private voice(): SpeechSynthesisVoice | null { return this.synth?.getVoices().find((v) => v.lang.toLowerCase().startsWith(this.lang)) ?? null; }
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
    this.emit('playing');
  }
  async start(o: { paras: string[]; index: number; lang: SpeechLang; rate: number }) { this.paras = o.paras; this.i = Math.max(0, Math.min(o.index, o.paras.length - 1)); this.lang = o.lang; this.rate = o.rate; this.say(); }
  async pause() { this.gen++; this.synth?.cancel(); this.emit('paused'); }
  async resume() { this.say(); }
  async stop() { this.gen++; this.synth?.cancel(); this.emit('stopped'); }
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
