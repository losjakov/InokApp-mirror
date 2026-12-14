import type { Db, Row, SqlValue } from './types';
import { USER_DB } from './schema';
import { txQueue } from './txQueue';

type Sqlite3 = any;
let modulePromise: Promise<Sqlite3> | null = null;

async function loadSqlite3(): Promise<Sqlite3> {
  if (!modulePromise) {
    modulePromise = import('@sqlite.org/sqlite-wasm').then((m: any) => m.default());
  }
  return modulePromise;
}

/** sqlite-wasm in the main thread: in-memory. Used by the browser build (fixtures mode) and by unit tests. */
export async function openWasmDb(opts: { user?: boolean } = {}): Promise<Db> {
  const sqlite3 = await loadSqlite3();
  const db = new sqlite3.oo1.DB(':memory:', 'c');
  // cloud_49 (T1): the own database, in memory too (the native adapter attaches the file); `user: false` = the refused-ATTACH path
  const userAttached = opts.user !== false;
  if (userAttached) db.exec(`ATTACH DATABASE ':memory:' AS ${USER_DB}`);
  const tx = txQueue({ begin: async () => { db.exec('BEGIN'); }, commit: async () => { db.exec('COMMIT'); }, rollback: async () => { db.exec('ROLLBACK'); } });
  const api: Db = {
    userAttached,
    async exec(sql) {
      db.exec(sql);
    },
    async run(sql, params = []) {
      db.exec({ sql, bind: params });
    },
    async query<T extends object = Row>(sql: string, params: SqlValue[] = []) {
      const rows: T[] = [];
      db.exec({ sql, bind: params, rowMode: 'object', callback: (r: T) => rows.push({ ...r }) });
      return rows;
    },
    transaction: (fn) => tx.transaction(fn),
    async close() {
      db.close();
    },
  };
  return api;
}
