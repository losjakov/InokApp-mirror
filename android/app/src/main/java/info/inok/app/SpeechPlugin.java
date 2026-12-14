package info.inok.app;

import android.content.Intent;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.Iterator;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.util.Log;

/**
 * cloud_49 T14: the JS face of read aloud («InokSpeech», src/native/speech.ts) - start / pause / resume / stop / seek / setRate / hasVoice /
 * openSettings; every state change of the engine (Speech) comes back as the `state` event {state, index}. Starting = the engine + the media
 * service (ReadAloudService: the foreground mediaPlayback notification).
 */
@CapacitorPlugin(name = "InokSpeech")
public class SpeechPlugin extends Plugin implements Speech.Listener {
    private Speech speech;

    @Override public void load() { speech = Speech.get(getContext()); speech.addListener(this); }
    @Override protected void handleOnDestroy() { if (speech != null) speech.removeListener(this); }

    @Override public void onState(String state, int index) {
        JSObject o = new JSObject(); o.put("state", state); o.put("index", index);
        notifyListeners("state", o);
    }

    private void service(String action) {
        Intent i = new Intent(getContext(), ReadAloudService.class).setAction(action);
        if (ReadAloudService.ACTION_START.equals(action)) ContextCompat.startForegroundService(getContext(), i);
        else getContext().startService(i);
    }

    @PluginMethod public void start(PluginCall call) {
        JSArray arr = call.getArray("paras", new JSArray());
        String[] ps = new String[arr.length()];
        for (int i = 0; i < ps.length; i++) ps[i] = arr.optString(i, "");
        if (ps.length == 0) { call.reject("no text"); return; }
        JSObject words = call.getObject("words", new JSObject());
        Iterator<String> keys = words.keys();
        while (keys.hasNext()) { String k = keys.next(); speech.words.putString(k, words.optString(k)); }
        // A-249 (4): the chosen voice (its engine first); a voice gone from the phone = the engine's default + «missing» (the app clears it)
        JSObject v = call.getObject("voice", null);
        String id = v == null ? null : v.optString("id", null), eng = v == null ? null : v.optString("engine", null);
        speech.useEngine(eng); speech.useVoice(id);
        speech.start(ps, call.getInt("index", 0), call.getString("lang", "uk"), call.getFloat("rate", 1f), call.getString("title", ""));
        service(ReadAloudService.ACTION_START);
        speech.whenReady(() -> {
            boolean ok = id == null || speech.voiceExists(id);
            if (!ok) speech.useVoice(null);
            Log.i("InokSpeech", "start voice=" + (id == null ? "default" : id) + " engine=" + (eng == null ? "default" : eng) + " ok=" + ok + " now=" + speech.currentVoice());
            JSObject o = new JSObject(); o.put("voice", ok ? "ok" : "missing"); call.resolve(o);
        });
    }

    /** A-249 (3): the voices of `lang` of EVERY installed engine (each asked once, released at once; not-installed voices left out) */
    @PluginMethod public void voices(PluginCall call) {
        String lang = call.getString("lang", "uk");
        new Thread(() -> {
            JSArray out = new JSArray();
            for (TextToSpeech.EngineInfo e : speech.engines()) {
                CountDownLatch done = new CountDownLatch(1); int[] st = { TextToSpeech.ERROR };
                TextToSpeech t = new TextToSpeech(getContext(), (s) -> { st[0] = s; done.countDown(); }, e.name);
                try { done.await(6, TimeUnit.SECONDS); } catch (InterruptedException ignored) { }
                try {
                    if (st[0] == TextToSpeech.SUCCESS && t.getVoices() != null) for (Voice v : t.getVoices()) {
                        if (v.getLocale() == null || !lang.equals(v.getLocale().getLanguage())) continue;
                        Set<String> f = v.getFeatures();
                        if (f != null && f.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                        JSObject o = new JSObject();
                        o.put("id", v.getName()); o.put("name", v.getName()); o.put("engine", e.name); o.put("engineLabel", e.label); o.put("net", v.isNetworkConnectionRequired());
                        out.put(o);
                    }
                } catch (Exception ignored) { }
                try { t.shutdown(); } catch (Exception ignored) { }
            }
            Log.i("InokSpeech", "voices " + lang + ": " + out.length());
            JSObject r = new JSObject(); r.put("voices", out); call.resolve(r);
        }).start();
    }
    @PluginMethod public void sample(PluginCall call) {
        JSObject v = call.getObject("voice", null);
        speech.sample(v == null ? null : v.optString("engine", null), v == null ? null : v.optString("id", null), call.getString("lang", "uk"), call.getString("text", ""));
        call.resolve();
    }
    @PluginMethod public void setVoice(PluginCall call) {
        JSObject v = call.getObject("voice", null);
        speech.changeVoice(v == null ? null : v.optString("engine", null), v == null ? null : v.optString("id", null));
        call.resolve();
    }
    @PluginMethod public void pause(PluginCall call) { speech.pause(); call.resolve(); }
    @PluginMethod public void resume(PluginCall call) { speech.resume(); service(ReadAloudService.ACTION_START); call.resolve(); }
    @PluginMethod public void stop(PluginCall call) { speech.stop(); call.resolve(); }
    @PluginMethod public void seek(PluginCall call) { speech.seek(call.getInt("index", 0)); call.resolve(); }
    @PluginMethod public void setRate(PluginCall call) { speech.setRate(call.getFloat("rate", 1f)); call.resolve(); }

    @PluginMethod public void hasVoice(PluginCall call) {
        String lang = call.getString("lang", "uk");
        speech.whenReady(() -> { JSObject o = new JSObject(); o.put("ok", speech.hasVoice(lang)); call.resolve(o); });
    }

    /** T16 (A-231 (1)): TEST recordings for CD - the device script calls it; the files stay in the cache, nothing is published */
    @PluginMethod public void record(PluginCall call) {
        String tag = call.getString("tag", "ru-RU");
        File dir = new File(getContext().getCacheDir(), "tts_research");
        if (!dir.isDirectory() && !dir.mkdirs()) { call.reject("no folder"); return; }
        File f = new File(dir, call.getString("name", "rec").replaceAll("[^A-Za-z0-9_]", "") + ".wav");
        speech.record(call.getString("text", ""), tag, f, () -> {
            JSObject o = new JSObject(); o.put("path", f.getAbsolutePath()); o.put("bytes", f.length()); o.put("engine", speech.describe(tag));
            call.resolve(o);
        });
    }

    @PluginMethod public void openSettings(PluginCall call) {
        try { getActivity().startActivity(new Intent("com.android.settings.TTS_SETTINGS").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
        catch (Exception e) { getActivity().startActivity(new Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
        call.resolve();
    }
}
