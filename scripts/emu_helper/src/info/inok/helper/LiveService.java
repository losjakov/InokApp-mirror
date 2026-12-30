package info.inok.helper;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.location.Criteria;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;

/** CD_ORDER_PLACE: `am start-foreground-service -n info.inok.helper/.LiveService` - the system always has a FRESH place (both providers, every 5 s) and
 * another app listens to all of them, so a refusal to the app under test is the system's or the library's word to THAT app, not a lack of places */
public class LiveService extends Service {
    private final Handler h = new Handler(Looper.getMainLooper());
    private int n = 0;
    /** the silence of the gate: nothing more from here */
    @Override public void onDestroy() { h.removeCallbacksAndMessages(null); Log.i("InokHelper", "live: over"); super.onDestroy(); }
    @Override public IBinder onBind(Intent i) { return null; }
    @Override public int onStartCommand(Intent i, int f, int id) {
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("live", "live", NotificationManager.IMPORTANCE_LOW));
        startForeground(1, new Notification.Builder(this, "live").setSmallIcon(android.R.drawable.ic_menu_mylocation).setContentTitle("live").build());
        if (n > 0) return START_STICKY;
        LocationManager m = getSystemService(LocationManager.class);
        ActReceiver.stand(m, LocationManager.GPS_PROVIDER, Criteria.ACCURACY_FINE);
        ActReceiver.stand(m, LocationManager.NETWORK_PROVIDER, Criteria.ACCURACY_COARSE);
        LocationListener l = x -> { if (n % 12 == 1) Log.i("InokHelper", "live: heard from " + x.getProvider() + ", " + Math.round(x.getAccuracy()) + " m"); };
        for (String p : m.getProviders(true)) try { m.requestLocationUpdates(p, 1000, 0, l, Looper.getMainLooper()); } catch (Exception e) { Log.w("InokHelper", p + ": " + e); }
        h.post(new Runnable() { @Override public void run() {
            n++;
            try { m.setTestProviderLocation(LocationManager.GPS_PROVIDER, ActReceiver.at(LocationManager.GPS_PROVIDER, 20)); m.setTestProviderLocation(LocationManager.NETWORK_PROVIDER, ActReceiver.at(LocationManager.NETWORK_PROVIDER, 800)); } catch (Exception e) { Log.w("InokHelper", String.valueOf(e)); }
            h.postDelayed(this, 5000);
        } });
        return START_STICKY;
    }
}
