import { ungzip } from 'pako';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import type { Db } from '@/data/db/types';
import { getMeta, setMeta } from '@/data/db/schema';
import { cacheGet, cacheSet } from '@/data/repo/cache';
import { dataSource } from '@/data/source';
import { sha256Hex, ChecksumError } from '@/data/api/exportLoader';
import { isNative } from '@/native/platform';
import { markNoBackup } from '@/native/noBackup';
import { withoutPilcrows } from './pilcrow';
import { SCRIPTURE_DIR, type BibleManifest, type Chapter, type Forms, type IntroPack, type ListKey, type Pack, type Parallels, type TextKey, type Titla } from './types';

/**
 * cloud_49 T9 (A-220 (4)(5), A-225 (1)): the six texts INSIDE the app.
 * - BUNDLED: the build put each pack (gz, sha256 = the manifest's `version`) into the app (scripts/bundle_bible.mjs) - offline from the first start.
 * - UNPACKED on the FIRST open of a text (pako, never DecompressionStream - Android 8 / iOS 15): one JSON file per book in the Scripture folder
 *   (out of every backup - re-derivable); the OS cleared it -> unpacked again; a new app version with newer packs -> unpacked again.
 * - FRESH: at most once per 6 h the live manifest; per UNPACKED text the chapters whose hash moved are fetched (`bible/chapter`, one after
 *   another) and KEPT (they win over the bundled chapter); more than 40 of one text -> the whole pack (sha checked) and its changed chapters
 *   kept. A kept chapter whose hash equals the bundled one again is dropped. Offline: the bundled / kept text, silently.
 * - THE LISTS (cloud_52 T9, A-289: `forms_<text>`, `titla`, `parallels`, the intros): bundled the same way, renewed WHOLE by the same request.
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
export const useScriptureFiles = (f: ScriptureFiles): void => { files = f; books.clear(); unpacking.clear(); bundledMan = null; lists.clear(); };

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
async function readPack<T = Pack>(gz: Uint8Array, version: string): Promise<T> {
  const got = await sha256Hex(gz);
  if (got !== version.toLowerCase()) throw new ChecksumError(`pack sha256 ${got} != ${version}`);
  return JSON.parse(ungzip(gz, { to: 'string' })) as T;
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
/** ONE rule: the kept correction wins over the bundled chapter; the paragraph sign leaves the words here, for every reader of them (A-316 (3)) */
const pickChapter = (fix: Chapter | undefined, book: Record<string, Chapter> | null, ch: number): Chapter | null => {
  const c = fix ?? book?.[String(ch)];
  return c ? withoutPilcrows(c) : null;
};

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
  await refreshLists(db, live, man);
  return kept;
}

// ---- A-289: the lists. One rule for all of them: the kept one while the app's own is the one it replaced, else the app's own.
interface ListOf { forms: Forms; titla: Titla; parallels: Parallels; intro: IntroPack }
export type AnyList = ListKey | 'intro';
type ListType<K extends AnyList> = K extends `forms_${string}` ? Forms : K extends keyof ListOf ? ListOf[K] : never;
/** the kept list: its version, the slot (file) it lies in, the version of the app's own when it was fetched */
type KeptList = { version: string; slot: 0 | 1; over: string };
const listKey = (key: AnyList) => `bible:list:${key}`;
const listPath = (key: AnyList, slot: number) => `${SCRIPTURE_DIR}/lists/${key}.${slot}.json`;
const listVersion = (m: BibleManifest, key: AnyList): string | undefined => (key === 'intro' ? m.intro?.version : m.data?.find((x) => x.key === key)?.version);
const isMap = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
/** the shape of a list, before it is put in place */
export function listShape(key: AnyList, j: unknown): boolean {
  if (!isMap(j)) return false;
  if (key === 'titla') return Object.keys(j).length > 0 && Object.values(j).every((x) => typeof x === 'string');
  if (key === 'parallels') return isMap(j.places) && Object.values(j.places).every((x) => Array.isArray(x) && x.length === 2 && x.every(Array.isArray));
  if (key === 'intro') return isMap(j.Mt);
  return Array.isArray(j.families) && j.families.length > 0 && j.families.every((x) => typeof x === 'string');
}
const keptList = async (db: Db, key: AnyList, own: string | undefined): Promise<KeptList | null> => {
  const k = (await cacheGet<KeptList>(db, listKey(key)))?.value;
  return k && k.over === (own ?? '') ? k : null; // a new app version brought another list -> its own
};
const lists = new Map<AnyList, { version: string; p: Promise<unknown> }>(); // read once per version
/** THE list `key` as this phone has it + its version; null = neither the app nor the phone has it (never an error of the reader's) */
export async function listOf<K extends AnyList>(db: Db, key: K): Promise<{ version: string; list: ListType<K> } | null> {
  const own = listVersion(await bundledManifest(), key);
  const kept = await keptList(db, key, own);
  const version = kept?.version ?? own;
  if (!version) return null;
  let hit = lists.get(key);
  if (hit?.version !== version) {
    hit = { version, p: (async () => {
      if (kept) try { const j: unknown = JSON.parse(await fs().read(listPath(key, kept.slot)) ?? ''); if (listShape(key, j)) return j; } catch { /* the OS cleared the folder: the app's own */ }
      return own ? readPack<unknown>(await dataSource().bibleBundled(key), own) : null;
    })() };
    const mine = hit; mine.p.catch(() => { if (lists.get(key) === mine) lists.delete(key); });
    lists.set(key, mine);
  }
  const list = await hit.p as ListType<K> | null;
  return list ? { version, list } : null;
}
/** the renewal: only the lists whose version is neither the kept one nor the app's own; written beside, then put in place by ONE row */
async function refreshLists(db: Db, live: BibleManifest, man: BibleManifest): Promise<void> {
  const rows: [AnyList, string][] = [...(live.data ?? []).map((x): [AnyList, string] => [x.key, x.version]), ...(live.intro?.version ? [['intro', live.intro.version] as [AnyList, string]] : [])];
  for (const [key, version] of rows) {
    const own = listVersion(man, key);
    if (!own) continue; // a list this app does not know
    try {
      if (version === own) { if ((await cacheGet(db, listKey(key)))) await db.run('DELETE FROM cache WHERE key = ?', [listKey(key)]); continue; }
      const kept = await keptList(db, key, own);
      if (kept?.version === version || (key.startsWith('forms_') && !(await isUnpacked(db, key.slice(6) as TextKey)))) continue;
      const j = await readPack<unknown>(await dataSource().biblePack(key), version);
      if (!listShape(key, j)) continue;
      const slot = kept?.slot === 0 ? 1 : 0;
      await fs().write(listPath(key, slot), JSON.stringify(j));
      if (isNative()) void markNoBackup(undefined, [SCRIPTURE_DIR]);
      await cacheSet(db, listKey(key), { version, slot, over: own } satisfies KeptList);
    } catch { /* refused, cut or broken: the old one stays */ }
  }
}

/** «Про книгу»: the intros (small - read whole, kept in memory) */
export async function intros(db: Db): Promise<IntroPack> {
  const r = await listOf(db, 'intro');
  if (!r) throw new Error('no intros');
  return r.list;
}
