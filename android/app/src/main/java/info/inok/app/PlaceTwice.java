package info.inok.app;

import android.os.Handler;
import android.os.Looper;
import android.util.Log;

/**
 * cloud_53 (A-305): «where am I» must not end the app. Without Google Play services the location library (iongeolocation-android, 2.2.2 and still
 * 4.1.2) asks for updates and answers its caller on EVERY one; a place already queued when the listener was removed is still delivered, the second
 * answer throws «Already resumed, but proposed with update Location[...]» on the main thread, and the app closes (measured on Android 7.1 in
 * cloud_53 and, with 1.0.25, on Android 9 in cloud_54). The first place is already with its caller, so the second is dropped here. ONLY that
 * exception from a location listener; anything else ends the app as before. Every Android: the fault is the library's, not one version's.
 */
final class PlaceTwice {
    private PlaceTwice() { }
    private static boolean on = false;

    /** main thread; once per process */
    static void guard() {
        if (on) return;
        on = true;
        new Handler(Looper.getMainLooper()).post(() -> {
            for (;;) {
                try { Looper.loop(); return; } catch (IllegalStateException e) {
                    if (!isIt(e)) throw e;
                    Log.w("InokPlace", "a second place after the answer: dropped");
                }
            }
        });
    }

    static boolean isIt(IllegalStateException e) {
        if (e.getMessage() == null || !e.getMessage().startsWith("Already resumed")) return false;
        for (StackTraceElement at : e.getStackTrace()) if ("onLocationChanged".equals(at.getMethodName())) return true;
        return false;
    }
}
