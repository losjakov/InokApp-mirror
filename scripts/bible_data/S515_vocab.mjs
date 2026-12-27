// S513 A-286: the words of the texts with their verses' numbers (for a table of forms), and what the engine's stems join today
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
const C = 'D:/Developer/ClodeDesctopProjects/InokSite/tmp/cd'; const A = C + '/S507_app'; const S = await import('file:///' + C + '/S513_search.mjs');
const partT = (p) => (typeof p === 'string' ? p : p.text_plain ?? p.text ?? p.t ?? '');
const verses = (k) => { const j = JSON.parse(gunzipSync(readFileSync(`${C}/S515_packs/bible_${k}.json.gz`)).toString('utf8')); const r = []; const walk = (x, code, ch) => { if (!x || typeof x !== 'object') return; if (Array.isArray(x.verses)) { for (const v of x.verses) if (!v.supplied) r.push({ code: x.code ?? x.book ?? code, ch: x.ch ?? x.chapter ?? ch, v: v.v, raw: v.parts.map(partT).join(' ') }); return; } for (const [a, b] of Object.entries(x)) walk(b, /^[0-9]?[A-Za-z]+$/.test(a) ? a : code, /^\d+$/.test(a) ? +a : ch); }; walk(j, null, null); return r; };
mkdirSync(C + '/S515_vocab', { recursive: true }); const out = [];
for (const k of ['uk', 'ru', 'en', 'cs', 'csg', 'grc']) { const I = S.buildIndex(k, verses(k)); const o = {}; for (const [w, l] of I.inv) o[w] = l; writeFileSync(`${C}/S515_vocab/${k}.json`, JSON.stringify(o)); out.push(`${k} слов ${I.vocab.size}`); }
console.log(out.join("; "));
