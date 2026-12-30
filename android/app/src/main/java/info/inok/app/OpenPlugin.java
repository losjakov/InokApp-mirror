package info.inok.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.LinkedHashSet;
import java.util.Set;

/**
 * cloud_54 (A-306, A-307): an address opened in the phone's own app for it (Google Maps, Waze, YouTube, Facebook) and in nothing else;
 * `{ ok: false }` = no such app, the page then opens the in-app window (src/native/intents.ts `openInApp`). The in-app window itself kept such
 * links once Chrome's service was bound (@capacitor/browser binds it at every resume), so a route opened in the app only right after the start.
 * Android 11+: the system's own rule (FLAG_ACTIVITY_REQUIRE_NON_BROWSER); 8 - 10: the address's handlers without those of any address at all.
 */
@CapacitorPlugin(name = "InokOpen")
public class OpenPlugin extends Plugin {

    @PluginMethod
    public void open(PluginCall call) {
        String url = call.getString("url", "");
        String by = null;
        try { by = start(url); } catch (RuntimeException e) { Log.w("InokOpen", "refused: " + e); }
        Log.i("InokOpen", (by == null ? "no app for " : by + " takes ") + Uri.parse(url).getHost());
        JSObject o = new JSObject();
        o.put("ok", by != null);
        call.resolve(o);
    }

    private static Intent view(String url) { return new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE); }

    /** who took the address; null = nobody but a browser */
    private String start(String url) {
        Intent i = view(url);
        if (Build.VERSION.SDK_INT >= 30) {
            i.addFlags(Intent.FLAG_ACTIVITY_REQUIRE_NON_BROWSER);
            try { getActivity().startActivity(i); return "an app"; } catch (ActivityNotFoundException e) { return null; }
        }
        PackageManager pm = getContext().getPackageManager();
        Set<String> browsers = handlers(pm, view("https://example.com/"));
        Set<String> apps = handlers(pm, i);
        apps.removeAll(browsers);
        apps.remove(getContext().getPackageName());
        if (apps.isEmpty()) return null;
        ResolveInfo d = pm.resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY);
        String to = d != null && d.activityInfo != null && apps.contains(d.activityInfo.packageName) ? d.activityInfo.packageName : apps.iterator().next();
        try { getActivity().startActivity(i.setPackage(to)); return to; } catch (ActivityNotFoundException e) { return null; }
    }

    private static Set<String> handlers(PackageManager pm, Intent i) {
        Set<String> out = new LinkedHashSet<>();
        for (ResolveInfo r : pm.queryIntentActivities(i, PackageManager.MATCH_ALL | PackageManager.MATCH_DEFAULT_ONLY)) if (r.activityInfo != null) out.add(r.activityInfo.packageName);
        return out;
    }
}
