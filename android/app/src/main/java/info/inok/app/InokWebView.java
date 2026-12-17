package info.inok.app;

import android.content.Context;
import android.util.AttributeSet;
import android.util.Log;
import android.view.ActionMode;
import android.view.Menu;
import android.view.MenuInflater;
import android.view.View;
import android.widget.PopupMenu;
import com.getcapacitor.CapacitorWebView;

/**
 * A-267 (cloud_51): the reading texts (a chapter, a publication) have ONE selection menu - ours (SelectionBar). The place that decides is the
 * VIEW: `Activity.onWindowStartingActionMode` answers null for a floating mode and DecorView then builds the system toolbar with its own
 * callback (AOSP 8.0 - 16), so the old wrapper there never worked (the emulator frames of 1.0.23 showed both menus).
 * While the page says the finger went down on a reading text (`QuotePlugin.allowed`, sent at `pointerdown`), a floating mode is answered with
 * {@link SilentMode}: a live ActionMode that the system never draws (no window). It is never null - Chromium would clear the selection
 * (`showActionModeOrClearOnFailure`). Everywhere else (a search field, a comment) the system's menu as it is; if the page says «ours» only
 * later (TalkBack, a keyboard), `QuotePlugin.wrap` empties that menu on `invalidate`.
 * Used through res/layout/capacitor_bridge_layout_main.xml (Capacitor's layout with this class).
 */
public class InokWebView extends CapacitorWebView {
    public InokWebView(Context context, AttributeSet attrs) { super(context, attrs); }

    @Override
    public ActionMode startActionMode(ActionMode.Callback callback, int type) {
        if (type != ActionMode.TYPE_FLOATING || callback == null) return super.startActionMode(callback, type);
        if (QuotePlugin.allowed) {
            SilentMode m = new SilentMode(getContext(), this, callback);
            if (m.start()) { QuotePlugin.silent(m); Log.i("InokQuote", "selection menu: ours (silent mode)"); return m; }
            // the callback refused the mode: the system path below decides, as for any other text
        }
        return super.startActionMode(QuotePlugin.wrap(callback), type);
    }

    /** an ActionMode the system never draws: the handles and the selection live, Chromium talks to it as to any other floating mode */
    static final class SilentMode extends ActionMode {
        private final ActionMode.Callback cb;
        private final Menu menu;
        private final MenuInflater inflater;
        private boolean over;

        SilentMode(Context c, View anchor, ActionMode.Callback cb) {
            this.cb = cb;
            PopupMenu p = new PopupMenu(c, anchor); // only its Menu object: the popup itself is never shown
            menu = p.getMenu();
            inflater = p.getMenuInflater();
            setType(TYPE_FLOATING);
        }
        boolean start() { return cb.onCreateActionMode(this, menu); }
        @Override public void invalidate() { if (!over) { cb.onPrepareActionMode(this, menu); menu.clear(); } }
        @Override public void finish() { if (over) return; over = true; QuotePlugin.silent(null); cb.onDestroyActionMode(this); }
        @Override public Menu getMenu() { return menu; }
        @Override public MenuInflater getMenuInflater() { return inflater; }
        @Override public void setTitle(CharSequence t) { }
        @Override public void setTitle(int r) { }
        @Override public void setSubtitle(CharSequence t) { }
        @Override public void setSubtitle(int r) { }
        @Override public void setCustomView(View v) { }
        @Override public CharSequence getTitle() { return null; }
        @Override public CharSequence getSubtitle() { return null; }
        @Override public View getCustomView() { return null; }
    }
}
