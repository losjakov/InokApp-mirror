import { registerPlugin } from '@capacitor/core';
import { isNative } from './platform';

/**
 * cloud_49 T19 (A-232 (2), A-233 (6)): «В цитати» in the SYSTEM's own text-selection menu, SECOND after the system «Копіювати» (A-170 kept):
 *  - Android (android/.../QuotePlugin.java + MainActivity.onActionModeStarted): one item added to the WebView's selection ActionMode;
 *  - iOS 16+ (ios/App/App/InokQuotePlugin.swift: the bridge's WKWebView subclass `buildMenu(with:)`); iOS 15: a `UIMenuController` item.
 * The page tells the native side whether the current selection CAN be quoted (inside a reading text) and the item's words; a tap on the item
 * comes back as the window event `inok-quote-selection` (the native side dispatches it). The browser has no system menu: nothing to set.
 */
export const QUOTE_EVENT = 'inok-quote-selection';
interface QuotePlugin { allow(o: { on: boolean; title: string }): Promise<void> }
const native = registerPlugin<QuotePlugin>('InokQuote');
let last = '';
export function allowQuote(on: boolean, title: string): void {
  const k = `${on}|${title}`;
  if (k === last || !isNative()) return;
  last = k;
  void native.allow({ on, title }).catch(() => undefined);
}
