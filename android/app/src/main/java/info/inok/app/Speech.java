package info.inok.app;

import android.content.Context;
import android.media.AudioAttributes;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import android.speech.tts.Voice;
import java.io.File;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Locale;
import java.util.Set;

/**
 * cloud_49 T14 (A-222, A-225 (2)): THE read-aloud engine of the app process - ONE TextToSpeech, the paragraphs the app gave (already filtered),
 * the position, the speed and the play / pause state. The plugin (SpeechPlugin) and the media service (ReadAloudService: the notification, the
 * MediaSession, audio focus, headphones) both drive it; every change is told to both (`Listener`). A text is read ONLY in its own language's
 * voice (never another language's - `hasVoice`).
 */
final class Speech implements TextToSpeech.OnInitListener {
    interface Listener { void onState(String state, int index); }

    private static Speech one;
    static synchronized Speech get(Context ctx) { if (one == null) one = new Speech(ctx.getApplicationContext()); return one; }

    private final Context ctx;
    private TextToSpeech tts;
    /** A-249 (4): the engine (package; null = the phone's default) and the voice name of the current reading */
    private String engine;
    private String voiceName;
    private boolean ready;
    private boolean failed;
    private final List<Runnable> pending = new ArrayList<>();
    private final List<Listener> listeners = new ArrayList<>();

    String[] paras = new String[0];
    int index;
    String lang = "uk";
    float rate = 1f;
    String title = "";
    boolean playing;
    /** A-308 (A1, A3): paused by the SYSTEM for a moment (a message's sound): only this pause ends by itself, and the person's own word takes it away */
    boolean byLoss;
    /** A-309: the place in the step's text - `said` = where this saying of it began, `spot` = the word said last (-1 = the engine gave none) */
    private int said;
    private int spot = -1;
    private int[] places = new int[0];
    /** a new utterance generation: a stale «done» of a stopped / replaced paragraph never advances */
    private int gen;
    /** the words of the notification (the app's language): channel, app, play, pause, prev, next, stop */
    final Bundle words = new Bundle();

    private Speech(Context ctx) {
        this.ctx = ctx;
        open(null);
    }
    /** a TextToSpeech of `pkg` (null = the phone's default engine); the listener and the media attributes as ever */
    private void open(String pkg) {
        engine = pkg;
        tts = pkg == null ? new TextToSpeech(ctx, this) : new TextToSpeech(ctx, this, pkg);
        tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onRangeStart(String id, int start, int end, int frame) { spoken(id, start); }
            @Override public void onDone(String id) { if (!recorded(id) && !id.startsWith("sample|")) advance(id); }
            @Override public void onError(String id) { if (!recorded(id) && !id.startsWith("sample|")) failed(id); }
            // RUN 2 (API 31): «step 0 failed (piece 0/3)» twice with no reason in the log -> the engine's own error code is written first
            @Override public void onError(String id, int code) { if (!id.startsWith("rec|") && !id.startsWith("sample|")) Log.w("InokSpeech", "engine error " + code + " on " + id); onError(id); }
        });
    }
    /** A-249 (4): the engine of a chosen voice (a new TextToSpeech only when it differs from the current one) */
    synchronized void useEngine(String pkg) {
        String want = pkg == null || pkg.isEmpty() ? null : pkg;
        if (want == null ? engine == null : want.equals(engine)) return;
        gen++;
        try { tts.stop(); tts.shutdown(); } catch (Exception ignored) { }
        synchronized (this) { ready = false; failed = false; }
        open(want);
    }
    /** the chosen voice by name (null = the engine's default for the language); `exists` answers whether the engine has it */
    synchronized void useVoice(String name) { voiceName = name == null || name.isEmpty() ? null : name; }
    boolean voiceExists(String name) {
        if (!ready || name == null) return false;
        try { for (Voice v : tts.getVoices()) if (name.equals(v.getName())) return true; } catch (Exception ignored) { }
        return false;
    }
    private void applyVoice() {
        if (voiceName == null) return;
        try { for (Voice v : tts.getVoices()) if (voiceName.equals(v.getName())) { tts.setVoice(v); return; } } catch (Exception ignored) { }
    }
    /** «Прослухати»: the reading paused, the sample in the language with that voice (the engine switched if needed) */
    void sample(String pkg, String name, String lg, String text) {
        pause();
        useEngine(pkg); useVoice(name);
        whenReady(() -> { synchronized (Speech.this) {
            if (!ready) return;
            tts.setLanguage(localeOf(lg)); applyVoice(); tts.setSpeechRate(rate);
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "sample|" + System.currentTimeMillis());
        } });
    }
    /** the voice changed while reading: the current paragraph restarts with it */
    void changeVoice(String pkg, String name) { useEngine(pkg); useVoice(name); if (playing) say(); }
    Context context() { return ctx; }
    java.util.List<TextToSpeech.EngineInfo> engines() { try { return tts.getEngines(); } catch (Exception e) { return new ArrayList<>(); } }
    String currentVoice() { try { Voice v = tts.getVoice(); return v == null ? "" : v.getName(); } catch (Exception e) { return ""; } }

    @Override public void onInit(int status) {
        List<Runnable> run;
        synchronized (this) { ready = status == TextToSpeech.SUCCESS; failed = !ready; run = new ArrayList<>(pending); pending.clear(); }
        for (Runnable r : run) r.run();
    }
    /** runs `r` once the engine answered its start (at once when it already did) */
    void whenReady(Runnable r) { synchronized (this) { if (!ready && !failed) { pending.add(r); return; } } r.run(); }

    void addListener(Listener l) { synchronized (listeners) { if (!listeners.contains(l)) listeners.add(l); } }
    void removeListener(Listener l) { synchronized (listeners) { listeners.remove(l); } }
    private void tell(String state) {
        List<Listener> ls; synchronized (listeners) { ls = new ArrayList<>(listeners); }
        for (Listener l : ls) l.onState(state, index);
    }

    static Locale localeOf(String lang) { return "en".equals(lang) ? Locale.UK : new Locale(lang, "uk".equals(lang) ? "UA" : "RU"); }

    /** a voice of the language on the device: the engine says the language is available AND a voice of it exists */
    boolean hasVoice(String lang) {
        if (!ready) return false;
        Locale loc = localeOf(lang);
        int a = tts.isLanguageAvailable(loc);
        if (a < TextToSpeech.LANG_AVAILABLE) return false;
        try {
            Set<Voice> vs = tts.getVoices();
            if (vs == null) return true;
            for (Voice v : vs) if (v.getLocale() != null && lang.equals(v.getLocale().getLanguage())) return true;
            return false;
        } catch (Exception e) { return true; }
    }

    void setRate(float r) { rate = r; if (ready) tts.setSpeechRate(r); if (playing) say(); }

    synchronized void start(String[] ps, int at, String lg, float r, String t) {
        paras = ps; lang = lg; rate = r; title = t;
        to(at);
        playing = true; byLoss = false;
        say();
    }
    /** the person's pause (a key, the notification, the page, headphones out) and a permanent loss: nothing starts by itself after it */
    synchronized void pause() { if (playing || byLoss) halt(false); }
    synchronized void pauseForLoss() { if (playing) halt(true); }
    synchronized void gained() { if (byLoss) resume(); } // the system says: resume
    private void halt(boolean loss) { byLoss = loss; if (playing) { playing = false; gen++; if (ready) tts.stop(); } tell("paused"); }
    /** A-309: from the start of the sentence that was interrupted; an engine that never told a place = the whole step, as before */
    synchronized void resume() {
        if (playing || paras.length == 0) return;
        playing = true; byLoss = false;
        String p = paras[index];
        int from = spot < 0 ? 0 : SpeechCut.sentenceStart(p, spot);
        if (spot < 0) Log.i("InokSpeech", "step " + index + " said whole again: the engine gave no place");
        else Log.i("InokSpeech", "step " + index + " goes on from " + from + " of " + p.length() + " (the last word at " + spot + "): " + p.substring(from, Math.min(p.length(), from + 40)));
        say(from);
    }
    /** the engine says a word: its place in the whole step (the piece's place + the word's in it) */
    private synchronized void spoken(String id, int start) {
        String[] f = id.split(":");
        if (f.length < 3 || !playing || !f[0].equals(String.valueOf(gen))) return;
        int piece = Integer.parseInt(f[2].substring(0, f[2].indexOf('/')));
        if (piece < places.length) spot = said + places[piece] + start;
    }
    synchronized void seek(int i) { to(i); playing = true; byLoss = false; say(); }
    synchronized void stop() { playing = false; byLoss = false; gen++; if (ready) tts.stop(); paras = new String[0]; to(0); tell("stopped"); }

    private void say() { say(0); }
    /** the current step, from the character `from` of its text */
    private void say(int from) {
        final int my = ++gen;
        still = 0; clock.removeCallbacks(watch); clock.postDelayed(watch, LOOK_MS);
        whenReady(() -> {
            synchronized (Speech.this) {
                if (my != gen || !playing || paras.length == 0) return;
                tts.setLanguage(localeOf(lang));
                applyVoice();
                tts.setSpeechRate(rate);
                // A-262 (5): a step over the engine's limit is said in pieces of the SAME step (QUEUE_ADD; the page sees one step); the id
                // «gen:index:piece/pieces» - only the last piece advances; pause / seek / rate raise `gen` and drop them all
                String text = paras[index].substring(Math.min(from, paras[index].length()));
                java.util.List<String> parts = SpeechCut.pieces(text, maxInput());
                said = from; places = SpeechCut.places(text, parts); spot = from > 0 ? from : -1;
                for (int i = 0; i < parts.size(); i++) {
                    int r = tts.speak(parts.get(i), i == 0 ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, my + ":" + index + ":" + i + "/" + parts.size());
                    if (r != TextToSpeech.SUCCESS) { gone = true; Log.w("InokSpeech", "speak() returned " + r + " for piece " + i + "/" + parts.size() + " (" + parts.get(i).length() + " chars, max " + maxInput() + ")"); failed(my + ":" + index + ":" + i + "/" + parts.size()); return; }
                }
            }
            tell("playing");
        });
    }

    /** T16 (A-231 (1)) - TEST recordings only (the device scripts; no screen offers it): one text in a BCP-47 voice into a WAV file */
    private final Map<String, Runnable> recs = new HashMap<>();
    private boolean recorded(String id) {
        if (!id.startsWith("rec|")) return false;
        Runnable r; synchronized (recs) { r = recs.remove(id); }
        if (r != null) r.run();
        return true;
    }
    void record(String text, String tag, File out, Runnable done) {
        whenReady(() -> {
            String id = "rec|" + out.getName();
            synchronized (recs) { recs.put(id, done); }
            int r;
            synchronized (Speech.this) {
                if (!ready) r = TextToSpeech.ERROR;
                else { tts.setLanguage(Locale.forLanguageTag(tag)); tts.setSpeechRate(1f); r = tts.synthesizeToFile(text, null, out, id); }
            }
            if (r != TextToSpeech.SUCCESS) recorded(id);
        });
    }
    /** the engine, its version and the voice a tag gets - written next to the recordings */
    String describe(String tag) {
        if (!ready) return "engine not ready";
        Locale loc = Locale.forLanguageTag(tag);
        String eng = tts.getDefaultEngine(), ver = "?";
        try { ver = ctx.getPackageManager().getPackageInfo(eng, 0).versionName; } catch (Exception ignored) { }
        String voice = "?";
        try { Voice v = tts.getVoice(); if (v != null) voice = v.getName(); } catch (Exception ignored) { }
        return eng + " " + ver + " | available(" + tag + ")=" + tts.isLanguageAvailable(loc) + " | voice " + voice;
    }

    /**
     * A-308 (A4; cloud_54 RUN 4, P4 on 31 and 34): an engine that died says nothing: no «done», no «error» - the player stood on «playing» in silence, and the
     * next ▶ ran through the whole text in a millisecond. While a step is said the engine is
     * asked whether it speaks: silent and without a new word for three looks = the step failed, the engine is opened again and says the SAME step on.
     */
    private static final int LOOK_MS = 3000;
    private final Handler clock = new Handler(Looper.getMainLooper());
    private final Runnable watch = this::look;
    private int still;
    private int seen;
    private boolean gone;
    /** steps running that failed twice each since the last one said to its end: the second = paused, never a run through the text */
    private int lost;
    private void look() {
        String id;
        synchronized (this) {
            if (!playing) return;
            boolean wait = !ready && !failed, busy; try { busy = ready && tts.isSpeaking() || spot != seen; } catch (RuntimeException e) { busy = false; }
            seen = spot; still = busy ? 0 : still + 1;
            clock.postDelayed(watch, LOOK_MS);
            if (still < (wait ? 10 : 3)) return; // an engine that is still starting has 30 s
            still = 0; gone = true; id = gen + ":" + index + ":silent";
        }
        failed(id);
    }

    private int maxInput() { try { return TextToSpeech.getMaxSpeechInputLength(); } catch (RuntimeException e) { return 4000; } }
    /** the step a failed id belongs to was tried once more already */
    private int retried = -1;
    /** CD S406 (2): the ONLY way to set the step - a new reading, a seek or the next step forgets the earlier step's retry */
    private void to(int i) { index = Math.max(0, Math.min(i, paras.length - 1)); said = 0; spot = -1; retried = -1; }
    /** A-262 (5): an ERROR result or `onError` = the step once more, then the next one, and a line in the log - never a silent skip */
    private void failed(String id) {
        boolean again;
        synchronized (this) {
            String[] f = id.split(":");
            if (f.length < 2 || Integer.parseInt(f[0]) != gen || !playing) return;
            int step = Integer.parseInt(f[1]);
            again = retried != step;
            Log.w("InokSpeech", "step " + step + " of " + paras.length + " failed (" + (f.length > 2 ? "piece " + f[2] : "whole") + ", " + paras[step].length() + " chars)" + (again ? ": said once more" : ": skipped after a second failure"));
            if (again) {
                retried = step;
                if (gone) { gone = false; Log.w("InokSpeech", "the engine does not answer: opened again"); try { tts.shutdown(); } catch (Exception ignored) { } ready = false; failed = false; open(engine); }
                say(spot < 0 ? said : SpeechCut.sentenceStart(paras[step], spot)); return;
            }
            if (++lost > 1) { lost = 0; Log.w("InokSpeech", "two steps running failed: paused"); halt(false); return; }
        }
        advance(id, true);
    }
    private void advance(String id) { advance(id, false); }
    private void advance(String id, boolean force) {
        synchronized (this) {
            String[] f = id.split(":");
            if (f.length < 2 || Integer.parseInt(f[0]) != gen || !playing) return;
            if (!force && f.length > 2) { // not the last piece of the step: the page's step stays (the device walk reads this line)
                String[] k = f[2].split("/");
                if (k.length == 2 && Integer.parseInt(k[0]) + 1 < Integer.parseInt(k[1])) { Log.i("InokSpeech", "step " + f[1] + " piece " + (Integer.parseInt(k[0]) + 1) + "/" + k[1] + " done"); return; }
            }
            if (!force) lost = 0;
            if (index + 1 < paras.length) { to(index + 1); say(); return; }
            playing = false; gen++;
        }
        tell("ended");
    }
}
