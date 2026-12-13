package info.inok.app;

import android.view.ActionMode;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.graphics.Rect;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * cloud_49 T19 (A-232 (2), A-233 (6)): «В цитати» in the WebView's OWN text-selection menu, right after the system «Копіювати» (A-170 kept;
 * the system's other items kept). The page says whether its selection can be quoted and the item's words (`allow`); MainActivity wraps the
 * WebView's ActionMode callback (`wrap`) so the item is added on every create / prepare of the menu (Chromium rebuilds it on invalidate); a
 * tap dispatches the window event `inok-quote-selection` to the page (src/native/quoteMenu.ts) and closes the menu.
 */
@CapacitorPlugin(name = "InokQuote")
public class QuotePlugin extends Plugin {
    static final int ITEM_ID = 0x1E0C;
    static volatile boolean allowed;
    static volatile String title = "";
    private static QuotePlugin last;

    @Override public void load() { last = this; }

    @PluginMethod public void allow(PluginCall call) {
        allowed = Boolean.TRUE.equals(call.getBoolean("on", false));
        title = call.getString("title", "");
        call.resolve();
    }

    static void tapped() {
        QuotePlugin p = last;
        if (p == null || p.getBridge() == null || p.getBridge().getWebView() == null) return;
        p.getBridge().getWebView().post(() -> p.getBridge().getWebView().evaluateJavascript("window.dispatchEvent(new Event('inok-quote-selection'))", null));
    }

    /** the item after «Копіювати» (same group, the next order); absent when the selection cannot be quoted */
    static void addItem(Menu menu) {
        if (menu.findItem(ITEM_ID) != null) { if (!allowed) menu.removeItem(ITEM_ID); return; }
        if (!allowed || title.isEmpty()) return;
        MenuItem copy = menu.findItem(android.R.id.copy);
        MenuItem it = menu.add(copy != null ? copy.getGroupId() : Menu.NONE, ITEM_ID, copy != null ? copy.getOrder() + 1 : Menu.NONE, title);
        it.setShowAsAction(MenuItem.SHOW_AS_ACTION_IF_ROOM);
    }

    /** the WebView's own callback, with our item added; everything else goes to it unchanged (Callback2: the floating toolbar's place) */
    static ActionMode.Callback wrap(ActionMode.Callback cb) {
        return new ActionMode.Callback2() {
            @Override public boolean onCreateActionMode(ActionMode mode, Menu menu) { boolean r = cb.onCreateActionMode(mode, menu); addItem(menu); return r; }
            @Override public boolean onPrepareActionMode(ActionMode mode, Menu menu) { boolean r = cb.onPrepareActionMode(mode, menu); addItem(menu); return true; }
            @Override public boolean onActionItemClicked(ActionMode mode, MenuItem item) {
                if (item.getItemId() == ITEM_ID) { tapped(); mode.finish(); return true; }
                return cb.onActionItemClicked(mode, item);
            }
            @Override public void onDestroyActionMode(ActionMode mode) { cb.onDestroyActionMode(mode); }
            @Override public void onGetContentRect(ActionMode mode, View view, Rect outRect) {
                if (cb instanceof ActionMode.Callback2) ((ActionMode.Callback2) cb).onGetContentRect(mode, view, outRect);
                else super.onGetContentRect(mode, view, outRect);
            }
        };
    }
}
