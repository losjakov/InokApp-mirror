import { registerPlugin } from '@capacitor/core';
import { isNative } from './platform';

/**
 * A-246 (cloud_50): the reading texts have OUR selection bar (src/components/SelectionBar.tsx); the system's own selection menu is suppressed
 * there and only there (the old native «В цитати» items are removed - one way only):
 *  - Android (QuotePlugin.java + MainActivity.onWindowStartingActionMode): the WebView's ActionMode stays alive (the handles stay, Chromium
 *    keeps the selection) with an EMPTY menu while the selection is inside a reading text; the mode is invalidated when that changes;
 *  - iOS 16+ (InokQuotePlugin.swift, the bridge's own WKWebView `buildMenu`): the root menu emptied; iOS 15: `canPerformAction` false there.
 * Перекласти: Android - the phone's ACTION_PROCESS_TEXT apps (one chooser); iOS 17.4+ - Apple's Translation sheet; elsewhere hidden.
 * `inok-quote-selection` (window event) = the browser screens' seam for «В цитати» on the current selection.
 */
export const QUOTE_EVENT = 'inok-quote-selection';
interface QuotePlugin {
  allow(o: { on: boolean; title: string }): Promise<void>;
  reader(): Promise<{ on: boolean; ms: number }>;
  translators(): Promise<{ n: number }>;
  translate(o: { text: string }): Promise<void>;
}
const native = registerPlugin<QuotePlugin>('InokQuote');
let last = '';
/** the selection is inside a reading text (`on`): the system menu stays empty there */
export function ownSelection(on: boolean): void {
  const k = String(on);
  (window as { __inokOwnSel?: boolean }).__inokOwnSel = on; // A-267: the browser / device walks read what the phone was told last
  if (k === last || !isNative()) return;
  // the simulator ring only (cloud_50 R1): the walk plants a selection once WITHOUT the native menu calls - is it the native side that loses it?
  if (import.meta.env.VITE_SIM_DRIVER === '1' && (window as { __inokSelNoNative?: boolean }).__inokSelNoNative) return;
  last = k;
  void native.allow({ on, title: '' }).catch(() => undefined);
}

let tr = 0;
export const canTranslate = (): boolean => tr > 0;
export async function readTranslators(): Promise<void> {
  if (!isNative()) { try { tr = Number(localStorage.getItem('inok.translators') ?? 0) || 0; } catch { /* none */ } return; } // the screens' seam
  try { tr = Number((await native.translators())?.n) || 0; } catch { tr = 0; }
}
export async function translateText(text: string): Promise<void> {
  if (!isNative()) { window.dispatchEvent(new CustomEvent('inok-translate', { detail: text })); return; }
  try { await native.translate({ text }); } catch { /* the translator's own behaviour */ }
}

/**
 * A-248 (5): is a screen reader on (Android: TalkBack's touch exploration + the recommended «time to take action», API 29+; iOS:
 * `UIAccessibility.isVoiceOverRunning`) - the same reading-text plugin. Read at start and on every return to the app; the browser: off.
 */
let reader = { on: false, ms: 0 };
export const readerNow = (): { on: boolean; ms: number } => reader;
export async function readReader(): Promise<void> {
  if (!isNative()) { try { const v = localStorage.getItem('inok.reader'); if (v) reader = JSON.parse(v) as typeof reader; } catch { /* none */ } return; } // the screens' seam
  try { const r = await native.reader(); reader = { on: !!r?.on, ms: Number(r?.ms) || 0 }; } catch { /* an older native shell: off */ }
}
if (typeof document !== 'undefined') {
  const read = () => { void readReader(); void readTranslators(); };
  read();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') read(); });
}
