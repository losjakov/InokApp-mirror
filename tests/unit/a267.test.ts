import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * A-267 (cloud_51): on Android the reading texts have ONE selection menu - ours. RED on v1.0.23: the wrapper sat in
 * MainActivity.onWindowStartingActionMode (never reached the menu: Activity answers null for a floating mode), no view override, no
 * layout override, the page told the phone only after the selection existed.
 */
const J = 'android/app/src/main/java/info/inok/app/';
const read = (p: string) => (existsSync(p) ? readFileSync(p, 'utf8') : '');

describe('A-267: the system menu never over a reading text (Android)', () => {
  it('the bridge layout is overridden with InokWebView, Capacitor\'s id kept', () => {
    const x = read('android/app/src/main/res/layout/capacitor_bridge_layout_main.xml');
    expect(x).toMatch(/<info\.inok\.app\.InokWebView\s+android:id="@\+id\/webview"/);
    expect(x).not.toMatch(/com\.getcapacitor\.CapacitorWebView/);
  });
  it('the view answers a floating mode on a reading text with a live silent mode, never null', () => {
    const j = read(J + 'InokWebView.java');
    expect(j).toMatch(/extends CapacitorWebView/);
    expect(j).toMatch(/public ActionMode startActionMode\(ActionMode\.Callback callback, int type\)/);
    expect(j).toMatch(/TYPE_FLOATING/);
    expect(j).toMatch(/QuotePlugin\.allowed/);
    const body = j.slice(j.indexOf('public ActionMode startActionMode'), j.indexOf('static final class SilentMode'));
    expect(body).not.toMatch(/return null/);
    expect(j).not.toMatch(/\.show\(\)/); // the PopupMenu gives only its Menu object
  });
  it('the dead Activity override is gone', () => {
    expect(read(J + 'MainActivity.java')).not.toMatch(/onWindowStartingActionMode/);
  });
  it('the page tells the phone at pointerdown, before any selection', () => {
    const q = read('src/state/quotes.tsx');
    expect(q).toMatch(/addEventListener\('pointerdown', onDown, true\)/);
    expect(q).toMatch(/ownSelection\(inReadingText\(/);
  });
});
