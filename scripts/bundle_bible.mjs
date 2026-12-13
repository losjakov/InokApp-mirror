// bundle_bible.mjs - cloud_49 T9 (A-220 (4)(5) / A-225 (1)): THE build step that puts the site's New Testament INTO the app.
// GET bible/manifest + bible/pack?text=<key> for each text of the manifest (uk ru en cs csg grc) + bible/pack?text=intro (the public X-Inok-App
// key, contract §1, R-81); sha256 of each gz == its manifest `version` (intro: `intro.version`), the gz is a pack of that text -> written
// UNTOUCHED (gzip) to public/bundled/bible/ (Vite copies public/ into dist/ -> the APK and the iOS bundle). Any HTTP error, a bad sha, a pack
// of another text -> exit 1: the build is RED, never a stale or a half set. Every release build bundles the texts current at build time.
//   node scripts/bundle_bible.mjs                -> public/bundled/bible/{manifest.json, <key>.json.gz.bin, intro.json.gz.bin}
//   node scripts/bundle_bible.mjs --fixtures     -> fixtures/bible_manifest.json + fixtures/bible_<key>.json.gz (the test suite's copy)
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { APP_KEY, BUNDLED_SUFFIX } from './bundle_export.mjs';

export const API = 'https://inok.info/api/app/v1/';
const headers = { 'X-Inok-App': APP_KEY, 'User-Agent': 'InokApp-build (bundle_bible)' };
export const sha256 = (b) => createHash('sha256').update(b).digest('hex');

/** one pack, verified against the manifest's version; returns the gz bytes */
export async function fetchPack(key, version, fetchFn = fetch) {
  const r = await fetchFn(`${API}bible/pack?text=${key}`, { headers });
  if (!r.ok) throw new Error(`bible/pack?text=${key}: HTTP ${r.status}`);
  const gz = Buffer.from(await r.arrayBuffer());
  const sha = sha256(gz);
  if (sha !== String(version).toLowerCase()) throw new Error(`bible/pack?text=${key}: sha256 ${sha} != manifest ${version}`);
  let j;
  try { j = JSON.parse(gunzipSync(gz).toString('utf8')); } catch { throw new Error(`bible/pack?text=${key}: not a gzip of JSON`); }
  if (key === 'intro' ? typeof j !== 'object' || !j || !j.Mt : j.text !== key || !j.books) throw new Error(`bible/pack?text=${key}: not the pack of ${key}`);
  return gz;
}

/** the manifest + every pack; `names(key)` = the file name of a pack, `man` = the manifest's file name */
export async function bundleBible({ out, man, names }, fetchFn = fetch, log = console.log) {
  const r = await fetchFn(`${API}bible/manifest`, { headers });
  if (!r.ok) throw new Error(`bible/manifest: HTTP ${r.status}`);
  const text = await r.text();
  let m;
  try { m = JSON.parse(text); } catch { throw new Error('bible/manifest: not JSON'); }
  if (m.format !== 1 || !Array.isArray(m.texts) || m.texts.length === 0 || !m.intro?.version) throw new Error('bible/manifest: not format 1 with texts + intro');
  const packs = [];
  for (const t of m.texts) packs.push([t.key, await fetchPack(t.key, t.version, fetchFn)]); // one after another (the request bucket, contract §1)
  packs.push(['intro', await fetchPack('intro', m.intro.version, fetchFn)]);
  await mkdir(out, { recursive: true });
  await writeFile(`${out}/${man}`, text);
  for (const [k, gz] of packs) await writeFile(`${out}/${names(k)}`, gz);
  const total = packs.reduce((n, [, gz]) => n + gz.length, 0);
  log(`bundled bible ${m.version}: ${packs.map(([k, gz]) => `${k} ${gz.length}`).join(', ')}; ${total} b gz in all`);
  return { m, packs, total };
}

export const TARGETS = {
  app: { out: 'public/bundled/bible', man: 'manifest.json', names: (k) => `${k}.json.gz${BUNDLED_SUFFIX}` },
  fixtures: { out: 'fixtures', man: 'bible_manifest.json', names: (k) => `bible_${k}.json.gz` },
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  bundleBible(process.argv.includes('--fixtures') ? TARGETS.fixtures : TARGETS.app).catch((e) => { console.error(`::error::${e.message}`); process.exit(1); });
}
