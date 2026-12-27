import type { Db, Row, SqlValue } from './types';
import { USER_DB } from './schema';
import { txQueue, writeKept } from './txQueue';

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
    // cloud_52 T1 (A-270 (1c)): a statement outside a transaction ends by the PLUGIN's rule (8.1.1 Database.java runSQL / Database.swift): its
    // own short transaction is committed only when `last_insert_rowid()` is not -1 - so every browser and unit test sees what a phone sees
    async run(sql, params = []) {
      await tx.statement(async (inTx) => {
        if (inTx) { db.exec({ sql, bind: params }); return; }
        db.exec('BEGIN');
        try { db.exec({ sql, bind: params }); } catch (e) { db.exec('ROLLBACK'); throw e; }
        const lastId = Number(db.selectValue('SELECT last_insert_rowid()'));
        db.exec(lastId === -1 ? 'ROLLBACK' : 'COMMIT');
        writeKept(lastId, sql);
      });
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
