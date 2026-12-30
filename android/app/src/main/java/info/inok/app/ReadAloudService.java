package info.inok.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.view.KeyEvent;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;

/**
 * cloud_49 T14 (A-222, A-225 (2) / (4)): «Слухати» outside the app - a FOREGROUND SERVICE of type mediaPlayback while the text is read: the
 * media notification on the channel «Читання вголос» (title, «Монастирський вісник», ⏮ ▶❚❚ ⏭, ✕ / swipe = stop), a MediaSession (the lock
 * screen, a headset's / Bluetooth play-pause and skip), AUDIO FOCUS (a call or another app's sound pauses; we resume only when the system gives
 * the focus back after a TRANSIENT loss - never on our own), headphones out (BECOMING_NOISY) = pause. Paused = the notification stays but may be
 * swiped away (the service leaves the foreground); stopped / the end = everything removed.
 */
public class ReadAloudService extends Service implements Speech.Listener {
    static final String CHANNEL = "read_aloud";
    static final int NID = 0x52_41; // «RA»
    static final String ACTION_START = "info.inok.app.RA_START";
    static final String ACTION_TOGGLE = "info.inok.app.RA_TOGGLE";
    static final String ACTION_PREV = "info.inok.app.RA_PREV";
    static final String ACTION_NEXT = "info.inok.app.RA_NEXT";
    static final String ACTION_STOP = "info.inok.app.RA_STOP";

    private Speech speech;
    private MediaSession session;
    /** the voice is played by the TTS engine's process, so the system would route a headset's / the lock screen's media keys to whichever app
     *  last played audio itself: a silent looped track of OUR uid while reading makes this session the media-button session (emu_readaloud.sh) */
    private AudioTrack silence;
    private AudioManager audio;
    private AudioFocusRequest focus;
    private boolean noisyOn;
    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(i.getAction())) speech.pause(); }
    };

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        speech = Speech.get(this);
        speech.addListener(this);
        audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        session = new MediaSession(this, "InokReadAloud");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { if (gainFocus()) speech.resume(); }
            @Override public void onPause() { speech.pause(); }
            @Override public void onSkipToNext() { speech.seek(speech.index + 1); }
            @Override public void onSkipToPrevious() { speech.seek(speech.index - 1); }
            @Override public void onStop() { speech.stop(); }
            /** the keys themselves (a headset, the lock screen, `cmd media_session dispatch`): handled here, not left to the default
             *  routing (RUN CARD 5: the session WAS the media-button session, yet the default handler did not pause) */
            @Override public boolean onMediaButtonEvent(Intent i) {
                KeyEvent k = i == null ? null : i.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
                if (k == null || k.getAction() != KeyEvent.ACTION_DOWN || k.getRepeatCount() > 0) return super.onMediaButtonEvent(i);
                Log.i("InokSpeech", "media key " + k.getKeyCode() + ", playing=" + speech.playing); // the device check tells «no key came» from «the key did nothing»
                switch (k.getKeyCode()) {
                    case KeyEvent.KEYCODE_MEDIA_PAUSE: speech.pause(); return true;
                    case KeyEvent.KEYCODE_MEDIA_PLAY: if (gainFocus()) speech.resume(); return true;
                    case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: case KeyEvent.KEYCODE_HEADSETHOOK:
                        if (speech.playing) speech.pause(); else if (gainFocus()) speech.resume(); return true;
                    case KeyEvent.KEYCODE_MEDIA_NEXT: speech.seek(speech.index + 1); return true;
                    case KeyEvent.KEYCODE_MEDIA_PREVIOUS: speech.seek(speech.index - 1); return true;
                    case KeyEvent.KEYCODE_MEDIA_STOP: speech.stop(); return true;
                    default: return super.onMediaButtonEvent(i);
                }
            }
        });
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (open != null) session.setSessionActivity(PendingIntent.getActivity(this, 1, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .setOnAudioFocusChangeListener(change -> {
                if (change == AudioManager.AUDIOFOCUS_LOSS) speech.pause();
                else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) speech.pauseForLoss();
                else if (change == AudioManager.AUDIOFOCUS_GAIN) speech.gained();
            })
            .build();
    }

    private boolean gainFocus() { return audio == null || audio.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent != null ? intent.getAction() : null;
        if (ACTION_START.equals(a)) { show(true); if (!gainFocus()) speech.pause(); }
        else if (ACTION_TOGGLE.equals(a)) { if (speech.playing) speech.pause(); else if (gainFocus()) speech.resume(); }
        else if (ACTION_PREV.equals(a)) speech.seek(speech.index - 1);
        else if (ACTION_NEXT.equals(a)) speech.seek(speech.index + 1);
        else if (ACTION_STOP.equals(a)) speech.stop();
        else if (!speech.playing) { stopSelf(); }
        return START_NOT_STICKY;
    }

    @Override public void onState(String state, int index) {
        if ("stopped".equals(state) || "ended".equals(state)) { finish(); return; }
        show("playing".equals(state));
    }

    private PendingIntent act(String action, int code) {
        return PendingIntent.getService(this, code, new Intent(this, ReadAloudService.class).setAction(action), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
    private String w(String k, String d) { String v = speech.words.getString(k); return v == null || v.isEmpty() ? d : v; }

    private void show(boolean playing) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        NotificationChannel ch = new NotificationChannel(CHANNEL, w("channel", "Read aloud"), NotificationManager.IMPORTANCE_LOW);
        ch.setSound(null, null); ch.enableVibration(false); ch.setShowBadge(false);
        if (nm != null) nm.createNotificationChannel(ch);
        long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP
            | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS;
        session.setPlaybackState(new PlaybackState.Builder().setActions(actions)
            .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, speech.index, playing ? speech.rate : 0f).build());
        session.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, speech.title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, w("app", "Монастирський вісник")).build());
        session.setActive(true);
        silent(playing);
        Notification.Builder b = new Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_push)
            .setContentTitle(speech.title)
            .setContentText(w("app", "Монастирський вісник"))
            .setContentIntent(session.getController().getSessionActivity())
            .setDeleteIntent(act(ACTION_STOP, 5))
            .setOngoing(playing)
            .setShowWhen(false)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(new Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_media_previous), w("prev", "Previous"), act(ACTION_PREV, 2)).build())
            .addAction(new Notification.Action.Builder(Icon.createWithResource(this, playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play),
                playing ? w("pause", "Pause") : w("play", "Play"), act(ACTION_TOGGLE, 3)).build())
            .addAction(new Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_media_next), w("next", "Next"), act(ACTION_NEXT, 4)).build())
            .addAction(new Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_menu_close_clear_cancel), w("stop", "Stop"), act(ACTION_STOP, 5)).build())
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
        Notification n = b.build();
        // A-308 (A1): the system's own pause keeps the service in the foreground: Android 14 did not let it back from the background after a message's
        // sound, and the app closed (cloud_54 RUN 3: ForegroundServiceStartNotAllowedException)
        if (playing || speech.byLoss) {
            if (!front(n)) return;
            if (!noisyOn) { registerReceiver(noisy, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)); noisyOn = true; }
        } else {
            stopForeground(Service.STOP_FOREGROUND_DETACH); // paused: the notification stays, a swipe may remove it (= stop)
            if (nm != null) nm.notify(NID, n);
        }
    }

    /** A-308 (A2): THE one way into the foreground; refused = paused, the notification with its ▶ stays (a tap on it may start the service), a line in the log */
    private boolean front(Notification n) {
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NID, n);
            return true;
        } catch (IllegalStateException e) { // ForegroundServiceStartNotAllowedException (Android 12+) is one
            Log.w("InokSpeech", "no foreground: " + e);
            new Handler(Looper.getMainLooper()).post(speech::pause); // after every listener has got this state
            return false;
        }
    }

    private void silent(boolean on) {
        try {
            if (on && silence == null) {
                int rate = 8000; short[] zero = new short[rate];
                silence = new AudioTrack.Builder()
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                    .setAudioFormat(new AudioFormat.Builder().setSampleRate(rate).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                    .setBufferSizeInBytes(zero.length * 2).setTransferMode(AudioTrack.MODE_STATIC).build();
                silence.write(zero, 0, zero.length);
                silence.setLoopPoints(0, zero.length, -1);
            }
            if (silence != null) { if (on) silence.play(); else silence.pause(); }
        } catch (Exception e) { silence = null; } // never a reason to stop reading
    }

    private void finish() {
        if (silence != null) { try { silence.stop(); silence.release(); } catch (Exception ignored) { } silence = null; }
        if (noisyOn) { try { unregisterReceiver(noisy); } catch (Exception ignored) { } noisyOn = false; }
        if (audio != null) audio.abandonAudioFocusRequest(focus);
        session.setActive(false);
        stopForeground(Service.STOP_FOREGROUND_REMOVE);
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(NID);
        stopSelf();
    }

    @Override public void onDestroy() {
        speech.removeListener(this);
        if (noisyOn) { try { unregisterReceiver(noisy); } catch (Exception ignored) { } noisyOn = false; }
        if (silence != null) { try { silence.release(); } catch (Exception ignored) { } silence = null; }
        session.release();
        super.onDestroy();
    }
}
