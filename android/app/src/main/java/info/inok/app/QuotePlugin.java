package info.inok.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import java.util.List;
import android.os.Build;
import android.view.ActionMode;
import android.view.accessibility.AccessibilityManager;
import com.getcapacitor.JSObject;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.graphics.Rect;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * A-246 / A-267: the reading texts (a Scripture chapter, a publication) have the app's OWN selection bar. The page says `allow(true)` at the
 * finger's `pointerdown` on a reading text (before the long press selects) and again from `selectionchange`; InokWebView then answers the
 * floating mode with a silent one (no window). A system toolbar already shown when `allow` turns on (TalkBack, a keyboard) is emptied by
 * `wrap` on `invalidate`; never null / false (Chromium would clear the selection). Everywhere else the menu is the system's, untouched.
 * Also: Перекласти = the phone's ACTION_PROCESS_TEXT apps in one chooser (`translators` counts them: none = the item hidden); A-248 (5)
 * `reader` = the screen reader's state for the toasts.
 */
@CapacitorPlugin(name = "InokQuote")
public class QuotePlugin extends Plugin {
    static volatile boolean allowed;
    private static ActionMode current;
    /** the live silent mode of InokWebView (null when none): `allow(false)` while it lives keeps it (the selection stays ours until it ends) */
    static void silent(ActionMode m) { if (m != null || current instanceof InokWebView.SilentMode) current = m; }

    @PluginMethod public void allow(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        boolean changed = on != allowed;
        allowed = on;
        ActionMode m = current;
        if (changed && m != null && getBridge() != null && getBridge().getWebView() != null) getBridge().getWebView().post(() -> { try { m.invalidate(); } catch (RuntimeException ignored) { } });
        call.resolve();
    }

    private Intent processText(String text) {
        Intent i = new Intent(Intent.ACTION_PROCESS_TEXT).setType("text/plain");
        if (text != null) { i.putExtra(Intent.EXTRA_PROCESS_TEXT, text); i.putExtra(Intent.EXTRA_PROCESS_TEXT_READONLY, true); }
        return i;
    }

    @PluginMethod public void translators(PluginCall call) {
        List<ResolveInfo> l = getContext().getPackageManager().queryIntentActivities(processText(null), 0);
        JSObject r = new JSObject(); r.put("n", l == null ? 0 : l.size()); call.resolve(r);
    }

    @PluginMethod public void translate(PluginCall call) {
        Intent chooser = Intent.createChooser(processText(call.getString("text", "")), null);
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { getContext().startActivity(chooser); call.resolve(); } catch (RuntimeException e) { call.reject("none"); }
    }

    /** A-248 (5): a screen reader on (TalkBack explores by touch) + the phone's recommended time for a toast with a button (API 29+) */
    @PluginMethod public void reader(PluginCall call) {
        AccessibilityManager am = (AccessibilityManager) getContext().getSystemService(Context.ACCESSIBILITY_SERVICE);
        JSObject r = new JSObject();
        r.put("on", am != null && am.isEnabled() && am.isTouchExplorationEnabled());
        r.put("ms", am != null && Build.VERSION.SDK_INT >= 29
            ? am.getRecommendedTimeoutMillis(5500, AccessibilityManager.FLAG_CONTENT_TEXT | AccessibilityManager.FLAG_CONTENT_CONTROLS) : 5500);
        call.resolve(r);
    }

    /** the WebView's own callback; inside a reading text its menu is emptied (the mode itself kept), elsewhere unchanged */
    static ActionMode.Callback wrap(ActionMode.Callback cb) {
        return new ActionMode.Callback2() {
            @Override public boolean onCreateActionMode(ActionMode mode, Menu menu) { boolean r = cb.onCreateActionMode(mode, menu); current = mode; if (allowed) menu.clear(); return r; }
            @Override public boolean onPrepareActionMode(ActionMode mode, Menu menu) { boolean r = cb.onPrepareActionMode(mode, menu); if (allowed) { menu.clear(); return true; } return r; }
            @Override public boolean onActionItemClicked(ActionMode mode, MenuItem item) { return cb.onActionItemClicked(mode, item); }
            @Override public void onDestroyActionMode(ActionMode mode) { if (current == mode) current = null; cb.onDestroyActionMode(mode); }
            @Override public void onGetContentRect(ActionMode mode, View view, Rect outRect) {
                if (cb instanceof ActionMode.Callback2) ((ActionMode.Callback2) cb).onGetContentRect(mode, view, outRect);
                else super.onGetContentRect(mode, view, outRect);
            }
        };
    }
}
