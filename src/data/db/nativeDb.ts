import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite';
import type { Db, Row, SqlValue } from './types';
import { USER_DB } from './schema';
import { txQueue, writeKept } from './txQueue';

const DB_NAME = 'inok';

/** @capacitor-community/sqlite on the device (Android bundles its own SQLite via sqlcipher-android). */
export async function openNativeDb(): Promise<Db> {
  const sqlite = new SQLiteConnection(CapacitorSQLite);
  const consistent = (await sqlite.checkConnectionsConsistency()).result ?? false;
  const exists = (await sqlite.isConnection(DB_NAME, false)).result ?? false;
  const conn: SQLiteDBConnection =
    consistent && exists
      ? await sqlite.retrieveConnection(DB_NAME, false)
      : await sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false);
  await openRetryingLock(conn);
  const userAttached = await attachUser(conn);
  const file = await conn.getUrl().then((u) => decodeURIComponent((u.url ?? '').replace(/^file:\/\//, '')) || undefined, () => undefined);
  const tx = txQueue({ begin: () => conn.beginTransaction().then(() => undefined), commit: () => conn.commitTransaction().then(() => undefined),
    rollback: () => conn.rollbackTransaction().then(() => undefined), recover: () => conn.execute('COMMIT;', false).then(() => undefined) });
  return {
    userAttached,
    file,
    async exec(sql) {
      await tx.statement((inTx) => conn.execute(sql, !inTx));
    },
    async run(sql, params = []) {
      await tx.statement(async (inTx) => {
        const r = await conn.run(sql, params as any[], !inTx);
        if (!inTx) writeKept(r.changes?.lastId, sql);
      });
    },
    async query<T extends object = Row>(sql: string, params: SqlValue[] = []) {
      const r = await conn.query(sql, params as any[]);
      return (r.values ?? []) as T[];
    },
    transaction: (fn) => tx.transaction(fn),
    async close() {
      await sqlite.closeConnection(DB_NAME, false);
    },
  };
}

/** cloud_50 RUN 9 (API 34): a re-created activity's old connection may still be finishing a statement when the new bridge opens; MainActivity
 *  ends it on its own thread, so a «database is locked» open is tried again a few times instead of leaving the home blank. */
const LOCK_RETRIES = 4;
async function openRetryingLock(conn: SQLiteDBConnection): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      await conn.open();
      return;
    } catch (e) {
      if (i >= LOCK_RETRIES || !/locked/i.test(String(e))) throw e;
      console.warn(`InokBoot: database locked on open, try ${i + 2} of ${LOCK_RETRIES + 1}`);
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

/** cloud_49 (A-232 (1), T1): «inok_user» = the file beside «inok» named as the plugin names its own (`<name>SQLite.db`: Android
 *  databases/, iOS Library/CapacitorDatabase/), so the backup rules can name it. ATTACH cannot run inside a transaction -> execute(.., false).
 *  Already attached (a second open of the same connection) = fine. A refusal is logged and the own tables stay in «inok». */
export const userDbFile = (mainUrl: string): string =>
  decodeURIComponent(mainUrl.replace(/^file:\/\//, '')).replace(/inokSQLite\.db$/, `${USER_DB}SQLite.db`);

async function attachUser(conn: SQLiteDBConnection): Promise<boolean> {
  try {
    const list = await conn.query('PRAGMA database_list');
    if ((list.values ?? []).some((r: { name?: string }) => r.name === USER_DB)) return true;
    const url = (await conn.getUrl()).url ?? '';
    const file = userDbFile(url);
    if (!file.endsWith(`${USER_DB}SQLite.db`)) throw new Error(`unexpected database url ${url}`);
    await conn.execute(`ATTACH DATABASE '${file.replace(/'/g, "''")}' AS ${USER_DB}`, false);
    console.info(`InokBoot: user store attached ${USER_DB}SQLite.db`);
    return true;
  } catch (e) {
    console.warn(`InokBoot: user store attach refused: ${String(e).slice(0, 160)}`);
    return false;
  }
}
