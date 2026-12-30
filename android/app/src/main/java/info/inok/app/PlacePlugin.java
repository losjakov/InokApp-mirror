package info.inok.app;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * cloud_54 (A-316 (2)): ONE approximate place on Android 8 - 11 where the location library cannot give it. Without Google Play services it asks
 * the GPS there, which wants the exact permission the app no longer has: «Поруч» stayed empty for good (API 28, measured: 200 asks, 200 refusals).
 * Here: the network provider with the coarse permission, 10 s, the listener off at the first answer. Android 12+ needs none of it.
 * JS side: src/native/geolocation.ts - it asks the permission first and says today's words on a reject.
 */
@CapacitorPlugin(name = "InokPlace")
public class PlacePlugin extends Plugin {
    private static final int WAIT_MS = 10000;

    /** may = this Android may need the helper; alone = the library is of no use here (no Google Play services) */
    @PluginMethod
    public void which(PluginCall call) {
        boolean may = Build.VERSION.SDK_INT < 31;
        JSObject o = new JSObject();
        o.put("may", may);
        o.put("alone", may && !services());
        call.resolve(o);
    }

    private boolean services() {
        try { return getContext().getPackageManager().getApplicationInfo("com.google.android.gms", 0).enabled; } catch (PackageManager.NameNotFoundException e) { return false; }
    }

    @PluginMethod
    public void once(PluginCall call) {
        new Handler(Looper.getMainLooper()).post(() -> {
            LocationManager m = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
            String net = LocationManager.NETWORK_PROVIDER;
            try {
                if (m == null || getContext().checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED
                    || !m.getAllProviders().contains(net) || !m.isProviderEnabled(net)) { no(call, "no network provider or no permission"); return; }
                new Asked(m, call).start(net);
            } catch (RuntimeException e) { no(call, e.toString()); } // a SecurityException of any phone: the words, never a closed app
        });
    }

    /** cloud_54, CD_ORDER_PLACE - the device scripts only (no screen asks it): what the system would give THIS app now, each last place with its age */
    @PluginMethod
    public void facts(PluginCall call) {
        LocationManager m = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        StringBuilder b = new StringBuilder();
        try { for (String p : m.getProviders(false)) b.append(p).append(m.isProviderEnabled(p) ? "" : " (off)").append(": ").append(aged(m, p)).append("; "); } catch (RuntimeException e) { b.append(e); }
        try {
            com.google.android.gms.location.LocationServices.getFusedLocationProviderClient(getContext()).getLastLocation()
                .addOnCompleteListener(t -> { b.append("Google last: ").append(t.isSuccessful() ? age(t.getResult()) : String.valueOf(t.getException())); current(call, b); });
        } catch (RuntimeException e) { b.append("Google: ").append(e); tellFacts(call, b); }
    }
    private void current(PluginCall call, StringBuilder b) {
        long t0 = System.currentTimeMillis();
        com.google.android.gms.location.CurrentLocationRequest r = new com.google.android.gms.location.CurrentLocationRequest.Builder()
            .setPriority(com.google.android.gms.location.Priority.PRIORITY_BALANCED_POWER_ACCURACY).setMaxUpdateAgeMillis(3600000).setDurationMillis(10000).build();
        com.google.android.gms.location.LocationServices.getFusedLocationProviderClient(getContext()).getCurrentLocation(r, null).addOnCompleteListener(t -> {
            b.append("; Google current, an hour allowed: ").append(t.isSuccessful() ? age(t.getResult()) : String.valueOf(t.getException())).append(" in ").append(System.currentTimeMillis() - t0).append(" ms"); tellFacts(call, b); });
    }
    private static String aged(LocationManager m, String p) { try { return age(m.getLastKnownLocation(p)); } catch (RuntimeException e) { return e.getClass().getSimpleName(); } }
    private static String age(Location l) { return l == null ? "none" : (android.os.SystemClock.elapsedRealtimeNanos() - l.getElapsedRealtimeNanos()) / 1000000000L + " s old, " + Math.round(l.getAccuracy()) + " m"; }
    private static void tellFacts(PluginCall call, StringBuilder b) { JSObject o = new JSObject(); o.put("text", b.toString()); call.resolve(o); }

    private static void no(PluginCall call, String why) { Log.i("InokPlace", "no place: " + why); call.reject("no place"); }

    /** one ask: the first answer or the end of the wait closes it, everything after is nothing. Every method of the listener: Android 8 - 10 call the old ones */
    private static final class Asked implements LocationListener {
        private final LocationManager m;
        private final PluginCall call;
        private final Handler h = new Handler(Looper.getMainLooper());
        private final Runnable end = this::late;
        private boolean done = false;
        Asked(LocationManager m, PluginCall call) { this.m = m; this.call = call; }

        void start(String net) {
            m.requestLocationUpdates(net, 0, 0, this, Looper.getMainLooper());
            h.postDelayed(end, WAIT_MS);
        }
        private void late() { if (close()) no(call, "no answer in " + WAIT_MS + " ms"); }
        private boolean close() {
            if (done) return false;
            done = true;
            h.removeCallbacks(end);
            m.removeUpdates(this);
            return true;
        }
        @Override public void onLocationChanged(Location l) {
            if (l == null || !close()) return;
            JSObject o = new JSObject();
            o.put("lat", l.getLatitude());
            o.put("lon", l.getLongitude());
            o.put("accuracy", l.hasAccuracy() ? l.getAccuracy() : 0);
            Log.i("InokPlace", "a place of the network provider, " + Math.round(l.getAccuracy()) + " m");
            call.resolve(o);
        }
        @Override public void onProviderDisabled(String p) { if (close()) no(call, "the provider went off"); }
        @Override public void onProviderEnabled(String p) { }
        @Override public void onStatusChanged(String p, int s, Bundle b) { }
    }
}
