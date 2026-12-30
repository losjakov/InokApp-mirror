import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { minutesOf, nextSpeed, SPEEDS } from '@/native/speech';
// @ts-expect-error - a plain .mjs research script (no types)
import { monotonic } from '../../scripts/tts_research.mjs';

// cloud_49 T14 / T15 (A-222): the numbers of «Слухати» and the native wiring a build alone would not catch
describe('read aloud', () => {
  it('«~N хв» = the words at 150 a minute, rounded, at least 1', () => {
    const w = (n: number) => Array.from({ length: n }, () => 'слово').join(' ');
    expect(minutesOf([w(10)])).toBe(1);
    expect(minutesOf([w(300), w(74)])).toBe(2); // 374 / 150 = 2.49
    expect(minutesOf([w(300), w(76)])).toBe(3); // 376 / 150 = 2.51
  });
  it('the speed chip: 0,75 -> 1 -> 1,25 -> 1,5 -> 0,75; an unknown value -> the first', () => {
    expect(SPEEDS).toEqual([0.75, 1, 1.25, 1.5]);
    expect([0.75, 1, 1.25, 1.5].map(nextSpeed)).toEqual([1, 1.25, 1.5, 0.75]);
    expect(nextSpeed(2)).toBe(0.75);
  });
  it('Android: the mediaPlayback service + its permission; iOS: `audio` in UIBackgroundModes, no direct speak()', () => {
    const man = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
    expect(man).toMatch(/android\.permission\.FOREGROUND_SERVICE_MEDIA_PLAYBACK/);
    expect(man).toMatch(/<service[^>]*ReadAloudService[^>]*foregroundServiceType="mediaPlayback"/s);
    const plist = readFileSync('ios/App/App/Info.plist', 'utf8');
    expect(plist).toMatch(/<key>UIBackgroundModes<\/key>\s*<array>[\s\S]*<string>audio<\/string>/);
    const swift = readFileSync('ios/App/App/InokSpeechPlugin.swift', 'utf8');
    expect(swift).toMatch(/\.write\(/);
    expect(swift).not.toMatch(/(?<!sampler)\.speak\(/); // A-225 (2): speak() pauses on lock (Apple forum 849627) - the READING never speaks;
    // A-249 (3): only «Прослухати»'s 2-second sample (`sampler`, a foreground tap inside the open sheet) may
    expect(swift).toMatch(/\.playback/);
    expect(readFileSync('ios/App/App/InokBridgeViewController.swift', 'utf8')).toMatch(/InokSpeechPlugin\(\)/);
    expect(readFileSync('android/app/src/main/java/info/inok/app/MainActivity.java', 'utf8')).toMatch(/registerPlugin\(SpeechPlugin\.class\)/);
  });
});

describe('T16 test recordings (A-231 (1)) - inputs and the monotonic rule', () => {
  it('turns polytonic Greek into monotonic: breathings / iota subscript gone, one acute, short words bare', () => {
    expect(monotonic('μακάριοι οἱ πτωχοὶ τῷ πνεύματι, ὅτι αὐτῶν')).toBe('μακάριοι οι πτωχοί τω πνεύματι, οτι αυτών');
    expect(monotonic('ἄνθρωπός τις')).toBe('άνθρωπος τις');
  });
  it('the committed inputs = three items, csg without «ѽ», Greek without breathings, in scripts/ (the mirror carries it; store/ never leaves)', () => {
    const d = JSON.parse(readFileSync('scripts/tts_1022_inputs.json', 'utf8')) as { items: { name: string; tag: string; text: string }[] };
    expect(d.items.map((i) => `${i.name}:${i.tag}`)).toEqual(['csg_marks:ru-RU', 'csg_plain:ru-RU', 'grc_mono:el-GR']);
    expect(d.items.map((i) => i.text).join(' ')).not.toMatch(/[ѽѿ̓̔͂ͅ]/u);
    expect(d.items[1].text.normalize('NFD')).not.toMatch(/́/u);
  });
  it('the device scripts call the engine\'s own record path on both platforms', () => {
    expect(readFileSync('scripts/emulator_smoke.sh', 'utf8')).toContain('emu_readaloud.sh');
    expect(readFileSync('scripts/emu_readaloud.sh', 'utf8')).toContain('InokSpeech.record(');
    expect(readFileSync('scripts/ios_sim_tour.sh', 'utf8')).toContain('a3_cloud49_ra');
    expect(readFileSync('ios/App/App/InokSpeechPlugin.swift', 'utf8')).toContain('CAPPluginMethod(name: "record"');
    expect(readFileSync('android/app/src/main/java/info/inok/app/SpeechPlugin.java', 'utf8')).toContain('public void record(');
  });
  it('iOS: the audio engine starts only with the player connected (mirror ios 49128667939: «Слухати» crashed the app)', () => {
    const sw = readFileSync('ios/App/App/InokSpeechPlugin.swift', 'utf8');
    expect(sw).not.toMatch(/try\? (self\.)?engine\.start\(\)/);
    expect(sw.match(/engine\.start\(\)/g)).toHaveLength(1); // only inside startIfLinked, after `guard linked != nil`
    expect(sw).toMatch(/guard linked != nil else \{ return \}\n\s+if !engine\.isRunning \{\n\s+do \{ try engine\.start\(\) \}/);
  });
  // cloud_54 RUN 3, API 34: after a message's sound the app closed (ForegroundServiceStartNotAllowedException). The device check: emu_readaloud.sh bg, P2 and P5
  it('Android: the system\'s own pause stays in the foreground, a refused foreground = paused, the person\'s pause is final', () => {
    const s = readFileSync('android/app/src/main/java/info/inok/app/ReadAloudService.java', 'utf8'), e = readFileSync('android/app/src/main/java/info/inok/app/Speech.java', 'utf8');
    expect(s).toContain('if (playing || speech.byLoss) {');
    expect(s.match(/\bstartForeground\(NID/g)).toHaveLength(2); // both in `front`, inside its try
    expect(s).toMatch(/private boolean front\(Notification n\) \{\n\s+try \{[^}]*startForeground[^}]*\} catch \(IllegalStateException e\)/);
    expect(s).toMatch(/LOSS_TRANSIENT_CAN_DUCK\) speech\.pauseForLoss\(\);/);
    expect(e).toContain('void pause() { if (playing || byLoss) halt(false); }');
    expect(e).toContain('void gained() { if (byLoss) resume(); }');
  });
  // cloud_54 RUN 4, API 31 and 34 (P4): the engine stopped = «playing» in silence for 3 minutes, then eleven steps skipped in 1 ms
  it('Android: an engine that died is noticed, opened again and says the same step; two steps running that fail = paused', () => {
    const e = readFileSync('android/app/src/main/java/info/inok/app/Speech.java', 'utf8');
    expect(e).toMatch(/tts\.isSpeaking\(\) \|\| spot != seen/);
    expect(e).toMatch(/if \(gone\) \{.*open\(engine\); \}/);
    expect(e).toMatch(/if \(\+\+lost > 1\) \{ lost = 0;[^}]*halt\(false\); return; \}/);
    expect(e).toContain('if (!force) lost = 0;');
    expect(e).toContain('clock.removeCallbacks(watch)');
  });
  it('Android: the media keys are handled by the session itself (RUN CARD 5: routed to us, not acted on)', () => {
    const j = readFileSync('android/app/src/main/java/info/inok/app/ReadAloudService.java', 'utf8');
    expect(j).toContain('public boolean onMediaButtonEvent(Intent i)');
    for (const k of ['KEYCODE_MEDIA_PAUSE', 'KEYCODE_MEDIA_PLAY', 'KEYCODE_MEDIA_PLAY_PAUSE', 'KEYCODE_HEADSETHOOK', 'KEYCODE_MEDIA_NEXT']) expect(j).toContain(`KeyEvent.${k}`);
    expect(j).toContain('silent(playing)'); // the own-uid track that makes this session the media-button session
  });
});


describe('CD S406 (2): a failed step\'s one retry is per step, not per number', () => {
  const j = readFileSync('android/app/src/main/java/info/inok/app/Speech.java', 'utf8');
  it('the step is set ONLY through to(), and to() forgets the retry', () => {
    expect(j).toMatch(/private void to\(int i\) \{ index = [^}]*retried = -1; \}/);
    const rest = j.replace(/private void to\(int i\) \{[^}]*\}/, '');
    expect(rest).not.toMatch(/\bindex\s*(=|\+\+|\+=)(?!=)/);
  });
  // cloud_54 (A-308 I1 - I4, A-309 S7): the iPhone's buffers go on from the very place after a pause (nothing said anew); the audio service's own
  // events never leave «playing» in silence, and the person's pause during a call is final. The Android half of «goes on» = SpeechCutTest (JUnit).
  it('iPhone: a pause keeps the buffers, a changed output / a reset service / a dead engine never play in silence', () => {
    const sw = readFileSync('ios/App/App/InokSpeechPlugin.swift', 'utf8');
    const f = (name: string) => sw.slice(sw.indexOf(`func ${name}(`), sw.indexOf('func ', sw.indexOf(`func ${name}(`) + 5));
    expect(f('doPause')).toContain('player.pause()');
    expect(f('doPause')).not.toMatch(/stop\(|gen \+= 1/);
    expect(f('doPause')).toMatch(/pausedByInterruption = false; guard/);
    expect(f('doResume')).toMatch(/if !again && \(scheduled > played \|\| !written\) \{ startIfLinked\(\)/);
    expect(f('interrupted')).toMatch(/self\.doPause\(\); self\.pausedByInterruption = true/);
    expect(f('interrupted')).toContain('.shouldResume');
    expect(sw).toContain('.AVAudioEngineConfigurationChange');
    expect(sw).toContain('mediaServicesWereResetNotification');
    expect(f('startIfLinked')).toMatch(/catch \{[^]*tell\("paused"\)/);
  });
  it('Android: a resume goes on from the sentence of the word said last, a new step forgets it', () => {
    const j = readFileSync('android/app/src/main/java/info/inok/app/Speech.java', 'utf8');
    expect(j).toMatch(/onRangeStart\(String id, int start, int end, int frame\)/);
    expect(j).toMatch(/SpeechCut\.sentenceStart\(p, spot\)/);
    expect(j).toMatch(/private void to\(int i\) \{[^}]*spot = -1/);
    expect(j).toContain('goes on from'); // the device check S7 reads it
  });
});
