// cloud_49 T16 (A-229, A-231 (1)): the INPUT strings of the TEST recordings - nothing here reaches the app or a store page.
// csg Mt 5:3-12 from the bundled pack: (a) with the stress marks (U+0301) kept, (b) marks stripped; in both «ѽ» / «ѿ» -> «от».
// grc Mt 5:3-12 converted to MONOTONIC by the rule below. Output: scripts/tts_1022_inputs.json (read by the device scripts).
//   node scripts/tts_research.mjs [fixtures-dir]        (default fixtures/ - the same packs as public/bundled/bible)
// Monotonic rule (documented for CD, refine with him): NFD; breathings U+0313 / U+0314 and iota subscript U+0345 dropped; circumflex U+0342
// and grave U+0300 -> acute U+0301; a word keeps only its FIRST acute (enclitic accents dropped); words of <= 3 letters carry no accent
// (the monosyllable rule approximated by length, as the spec says); diaeresis U+0308 kept; NFC.
import { gunzipSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = process.argv[2] || 'fixtures';
const pack = (k) => JSON.parse(gunzipSync(readFileSync(join(DIR, `bible_${k}.json.gz`))).toString('utf8'));
const verses = (p) => p.books.Mt['5'].verses.filter((v) => v.v >= 3 && v.v <= 12);
const ot = (s) => s.replace(/[ѽѿ]/g, 'от').replace(/[ѼѾ]/g, 'От');

export function monotonic(s) {
  return s.split(/(\s+)/).map((w) => {
    let d = w.normalize('NFD').replace(/[̓̔ͅ]/g, '').replace(/[͂̀]/g, '́');
    let seen = false;
    d = d.replace(/́/g, () => (seen ? '' : ((seen = true), '́')));
    const letters = d.replace(/[^\p{L}]/gu, '').length;
    if (letters <= 3) d = d.replace(/́/g, '');
    return d.normalize('NFC');
  }).join('');
}

if (process.argv[1] && process.argv[1].endsWith('tts_research.mjs')) {
  const csg = verses(pack('csg')); const grc = verses(pack('grc'));
  const join1 = (vs, f) => vs.map((v) => v.parts.map(f).join(' ')).join(' ');
  const items = [
    { name: 'csg_marks', tag: 'ru-RU', text: ot(join1(csg, (x) => x.text)) },
    { name: 'csg_plain', tag: 'ru-RU', text: ot(join1(csg, (x) => x.text_plain)).normalize('NFD').replace(/́/g, '').normalize('NFC') },
    { name: 'grc_mono', tag: 'el-GR', text: monotonic(join1(grc, (x) => x.text)) },
  ];
  const out = { what: 'cloud_49 T16 test recordings - inputs (Mt 5:3-12); NOT published, NOT in the app', made: new Date().toISOString().slice(0, 10), items };
  writeFileSync('scripts/tts_1022_inputs.json', JSON.stringify(out, null, 1) + '\n');
  for (const i of items) console.log(i.name, i.tag, i.text.length, i.text.slice(0, 80));
}
