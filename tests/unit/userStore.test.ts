import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { openWasmDb } from '@/data/db/wasmDb';
import { ensureSchema, getMeta, moveUserTables, USER_DB, USER_TABLES } from '@/data/db/schema';
import { userDbFile } from '@/data/db/nativeDb';
import { listFavourites, toggleFavourite } from '@/data/repo/monasteries';
import { listVisited } from '@/data/repo/visited';
import { listSaved, listPlaces } from '@/data/repo/reading';
import { resetData } from '@/data/repo/resetData';
import type { Db } from '@/data/db/types';

/** cloud_49 (A-232 (1), SPEC T1): the person's own data moves from «inok» into its own database «inok_user» (the only one the system
 *  backup takes). The v1.0.21 fixture = the own tables' DDL of tag v1.0.21 + rows (tests/unit/fixtures/db_v1021.sql). */
const V1021 = readFileSync('tests/unit/fixtures/db_v1021.sql', 'utf8');
const OLD = { favourite: 3, visited: 2, article_rating: 1, comment_hidden: 1, saved_article: 1, reading: 2 } as const;

async function v1021(opts: { user?: boolean } = {}): Promise<Db> {
  const db = await openWasmDb(opts);
  await db.exec(V1021); // unqualified CREATE = main («inok»), as 1.0.21 made them
  return db;
}
const tablesIn = async (db: Db, schema: string) =>
  new Set((await db.query<{ name: string }>(`SELECT name FROM ${schema}.sqlite_master WHERE type = 'table'`)).map((r) => r.name));
const count = async (db: Db, t: string) => Number((await db.query<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`))[0].n);

describe('T1: the own tables in «inok_user»', () => {
  it('a v1.0.21 database: every own row copied, counts verified, the old tables dropped from «inok» only after', async () => {
    const db = await v1021();
    await ensureSchema(db);
    const main = await tablesIn(db, 'main');
    const user = await tablesIn(db, USER_DB);
    for (const t of USER_TABLES) {
      expect(main.has(t), `${t} left in inok`).toBe(false);
      expect(user.has(t), `${t} in inok_user`).toBe(true);
      expect(await count(db, `${USER_DB}.${t}`), t).toBe(OLD[t]);
    }
    // the app's own queries (unqualified names) read the moved rows, in the same order as before
    expect(await listFavourites(db)).toEqual([5, 98, 37]);
    expect(await listVisited(db)).toEqual([1, 37]);
    expect((await listSaved(db)).map((a) => a.id)).toEqual([3641]);
    expect((await listPlaces(db)).map((p) => p.id)).toEqual([1714, 3641]);
    // the directory side stays where it was (meta: the install id of App Attest is NOT the person's data to restore)
    expect(await getMeta(db, 'install_id')).toBe('fixture-install');
    expect(main.has('meta')).toBe(true);
  });

  it('runs twice (the next start) = the same counts, no doubled row', async () => {
    const db = await v1021();
    await ensureSchema(db);
    await ensureSchema(db);
    for (const t of USER_TABLES) expect(await count(db, `${USER_DB}.${t}`), t).toBe(OLD[t]);
  });

  it('a crash after the copy, before the drop: the re-run copies nothing twice and then drops', async () => {
    const db = await v1021();
    await db.exec(`CREATE TABLE ${USER_DB}.favourite(code INTEGER PRIMARY KEY, added_at INTEGER NOT NULL)`);
    await db.run(`INSERT INTO ${USER_DB}.favourite SELECT * FROM main.favourite`); // the half-done first start
    await ensureSchema(db);
    expect(await count(db, `${USER_DB}.favourite`)).toBe(3);
    expect((await tablesIn(db, 'main')).has('favourite')).toBe(false);
  });

  it('a failed check keeps the old table (it still answers) - nothing is lost; the next start tries again', async () => {
    const db = await v1021();
    // a new table that cannot take house 37: the copy misses one row -> the check fails
    await db.exec(`CREATE TABLE ${USER_DB}.visited(code INTEGER PRIMARY KEY CHECK(code < 10), at INTEGER NOT NULL)`);
    await ensureSchema(db);
    expect((await tablesIn(db, 'main')).has('visited')).toBe(true);
    expect(await listVisited(db)).toEqual([1, 37]); // main is searched first: the person still sees both marks
    const r = await moveUserTables(db);
    expect(r).toEqual([{ table: 'visited', old: 2, copied: 1, missing: 1, dropped: false }]);
  });

  it('a fresh install: the own tables are created in «inok_user» only; a new star lands there', async () => {
    const db = await openWasmDb();
    await ensureSchema(db);
    expect([...(await tablesIn(db, 'main'))].filter((t) => (USER_TABLES as readonly string[]).includes(t))).toEqual([]);
    await toggleFavourite(db, 37);
    expect(await count(db, `${USER_DB}.favourite`)).toBe(1);
  });

  it('the ATTACH refused by the device: the own tables stay in «inok» exactly as 1.0.21 (nothing moved, nothing lost)', async () => {
    const db = await v1021({ user: false });
    expect(db.userAttached).toBe(false);
    await ensureSchema(db);
    expect(await listFavourites(db)).toEqual([5, 98, 37]);
    expect((await tablesIn(db, 'main')).has('favourite')).toBe(true);
  });

  it('A-132 reset_data leaves «inok_user» whole', async () => {
    const db = await v1021();
    await ensureSchema(db);
    await resetData(db);
    for (const t of USER_TABLES) expect(await count(db, `${USER_DB}.${t}`), t).toBe(OLD[t]);
  });

  it('the native file name: beside «inok», named as the plugin names its own (the backup rules name it)', () => {
    expect(userDbFile('file:///data/user/0/info.inok.app/databases/inokSQLite.db')).toBe('/data/user/0/info.inok.app/databases/inok_userSQLite.db');
    expect(userDbFile('file:///var/mobile/Containers/Data/Application/X%20Y/Library/CapacitorDatabase/inokSQLite.db'))
      .toBe('/var/mobile/Containers/Data/Application/X Y/Library/CapacitorDatabase/inok_userSQLite.db');
  });
});
