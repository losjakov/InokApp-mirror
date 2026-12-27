import { movePlaceRow } from '@/data/bible/place';
import type { Db } from './types';

export const SCHEMA_VERSION = 15; // 15 (cloud_49, A-232 (1) / T1): the person's own tables move to the attached «inok_user» (USER_TABLES); 2: channel.sort; 3: R-10 card fields; 4: channel sort per language + place (R-13); 5: channel avatar (R-16);
// 6: canonical units (R-11); 7: the address in the search (A-23 #4: FTS column + norm_all; a re-import fills it);
// 8: the head's birth date (R-22) + the «Контакти» block (R-21, table `contacts`) + the eparchy page (R-15, PLAN 7)
// 9: the eparchy's own site (R-23, A-25 #4); 13 (cloud_47, R-68): the eparchy's monasteries page + social pages;
// 14 (cloud_48, A-197 / A-198): the covers' sha256 + the house's social pages
// 10: a house's square list thumbnail (R-25, A-29)
// 11: the card's SORT (R-31, A-44: the lavras first in every name-sorted list)
// 12: the list search indexes the head's PERSON only (A-145, cloud_43; no columns - a re-import refills the index)

/** FTS mode decided at first run: trigram (typos + substrings), plain fts5 (whole-word prefix), or LIKE only. */
export type FtsMode = 'trigram' | 'fts5' | 'none';

/** The directory tables: rebuilt as `<name>_new` by the import and swapped in by RENAME (readers never see a gap). */
export const DIRECTORY_TABLES = ['oblast', 'eparchy', 'channel', 'dictionary', 'monastery', 'contacts'] as const;

export const directoryDdl = (suffix = ''): string => `
CREATE TABLE IF NOT EXISTS oblast${suffix}(id INTEGER PRIMARY KEY, name_uk TEXT, name_ru TEXT, name_en TEXT);
CREATE TABLE IF NOT EXISTS eparchy${suffix}(id INTEGER PRIMARY KEY, name_uk TEXT, name_ru TEXT, name_en TEXT, site_url TEXT,
  residents INTEGER, wiki_url TEXT, image_url TEXT, image_w INTEGER, image_h INTEGER, credit_json TEXT, about_uk TEXT, about_ru TEXT, about_en TEXT, own_site_url TEXT,
  monasteries_page TEXT, social_json TEXT);
CREATE TABLE IF NOT EXISTS channel${suffix}(id INTEGER PRIMARY KEY, monastery_code INTEGER, title_uk TEXT, title_ru TEXT, title_en TEXT,
  youtube_channel_id TEXT, youtube_url TEXT, push_topic TEXT, sort_uk INTEGER, sort_ru INTEGER, sort_en INTEGER,
  eparchy_id INTEGER, oblast_id INTEGER, avatar_url TEXT, avatar_sha256 TEXT);
CREATE TABLE IF NOT EXISTS dictionary${suffix}(lang TEXT, key TEXT, value TEXT, PRIMARY KEY(lang, key));
CREATE TABLE IF NOT EXISTS contacts${suffix}(id INTEGER PRIMARY KEY, json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS monastery${suffix}(
  code INTEGER PRIMARY KEY, site_url TEXT NOT NULL,
  name_uk TEXT NOT NULL, name_ru TEXT, name_en TEXT,
  short_uk TEXT, short_ru TEXT, short_en TEXT,
  official_uk TEXT, official_ru TEXT, official_en TEXT,
  type TEXT, object_type INTEGER, subordination INTEGER, status TEXT,
  eparchy_id INTEGER, oblast_id INTEGER,
  town_uk TEXT, town_ru TEXT, town_en TEXT,
  address_uk TEXT, address_ru TEXT, address_en TEXT,
  lat REAL, lon REAL,
  phones_json TEXT NOT NULL, email TEXT, website TEXT,
  head_uk TEXT, head_ru TEXT, head_en TEXT, head_born_uk TEXT, head_born_ru TEXT, head_born_en TEXT,
  head_role_uk TEXT, head_role_ru TEXT, head_role_en TEXT, head_document_uk TEXT, head_document_ru TEXT, head_document_en TEXT,
  founded_uk TEXT, founded_ru TEXT, founded_en TEXT, revival_uk TEXT, revival_ru TEXT, revival_en TEXT, links_json TEXT,
  parent_code INTEGER, parent_division_uk TEXT, parent_division_ru TEXT, parent_division_en TEXT, units_uk TEXT, units_ru TEXT, units_en TEXT,
  cover_url TEXT, cover_w INTEGER, cover_h INTEGER, cover_large_url TEXT, thumb_url TEXT, thumb_sha256 TEXT, cover_sha256 TEXT, cover_large_sha256 TEXT, social_json TEXT,
  has_gallery INTEGER NOT NULL DEFAULT 0, photo_count INTEGER NOT NULL DEFAULT 0, gallery_url TEXT,
  history_uk TEXT, history_ru TEXT, history_en TEXT, history_sources_json TEXT,
  has_stream INTEGER NOT NULL DEFAULT 0, sort INTEGER,
  norm_name TEXT NOT NULL, norm_town TEXT, norm_eparchy TEXT, norm_oblast TEXT, norm_head TEXT, norm_all TEXT NOT NULL,
  updated_at TEXT
);
`;

/** Indexes live on the final table name only (an index is dropped with its table; recreated after the RENAME). */
export const MONASTERY_INDEXES = `
CREATE INDEX IF NOT EXISTS ix_monastery_eparchy ON monastery(eparchy_id);
CREATE INDEX IF NOT EXISTS ix_monastery_oblast ON monastery(oblast_id);
CREATE INDEX IF NOT EXISTS ix_monastery_type ON monastery(type);
CREATE INDEX IF NOT EXISTS ix_monastery_geo ON monastery(lat, lon);
`;

/** The directory side of «inok» (re-downloadable, excluded from the system backup). NO «;» inside a `--` line of this SQL: the native plugin
 *  cuts the text at «;» + end of line, and a chunk that is only a comment = «Execute: not an error (code 0)» (emulator 44615766139: the start
 *  crashed after the first import) - unit `schemaDdl` pins it. */
const DDL = `
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
${directoryDdl()}
${MONASTERY_INDEXES}
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS cache(key TEXT PRIMARY KEY, json TEXT NOT NULL, fetched_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS article(id INTEGER NOT NULL, lang TEXT NOT NULL, kind TEXT, published_at TEXT, json TEXT NOT NULL,
  fetched_at INTEGER NOT NULL, PRIMARY KEY(id, lang));
CREATE INDEX IF NOT EXISTS ix_article_date ON article(lang, published_at);
`;

/** cloud_49 (A-232 (1), SPEC T1): the person's OWN data = its own small database «inok_user», ATTACHED to the «inok» connection under
 *  this name, so every query keeps its unqualified table names (SQLite looks in main, then the attached database). Only this file goes
 *  into the system backup (android/app/src/main/res/xml/backup_*.xml; iOS: the other files carry «do not back up»). Kept by an import and
 *  by A-132's reset. «Обрані» (cloud_01), «Я тут був» (cloud_41, A-133), the saved articles and the reading places (cloud_42, A-141), the
 *  person's own ratings and hidden comments; T18 (A-232 (1)): the quotes and their comments - born here (nothing to move, not in USER_TABLES);
 *  cloud_51 T10 (A-264 (1)): the bookmarks - born here too. */
export const USER_DB = 'inok_user';
export const USER_TABLES = ['favourite', 'visited', 'saved_article', 'reading', 'article_rating', 'comment_hidden'] as const;

export const userDdl = (schema: string): string => `
CREATE TABLE IF NOT EXISTS ${schema}favourite(code INTEGER PRIMARY KEY, added_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ${schema}visited(code INTEGER PRIMARY KEY, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ${schema}article_rating(id INTEGER PRIMARY KEY, value INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ${schema}comment_hidden(id INTEGER PRIMARY KEY, hidden_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ${schema}saved_article(id INTEGER PRIMARY KEY, lang TEXT NOT NULL, json TEXT NOT NULL, saved_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ${schema}reading(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, snap TEXT NOT NULL, anchor INTEGER NOT NULL DEFAULT 0,
  frac REAL NOT NULL DEFAULT 0, pct INTEGER NOT NULL DEFAULT 0, started INTEGER NOT NULL DEFAULT 0, finished INTEGER NOT NULL DEFAULT 0,
  dismissed INTEGER NOT NULL DEFAULT 0, opened_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ${schema}quote(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, created INTEGER NOT NULL, anchor TEXT NOT NULL, akey TEXT NOT NULL,
  quoted_text TEXT NOT NULL, source_title TEXT NOT NULL, lang TEXT NOT NULL, text_key TEXT, removed_mark INTEGER NOT NULL DEFAULT 0,
  place TEXT NOT NULL DEFAULT '', site_url TEXT NOT NULL DEFAULT '', sort_key TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS ${schema}quote_akey ON quote(akey);
CREATE TABLE IF NOT EXISTS ${schema}quote_comment(id INTEGER PRIMARY KEY, quote_id INTEGER NOT NULL, created INTEGER NOT NULL, edited INTEGER, text TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ${schema}bookmark(id INTEGER PRIMARY KEY, name TEXT NOT NULL, color INTEGER NOT NULL, scope TEXT, book TEXT NOT NULL, ch INTEGER NOT NULL,
  v INTEGER NOT NULL, created INTEGER NOT NULL, moved_at INTEGER NOT NULL, prev TEXT, portion INTEGER NOT NULL DEFAULT 0, rule TEXT, day TEXT, day_from TEXT);
`;

export interface MoveResult { table: string; old: number; copied: number; missing: number; dropped: boolean }

/** v1.0.21 -> 1.0.22: each own table still in «inok» is copied into «inok_user» (INSERT OR IGNORE on its primary key - a re-run after a
 *  crash never doubles a row), then VERIFIED (every old row's key present in the new table), and only then dropped from «inok». A
 *  failed check keeps the old table (it still answers the queries: main is searched first) and the next start tries again. */
export async function moveUserTables(db: Db): Promise<MoveResult[]> {
  const inMain = new Set((await db.query<{ name: string }>("SELECT name FROM main.sqlite_master WHERE type = 'table'")).map((r) => r.name));
  const out: MoveResult[] = [];
  for (const t of USER_TABLES) {
    if (!inMain.has(t)) continue;
    const info = await db.query<{ name: string; pk: number }>(`PRAGMA main.table_info(${t})`);
    const have = new Set((await db.query<{ name: string }>(`PRAGMA ${USER_DB}.table_info(${t})`)).map((c) => c.name));
    const cols = info.map((c) => c.name).filter((c) => have.has(c)).join(', ');
    const keys = info.filter((c) => c.pk > 0).map((c) => c.name);
    await db.transaction(async () => {
      await db.run(`INSERT OR IGNORE INTO ${USER_DB}.${t}(${cols}) SELECT ${cols} FROM main.${t}`);
    });
    const n = async (sql: string) => Number((await db.query<{ n: number }>(sql))[0]?.n ?? 0);
    const old = await n(`SELECT COUNT(*) AS n FROM main.${t}`);
    const copied = await n(`SELECT COUNT(*) AS n FROM ${USER_DB}.${t}`);
    const missing = await n(`SELECT COUNT(*) AS n FROM main.${t} a WHERE NOT EXISTS (SELECT 1 FROM ${USER_DB}.${t} b WHERE ${keys.map((k) => `b.${k} = a.${k}`).join(' AND ')})`);
    const dropped = missing === 0 && copied >= old;
    if (dropped) await db.exec(`DROP TABLE main.${t}`);
    out.push({ table: t, old, copied, missing, dropped });
  }
  return out;
}

const FTS_COLUMNS = 'code UNINDEXED, name, town, eparchy, oblast, head, address';

export const ftsDdl = (mode: FtsMode, suffix = ''): string =>
  `CREATE VIRTUAL TABLE IF NOT EXISTS monastery_fts${suffix} USING fts5(${FTS_COLUMNS}, tokenize='${mode === 'trigram' ? 'trigram' : 'unicode61'}');`;

async function detectFts(db: Db): Promise<FtsMode> {
  for (const mode of ['trigram', 'fts5'] as const) {
    try {
      await db.exec(ftsDdl(mode));
      return mode;
    } catch {
      /* try the next mode */
    }
  }
  return 'none';
}

export async function getMeta(db: Db, key: string): Promise<string | null> {
  const r = await db.query<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key]);
  return r[0]?.value ?? null;
}

export async function setMeta(db: Db, key: string, value: string): Promise<void> {
  await db.run('INSERT OR REPLACE INTO meta(key, value) VALUES (?, ?)', [key, value]);
}

/** The R-10 card fields (contract §2, 31.10): three languages each + the links as JSON. */
export const R10_COLUMNS = ['head_role_uk', 'head_role_ru', 'head_role_en', 'head_document_uk', 'head_document_ru', 'head_document_en',
  'founded_uk', 'founded_ru', 'founded_en', 'revival_uk', 'revival_ru', 'revival_en', 'links_json'];

/** The R-11 canonical-unit fields: the child's word in brackets per language, the parent's unit codes per language (JSON). */
export const R11_COLUMNS = ['parent_division_uk', 'parent_division_ru', 'parent_division_en', 'units_uk', 'units_ru', 'units_en'];

/** Columns each schema step adds to a table created by an older app: `[version, table, column, type]`. */
const ADDED: [number, string, string, string][] = [
  ...R10_COLUMNS.map((c): [number, string, string, string] => [3, 'monastery', c, 'TEXT']),
  ...['sort_uk', 'sort_ru', 'sort_en', 'eparchy_id', 'oblast_id'].map((c): [number, string, string, string] => [4, 'channel', c, 'INTEGER']),
  [5, 'channel', 'avatar_url', 'TEXT'],
  [5, 'channel', 'avatar_sha256', 'TEXT'],
  [6, 'monastery', 'parent_code', 'INTEGER'],
  ...R11_COLUMNS.map((c): [number, string, string, string] => [6, 'monastery', c, 'TEXT']),
  ...['head_born_uk', 'head_born_ru', 'head_born_en'].map((c): [number, string, string, string] => [8, 'monastery', c, 'TEXT']),
  ...['residents', 'image_w', 'image_h'].map((c): [number, string, string, string] => [8, 'eparchy', c, 'INTEGER']),
  ...['wiki_url', 'image_url', 'credit_json', 'about_uk', 'about_ru', 'about_en'].map((c): [number, string, string, string] => [8, 'eparchy', c, 'TEXT']),
  [9, 'eparchy', 'own_site_url', 'TEXT'],
  [10, 'monastery', 'thumb_url', 'TEXT'],
  [10, 'monastery', 'thumb_sha256', 'TEXT'],
  [11, 'monastery', 'sort', 'INTEGER'],
  [13, 'eparchy', 'monasteries_page', 'TEXT'], // R-68 (cloud_47, T7)
  [13, 'eparchy', 'social_json', 'TEXT'],
  [14, 'monastery', 'cover_sha256', 'TEXT'], // A-197 (2) (cloud_48, T8)
  [14, 'monastery', 'cover_large_sha256', 'TEXT'],
  [14, 'monastery', 'social_json', 'TEXT'], // A-198 (T9)
];

/** Schema upgrades for a database created by an older app: the missing columns are added (the app reads the tables before
 *  the next import) and the stored export_version is forgotten, so the next sync re-imports even an unchanged export and the
 *  new columns get their values. Idempotent. */
async function migrate(db: Db): Promise<void> {
  const have = Number((await getMeta(db, 'schema_version')) ?? '1');
  if (have === SCHEMA_VERSION) return;
  for (const t of new Set(ADDED.filter(([v]) => v > have).map(([, t]) => t))) {
    const cols = new Set((await db.query<{ name: string }>(`PRAGMA table_info(${t})`)).map((c) => c.name));
    for (const [v, tt, c, type] of ADDED) if (v > have && tt === t && !cols.has(c)) await db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${type}`);
  }
  await db.run("DELETE FROM meta WHERE key = 'export_version'");
  await setMeta(db, 'schema_version', String(SCHEMA_VERSION));
}

/** The own tables: in «inok_user» when the adapter attached it (moving v1.0.21's tables over), else in «inok» as before 1.0.22 (an
 *  ATTACH refused by the device = nothing lost, the app works as 1.0.21 did; the boot line says which). */
async function ensureUserStore(db: Db): Promise<void> {
  if (!db.userAttached) {
    await db.exec(userDdl(''));
    await movePlaceRow(db, '');
    console.info('InokBoot: user store in inok (attach refused)');
    return;
  }
  await db.exec(userDdl(`${USER_DB}.`));
  if ((await db.query("SELECT 1 FROM main.sqlite_master WHERE type = 'table' AND name = 'reading'")).length) await movePlaceRow(db, 'main.');
  const moved = await moveUserTables(db);
  await movePlaceRow(db, `${USER_DB}.`);
  if (moved.length) console.info(`InokBoot: user store moved ${moved.map((m) => `${m.table}=${m.old}/${m.copied}${m.dropped ? '' : ' KEPT'}`).join(' ')}`);
}

/** Creates the schema if absent and records the FTS mode once (`meta.fts`). Idempotent. */
export async function ensureSchema(db: Db): Promise<FtsMode> {
  await db.exec(DDL);
  await ensureUserStore(db);
  let mode = (await getMeta(db, 'fts')) as FtsMode | null;
  if (!mode) {
    mode = await detectFts(db);
    await setMeta(db, 'fts', mode);
    await setMeta(db, 'schema_version', String(SCHEMA_VERSION));
  } else if (mode !== 'none') {
    await db.exec(ftsDdl(mode)); // idempotent; in-memory DBs start empty every time
  }
  await migrate(db);
  return mode;
}
