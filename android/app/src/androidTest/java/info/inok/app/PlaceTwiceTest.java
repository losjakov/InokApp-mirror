package info.inok.app;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.os.Handler;
import android.os.Looper;

import androidx.test.ext.junit.runners.AndroidJUnit4;

import org.junit.Test;
import org.junit.runner.RunWith;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** cloud_54 (from cloud_53's OldAndroidTest): the second answer of the location library does not end the app, on every Android. Run by scripts/emu_old_android.sh. */
@RunWith(AndroidJUnit4.class)
public class PlaceTwiceTest {
    /** the library's own words, thrown on the main thread by a listener of this name (red without PlaceTwice: the process ends) */
    private static void onLocationChanged() { throw new IllegalStateException("Already resumed, but proposed with update Location[gps]"); }

    @Test public void aSecondPlaceDoesNotEndTheApp() throws Exception {
        Handler main = new Handler(Looper.getMainLooper());
        main.post(PlaceTwice::guard);
        CountDownLatch stands = new CountDownLatch(1);
        main.postDelayed(stands::countDown, 500); // the guard stands from the NEXT message on: posted at once, the word came before it
        assertTrue("the guard stands", stands.await(5, TimeUnit.SECONDS));
        CountDownLatch alive = new CountDownLatch(1);
        main.post(PlaceTwiceTest::onLocationChanged);
        main.post(alive::countDown);
        assertTrue("the main thread lives", alive.await(5, TimeUnit.SECONDS));
        assertFalse("only the library's own words are dropped", PlaceTwice.isIt(new IllegalStateException("another")));
    }
}
