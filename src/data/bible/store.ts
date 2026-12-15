import { ungzip } from 'pako';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import type { Db } from '@/data/db/types';
import { getMeta, setMeta } from '@/data/db/schema';
import { cacheGet, cacheSet } from '@/data/repo/cache';
import { dataSource } from '@/data/source';
import { sha256Hex, ChecksumError } from '@/data/api/exportLoader';
import { isNative } from '@/native/platform';
import { markNoBackup } from '@/native/noBackup';
import { SCRIPTURE_DIR, type BibleManifest, type Chapter, type IntroPack, type Pack, type TextKey } from './types';

/**
 * cloud_49 T9 (A-220 (4)(5), A-225 (1)): the six texts INSIDE the app.
 * - BUNDLED: the build put each pack (gz, sha256 = the manifest's `version`) into the app (scripts/bundle_bible.mjs) - offline from the first start.
 * - UNPACKED on the FIRST open of a text (pako, never DecompressionStream - Android 8 / iOS 15): one JSON file per book in the Scripture folder
 *   (out of every backup - re-derivable); the OS cleared it -> unpacked again; a new app version with newer packs -> unpacked again.
 * - FRESH: at most once per 6 h the live manifest; per UNPACKED text the chapters whose hash moved are fetched (`bible/chapter`, one after
 *   another) and KEPT (they win over the bundled chapter); more than 40 of one text -> the whole pack (sha checked) and its changed chapters
 *   kept. A kept chapter whose hash equals the bundled one again is dropped. Offline: the bundled / kept text, silently.
 */
export const FRESH_EVERY_MS = 6 * 3600_000;
export const WHOLE_PACK_OVER = 40;

/** the folder's files: the device (Filesystem, Directory.Data) or memory (the browser ring, unit tests) */
export interface ScriptureFiles { read(path: string): Promise<string | null>; write(path: string, data: string): Promise<void>; clear(): Promise<void> }
export const memFiles = (): ScriptureFiles => {
  const m = new Map<string, string>();
  return { read: async (p) => m.get(p) ?? null, write: async (p, d) => { m.set(p, d); }, clear: async () => { m.clear(); } };
};
const deviceFiles: ScriptureFiles = {
  async read(path) {
    try { return (await Filesystem.readFile({ path, directory: Directory.Data, encoding: Encoding.UTF8 })).data as string; } catch { return null; }
  },
  async write(path, data) { await Filesystem.writeFile({ path, data, directory: Directory.Data, encoding: Encoding.UTF8, recursive: true }); },
  clear: () => Filesystem.rmdir({ path: SCRIPTURE_DIR, directory: Directory.Data, recursive: true }).then(() => undefined, () => undefined),
};
let files: ScriptureFiles | null = null;
const fs = (): ScriptureFiles => (files ??= isNative() ? deviceFiles : memFiles());
/** tests: a fresh folder */
export const useScriptureFiles = (f: ScriptureFiles): void => { files = f; books.clear(); unpacking.clear(); bundledMan = null; introPack = null; };

let bundledMan: Promise<BibleManifest> | null = null;
/** the manifest the build put into the app (its versions and chapter hashes = the bundled texts) */
export function bundledManifest(): Promise<BibleManifest> {
  bundledMan ??= dataSource().bibleBundled('manifest').then((b) => JSON.parse(new TextDecoder().decode(b)) as BibleManifest);
  bundledMan.catch(() => { bundledMan = null; });
  return bundledMan;
}

const unpackedKey = (key: TextKey) => `bible:unpacked:${key}`;
const fixKey = (key: TextKey, code: string, ch: number) => `bible:fix:${key}:${code}.${ch}`;
const bookPath = (key: TextKey, code: string) => `${SCRIPTURE_DIR}/${key}/${code}.json`;
type Fix = { hash: string; chapter: Chapter };

/** a gz pack verified against `version` and parsed */
async function readPack(gz: Uint8Array, version: string): Promise<Pack> {
  const got = await sha256Hex(gz);
  if (got !== version.toLowerCase()) throw new ChecksumError(`pack sha256 ${got} != ${version}`);
  return JSON.parse(ungzip(gz, { to: 'string' })) as Pack;
}

const unpacking = new Map<TextKey, Promise<void>>();
/** unpack the bundled pack of `key` into the folder (one file per book); once at a time per text */
export function unpack(db: Db, key: TextKey): Promise<void> {
  let p = unpacking.get(key);
  if (!p) {
    p = (async () => {
      const man = await bundledManifest();
      const t = man.texts.find((x) => x.key === key);
      if (!t) throw new Error(`no text ${key}`);
      const pack = await readPack(await dataSource().bibleBundled(key), t.version);
      for (const [code, chs] of Object.entries(pack.books)) await fs().write(bookPath(key, code), JSON.stringify(chs));
      if (isNative()) void markNoBackup(undefined, [SCRIPTURE_DIR]); // iOS: the (new) folder out of the backup
      await cacheSet(db, unpackedKey(key), t.version);
      for (const code of Object.keys(pack.books)) books.delete(`${key}|${code}`);
    })().finally(() => unpacking.delete(key));
    unpacking.set(key, p);
  }
  return p;
}

/** true when `key` is unpacked from THIS app's bundled pack */
export async function isUnpacked(db: Db, key: TextKey): Promise<boolean> {
  const [v, man] = await Promise.all([cacheGet<string>(db, unpackedKey(key)), bundledManifest()]);
  return !!v && v.value === man.texts.find((x) => x.key === key)?.version;
}

const books = new Map<string, Record<string, Chapter>>(); // the last books read (memory)
export async function bookOf(db: Db, key: TextKey, code: string, unpacked = false): Promise<Record<string, Chapter> | null> {
  const mk = `${key}|${code}`;
  const hit = books.get(mk);
  if (hit) return hit;
  if (!unpacked && !(await isUnpacked(db, key))) await unpack(db, key);
  let raw = await fs().read(bookPath(key, code));
  if (raw == null) { await unpack(db, key); raw = await fs().read(bookPath(key, code)); } // the OS cleared the folder: unpacked again
  if (raw == null) return null;
  const b = JSON.parse(raw) as Record<string, Chapter>;
  if (books.size > 12) books.delete(books.keys().next().value!);
  books.set(mk, b);
  return b;
}

/** THE chapter of a text: the kept correction, else the unpacked bundled one; null = no such chapter */
export async function chapterOf(db: Db, key: TextKey, code: string, ch: number): Promise<Chapter | null> {
  const fix = await cacheGet<Fix>(db, fixKey(key, code, ch));
  return pickChapter(fix?.value?.chapter, fix?.value?.chapter ? null : await bookOf(db, key, code), ch);
}
/** ONE rule: the kept correction wins over the bundled chapter */
const pickChapter = (fix: Chapter | undefined, book: Record<string, Chapter> | null, ch: number): Chapter | null => fix ?? book?.[String(ch)] ?? null;

/** cloud_50 T4 (RUN 10, API 31: the cold first search 1875 ms): the WHOLE text for the search's index - the kept corrections in ONE query,
 *  each book read once - never a query per chapter (a native bridge round trip each). (code, ch) -> the chapter, by the same rule. */
export async function textChapters(db: Db, key: TextKey): Promise<(code: string, ch: number) => Promise<Chapter | null>> {
  const p = fixKey(key, '', 0).slice(0, -2); // «bible:fix:<key>:»
  const rows = await db.query<{ key: string; json: string }>('SELECT key, json FROM cache WHERE substr(key, 1, ?) = ?', [p.length, p]);
  if (!(await isUnpacked(db, key))) await unpack(db, key); // once for the text, not per book
  const fixes = new Map<string, Chapter>();
  for (const r of rows) { try { const f = JSON.parse(r.json) as Fix; if (f?.chapter) fixes.set(r.key.slice(p.length), f.chapter); } catch { /* a broken row = the bundled chapter */ } }
  return async (code, ch) => pickChapter(fixes.get(`${code}.${ch}`), fixes.has(`${code}.${ch}`) ? null : await bookOf(db, key, code, true), ch);
}

/** the hash the phone holds for a chapter: the kept correction's, else the bundled one's */
async function keptHash(db: Db, man: BibleManifest, key: TextKey, ck: string): Promise<string | undefined> {
  const [code, ch] = ck.split('.');
  return (await cacheGet<Fix>(db, fixKey(key, code, Number(ch))))?.value.hash ?? man.texts.find((t) => t.key === key)?.chapters[ck];
}

/**
 * The fresh corrections (A-220 (5)): at most once per 6 h; only the texts this phone has unpacked; returns the chapters kept this time.
 * Never throws (offline / a refused request = nothing kept, the next start tries again after the 6 h).
 */
export async function refreshTexts(db: Db, now: number = Date.now()): Promise<number> {
  const last = Number(await getMeta(db, 'bible:checked')) || 0;
  if (now - last < FRESH_EVERY_MS) return 0;
  let live: BibleManifest;
  try { live = await dataSource().bibleManifest(); } catch { return 0; }
  await setMeta(db, 'bible:checked', String(now));
  const man = await bundledManifest();
  let kept = 0;
  for (const t of live.texts) {
    if (!(await isUnpacked(db, t.key))) continue;
    const bundled = man.texts.find((x) => x.key === t.key)?.chapters ?? {};
    const moved: string[] = [];
    for (const [ck, h] of Object.entries(t.chapters)) {
      const [code, ch] = ck.split('.');
      if (h === bundled[ck]) { // the bundled chapter is current: a kept one is dropped
        if ((await cacheGet<Fix>(db, fixKey(t.key, code, Number(ch))))) await db.run('DELETE FROM cache WHERE key = ?', [fixKey(t.key, code, Number(ch))]);
        continue;
      }
      if ((await keptHash(db, man, t.key, ck)) !== h) moved.push(ck);
    }
    if (!moved.length) continue;
    try {
      if (moved.length > WHOLE_PACK_OVER) {
        const pack = await readPack(await dataSource().biblePack(t.key), t.version);
        for (const ck of moved) {
          const [code, ch] = ck.split('.');
          const c = pack.books[code]?.[ch];
          if (c) { await cacheSet(db, fixKey(t.key, code, Number(ch)), { hash: t.chapters[ck], chapter: c } satisfies Fix); kept++; }
        }
      } else {
        for (const ck of moved) { // one after another (the request bucket)
          const [code, ch] = ck.split('.');
          const a = await dataSource().bibleChapter(t.key, code, Number(ch));
          await cacheSet(db, fixKey(t.key, code, Number(ch)), { hash: a.hash || t.chapters[ck], chapter: { verses: a.verses, zachala: a.zachala } } satisfies Fix);
          kept++;
        }
      }
    } catch { /* offline mid-way: what was kept stays, the rest next time */ }
  }
  return kept;
}

let introPack: Promise<IntroPack> | null = null;
/** «Про книгу»: the bundled intro pack (small - read whole, kept in memory) */
export function intros(): Promise<IntroPack> {
  introPack ??= Promise.all([bundledManifest(), dataSource().bibleBundled('intro')]).then(async ([m, gz]) => {
    const got = await sha256Hex(gz);
    if (got !== m.intro.version.toLowerCase()) throw new ChecksumError(`intro sha256 ${got} != ${m.intro.version}`);
    return JSON.parse(ungzip(gz, { to: 'string' })) as IntroPack;
  });
  introPack.catch(() => { introPack = null; });
  return introPack;
}
