// voice_check.js - cloud_50 T6 (A-249) device check, ONE source for emu_chapter.sh (Android) and ios_sim_tour.sh a3_cloud50 (iPhone).
// The native voices of uk / ru / en (Android: every engine; iOS: Apple's, novelty / Personal Voice out); a reading started with the first
// en voice (answer «ok»; the native log line «InokSpeech start voice=<id> ... now=<id>» is the proof of the voice used); a voice that is not
// on the phone -> «missing» (the app then clears the pick). -> «uk=.. ru=.. en=.. engines=.. pick=.. gone=.. id=..»
(async () => {
  const S = window.Capacitor.Plugins.InokSpeech;
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const words = { channel: 'c', app: 'a', play: 'p', pause: 'p', prev: 'p', next: 'n', stop: 's' };
  const n = {}; let first = null; const engines = new Set();
  for (const l of ['uk', 'ru', 'en']) {
    const r = await S.voices({ lang: l }).catch((e) => ({ voices: [], err: e.message }));
    n[l] = r.err ? 'error ' + r.err : r.voices.length;
    (r.voices || []).forEach((v) => engines.add(v.engine || 'apple'));
    if (l === 'en') first = (r.voices || [])[0] || null;
  }
  let pick = 'no en voice';
  if (first) {
    const r = await S.start({ paras: ['One, two, three.'], index: 0, lang: 'en', rate: 1, title: 'voice check', words, voice: { id: first.id, engine: first.engine } }).catch((e) => ({ voice: 'error ' + e.message }));
    pick = r && r.voice; await wait(2500); await S.stop();
  }
  const g = await S.start({ paras: ['One.'], index: 0, lang: 'en', rate: 1, title: 'voice check', words, voice: { id: 'inok.no.such.voice' } }).catch((e) => ({ voice: 'error ' + e.message }));
  await wait(800); await S.stop();
  return 'uk=' + n.uk + ' ru=' + n.ru + ' en=' + n.en + ' engines=' + engines.size + ' pick=' + pick + ' gone=' + (g && g.voice) + ' id=' + (first ? first.id : '-');
})()
