package info.inok.app;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.location.CurrentLocationRequest;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;
import com.google.android.gms.tasks.CancellationTokenSource;

import java.util.ArrayList;
import java.util.List;

/**
 * cloud_54 (A-317, CD_ORDER_PLACE): THE approximate place on every Android. The system gives a coarse client a place at most once in 10 minutes
 * (AOSP LocationProviderManager, MIN_COARSE_INTERVAL_MS) and keeps a separate LAST place for it: `last` reads it (Google's and every provider's, the
 * youngest by the clock since the start of the phone - the wall clock can be moved), `fresh` asks Google and all the providers together, the first
 * place wins. No Google services = the providers alone (Android 8 - 11: the GPS there wants the exact permission, the network one does not).
 * One ask at a time, its listeners off at the first answer, at the end of the wait and when the app leaves the screen. Nothing is stored or sent.
 * JS side: src/native/geolocation.ts - the permission, the words, the memory of an hour.
 */
@CapacitorPlugin(name = "InokPlace")
public class PlacePlugin extends Plugin {
    /** Google's answer to `last` comes from another process: not waited for longer than this */
    private static final int LAST_MS = 2000;
    private final Handler main = new Handler(Looper.getMainLooper());
    private Asked asked;

    private LocationManager system() { return (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE); }
    private boolean allowed() { return getContext().checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED; }
    private boolean services() {
        try { return getContext().getPackageManager().getApplicationInfo("com.google.android.gms", 0).enabled; } catch (PackageManager.NameNotFoundException e) { return false; }
    }
    private static long ageMs(Location l) { return Math.max(0, (SystemClock.elapsedRealtimeNanos() - l.getElapsedRealtimeNanos()) / 1000000L); }
    private static Location younger(Location a, Location b) { return a == null ? b : b == null || a.getElapsedRealtimeNanos() >= b.getElapsedRealtimeNanos() ? a : b; }
    private static JSObject said(Location l) {
        JSObject o = new JSObject();
        if (l == null) return o;
        o.put("lat", l.getLatitude());
        o.put("lon", l.getLongitude());
        o.put("accuracy", l.hasAccuracy() ? l.getAccuracy() : 0);
        o.put("age", ageMs(l));
        return o;
    }

    @PluginMethod
    public void last(PluginCall call) {
        main.post(() -> {
            if (!allowed()) { call.resolve(new JSObject()); return; }
            StringBuilder seen = new StringBuilder();
            Location best = null;
            try {
                LocationManager m = system();
                for (String p : m.getProviders(true)) {
                    try { Location l = m.getLastKnownLocation(p); note(seen, p, l); best = younger(best, l); } catch (RuntimeException e) { seen.append(p).append(" - ").append(e.getClass().getSimpleName()).append("; "); }
                }
            } catch (RuntimeException e) { seen.append(e); }
            final Location ours = best;
            final boolean[] done = { false };
            final Runnable without = () -> { if (!done[0]) { done[0] = true; tell(call, seen.append("Google: no answer"), ours); } };
            if (!services()) { without.run(); return; }
            main.postDelayed(without, LAST_MS);
            try {
                LocationServices.getFusedLocationProviderClient(getContext()).getLastLocation().addOnCompleteListener(t -> {
                    if (done[0]) return;
                    done[0] = true;
                    main.removeCallbacks(without);
                    Location g = t.isSuccessful() ? t.getResult() : null;
                    note(seen, "Google", g);
                    tell(call, seen, younger(ours, g));
                });
            } catch (RuntimeException e) { main.removeCallbacks(without); without.run(); }
        });
    }
    private static void note(StringBuilder b, String who, Location l) { b.append(who).append(": ").append(l == null ? "none" : ageMs(l) / 1000 + " s, " + Math.round(l.getAccuracy()) + " m").append("; "); }
    /** the device scripts read this line (scripts/emu_near.sh); no coordinates in it */
    private static void tell(PluginCall call, StringBuilder seen, Location l) {
        Log.i("InokPlace", "last places: " + seen);
        JSObject o = said(l);
        o.put("seen", seen.toString());
        call.resolve(o);
    }

    @PluginMethod
    public void fresh(PluginCall call) {
        int ms = call.getInt("ms", 60000);
        main.post(() -> {
            if (asked != null) asked.end("a new ask");
            if (!allowed()) { call.reject("no permission"); return; }
            asked = new Asked(call);
            asked.start(ms);
        });
    }
    /** nothing in the background; a shade or a system question over the app is not a leaving */
    @Override protected void handleOnStop() { super.handleOnStop(); if (asked != null) asked.end("the app left the screen"); }

    /** one ask: the first place or the end closes it, everything after is nothing. Every method of the listener: Android 8 - 10 call the old ones */
    private final class Asked implements LocationListener {
        private final PluginCall call;
        private final long t0 = SystemClock.elapsedRealtime();
        private final CancellationTokenSource google = new CancellationTokenSource();
        private final Runnable late = () -> end("no answer");
        private final List<String> who = new ArrayList<>();
        private boolean done = false;
        Asked(PluginCall call) { this.call = call; }

        void start(int ms) {
            main.postDelayed(late, ms);
            try {
                LocationManager m = system();
                for (String p : m.getProviders(true)) {
                    if (LocationManager.PASSIVE_PROVIDER.equals(p)) continue;
                    try { m.requestLocationUpdates(p, 0, 0, this, Looper.getMainLooper()); who.add(p); } catch (RuntimeException e) { who.add(p + " - " + e.getClass().getSimpleName()); }
                }
            } catch (RuntimeException e) { who.add(e.toString()); }
            if (services()) try {
                who.add("Google");
                CurrentLocationRequest r = new CurrentLocationRequest.Builder().setPriority(Priority.PRIORITY_BALANCED_POWER_ACCURACY).setDurationMillis(ms).build();
                LocationServices.getFusedLocationProviderClient(getContext()).getCurrentLocation(r, google.getToken()).addOnCompleteListener(t -> { if (t.isSuccessful()) take("Google", t.getResult()); });
            } catch (RuntimeException e) { who.add(e.toString()); }
        }
        private boolean close() {
            if (done) return false;
            done = true;
            if (asked == this) asked = null;
            main.removeCallbacks(late);
            google.cancel();
            try { system().removeUpdates(this); } catch (RuntimeException ignored) { }
            return true;
        }
        void end(String why) { if (close()) { Log.i("InokPlace", "no fresh place (" + why + "), asked: " + who); call.reject("no place"); } }
        private void take(String from, Location l) {
            if (l == null || !close()) return;
            Log.i("InokPlace", "a place of " + from + ", " + Math.round(l.getAccuracy()) + " m, " + ageMs(l) / 1000 + " s old, in " + (SystemClock.elapsedRealtime() - t0) + " ms");
            call.resolve(said(l));
        }
        @Override public void onLocationChanged(Location l) { if (l != null) take(l.getProvider(), l); }
        @Override public void onProviderDisabled(String p) { }
        @Override public void onProviderEnabled(String p) { }
        @Override public void onStatusChanged(String p, int s, Bundle b) { }
    }
}
