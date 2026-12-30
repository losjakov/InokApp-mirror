package info.inok.helper;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.location.Criteria;
import android.location.Location;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;

/**
 * `am broadcast -f 32 -n info.inok.helper/.ActReceiver --es act focus --ei ms 3000`: the focus a message's sound takes (NotificationPlayer:
 * GAIN_TRANSIENT_MAY_DUCK), held for `ms`, given back. `--es act place --ei ms 40000`: the network provider answers with a place in Kyiv once a
 * second (the shell first allows it: `appops set info.inok.helper android:mock_location allow`).
 * `--es act single` (CD_ORDER_PLACE): the GPS gives ONE place while somebody listens to every provider, then it stands enabled and SILENT.
 * `--es act steady --ei ms 40000`: the network provider gives a place every 20 s (a phone that lives), the GPS silent.
 * `--es act gps`: a listener on the GPS, so that the place of `adb emu geo fix` is taken by the system at all (the Play services then know one).
 */
public class ActReceiver extends BroadcastReceiver {
    @Override public void onReceive(final Context c, final Intent i) {
        final PendingResult end = goAsync();
        new Thread(() -> {
            try {
                long ms = Math.min(50_000, i.getIntExtra("ms", 3000));
                String act = i.getStringExtra("act");
                if ("single".equals(act)) single(c); else if ("steady".equals(act)) steady(c, ms); else if ("clear".equals(act)) clear(c); else if ("place".equals(i.getStringExtra("act"))) place(c, ms); else if ("gps".equals(i.getStringExtra("act"))) gps(c, ms); else focus(c, ms);
            } catch (Exception e) { Log.w("InokHelper", String.valueOf(e)); } finally { end.finish(); }
        }).start();
    }

    private static void focus(Context c, long ms) throws InterruptedException {
        AudioManager a = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        AudioFocusRequest r = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build())
            .setOnAudioFocusChangeListener(x -> { }).build();
        Log.i("InokHelper", "focus asked: " + a.requestAudioFocus(r) + " (1 = granted) for " + ms + " ms");
        Thread.sleep(ms);
        Log.i("InokHelper", "focus given back: " + a.abandonAudioFocusRequest(r));
    }

    static Location at(String n, float m) {
        Location l = new Location(n);
        l.setLatitude(50.4501); l.setLongitude(30.5234); l.setAccuracy(m);
        l.setTime(System.currentTimeMillis()); l.setElapsedRealtimeNanos(SystemClock.elapsedRealtimeNanos());
        Bundle x = new Bundle(); x.putParcelable("noGPSLocation", new Location(l)); l.setExtras(x);
        return l;
    }
    static void stand(LocationManager m, String n, int accuracy) {
        try { m.removeTestProvider(n); } catch (Exception ignored) { }
        m.addTestProvider(n, false, false, false, false, true, true, true, Criteria.POWER_LOW, accuracy);
        m.setTestProviderEnabled(n, true);
    }
    /** the listeners ask first (the fused provider = Google's services: they learn the place as on a phone), then one place, then nothing */
    private static void single(Context c) throws InterruptedException {
        LocationManager m = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
        stand(m, LocationManager.GPS_PROVIDER, Criteria.ACCURACY_FINE);
        android.location.LocationListener l = x -> Log.i("InokHelper", "single: heard from " + x.getProvider() + ", " + Math.round(x.getAccuracy()) + " m");
        for (String p : m.getProviders(true)) try { m.requestLocationUpdates(p, 1000, 0, l, android.os.Looper.getMainLooper()); } catch (Exception e) { Log.w("InokHelper", p + ": " + e); }
        Thread.sleep(3000);
        m.setTestProviderLocation(LocationManager.GPS_PROVIDER, at(LocationManager.GPS_PROVIDER, 20));
        Log.i("InokHelper", "single: one place given; enabled: " + m.getProviders(true));
        Thread.sleep(4000);
        m.removeUpdates(l);
    }
    private static void steady(Context c, long ms) throws InterruptedException {
        LocationManager m = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
        String n = LocationManager.NETWORK_PROVIDER;
        if (!Boolean.TRUE.equals(steadyStands)) { stand(m, n, Criteria.ACCURACY_COARSE); steadyStands = true; }
        for (long end = SystemClock.elapsedRealtime() + ms; SystemClock.elapsedRealtime() < end; Thread.sleep(20000)) { m.setTestProviderLocation(n, at(n, 800)); Log.i("InokHelper", "steady: a place"); }
    }
    private static volatile Boolean steadyStands;
    /** the phone's own network provider back: both versions meet the same one */
    private static void clear(Context c) {
        try { ((LocationManager) c.getSystemService(Context.LOCATION_SERVICE)).removeTestProvider(LocationManager.NETWORK_PROVIDER); } catch (Exception ignored) { }
        steadyStands = false;
    }

    private static void gps(Context c, long ms) throws InterruptedException {
        LocationManager m = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
        android.location.LocationListener l = x -> Log.i("InokHelper", "gps: a place, " + Math.round(x.getAccuracy()) + " m");
        m.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, l, android.os.Looper.getMainLooper());
        Thread.sleep(ms);
        m.removeUpdates(l);
    }

    private static void place(Context c, long ms) throws InterruptedException {
        LocationManager m = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
        String n = LocationManager.NETWORK_PROVIDER;
        try { m.removeTestProvider(n); } catch (Exception ignored) { }
        m.addTestProvider(n, false, false, false, false, true, true, true, Criteria.POWER_LOW, Criteria.ACCURACY_COARSE);
        m.setTestProviderEnabled(n, true);
        Log.i("InokHelper", "place: the network provider stands");
        for (long end = SystemClock.elapsedRealtime() + ms; SystemClock.elapsedRealtime() < end; Thread.sleep(1000)) {
            Location l = new Location(n);
            l.setLatitude(50.4501); l.setLongitude(30.5234); l.setAccuracy(1500);
            l.setTime(System.currentTimeMillis()); l.setElapsedRealtimeNanos(SystemClock.elapsedRealtimeNanos());
            // Android 8 - 11 give an app with the coarse permission alone only a place that carries this word (LocationManagerService: noGPSLocation);
            // a real network provider writes it, a test one must too - without it RUN 2 said «no place» on API 28
            Bundle x = new Bundle(); x.putParcelable("noGPSLocation", new Location(l)); l.setExtras(x);
            m.setTestProviderLocation(n, l);
        }
        Log.i("InokHelper", "place: over");
    }
}
