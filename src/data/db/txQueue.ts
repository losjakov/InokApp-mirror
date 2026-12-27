/**
 * cloud_50 (ios 49259353708: «cannot start a transaction within a transaction» - the quotes restore met the app's own start-up write):
 * ONE rule for both databases - a second transaction WAITS for the first (it used to throw «nested transaction»), and a BEGIN refused because
 * a single statement's own short transaction is still open is tried again (5 x 200 ms). `begin/commit/rollback` = the engine's own calls.
 * A single statement outside a transaction joins the same line (`statement`): the iOS plugin wraps each one in its own BEGIN..COMMIT and two
 * at once collided («Run: Failed in runSQL ... within a transaction», ios walk 49259353708 - the quote add then failed).
 */
export type TxEngine = { begin(): Promise<void>; commit(): Promise<void>; rollback(): Promise<void>;
  /** an orphan transaction (none of ours is open - every write is in this line) closed by COMMIT: the iOS plugin left its own statement
   *  transaction open (ios 49280404871: a run answered lastId -1, every later BEGIN refused for the rest of the launch) */
  recover?(): Promise<void> };
/**
 * cloud_52 T1 (A-270): the plugin (8.1.1 Database.java runSQL, Database.swift) commits a single statement ONLY when it answers a lastId other
 * than -1; else it is rolled back (Android) or left open (iOS) with NO error - v1.0.24 lost every delete after a chapter that way (its place row
 * had the id -1). Such an answer is a failed write: said aloud, never silence. No table of ours may hold the id -1 (unit a270).
 */
export function writeKept(lastId: number | undefined, sql: string): void {
  if (lastId !== -1) return;
  const e = new Error(`write lost (lastId -1): ${sql.replace(/\s+/g, ' ').slice(0, 80)}`);
  console.error(`InokDb: ${e.message}`);
  throw e;
}
export const BUSY_TRIES = 5;
export const BUSY_MS = 200;
const busy = (e: unknown) => /within a transaction/i.test(String((e as { message?: string })?.message ?? e));

export function txQueue(engine: TxEngine, sleep = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))) {
  let tail: Promise<unknown> = Promise.resolve();
  let open = false;
  // the first refusal waits (a statement's own short transaction may still be closing); a second one closes the orphan
  const heal = async (i: number) => { if (i >= 1 && engine.recover) await engine.recover().catch(() => undefined); await sleep(BUSY_MS); };
  const begin = async () => {
    for (let i = 0; ; i++) {
      try { await engine.begin(); return; } catch (e) { if (!busy(e) || i >= BUSY_TRIES - 1) throw e; await heal(i); }
    }
  };
  const retry = async <T,>(fn: () => Promise<T>): Promise<T> => {
    for (let i = 0; ; i++) {
      try { return await fn(); } catch (e) { if (!busy(e) || i >= BUSY_TRIES - 1) throw e; await heal(i); }
    }
  };
  const line = <T,>(fn: () => Promise<T>): Promise<T> => {
    const p = tail.then(fn, fn);
    tail = p.catch(() => undefined);
    return p;
  };
  const one = async (fn: () => Promise<void>) => {
    await begin();
    open = true;
    try { await fn(); await engine.commit(); } catch (e) { await engine.rollback(); throw e; } finally { open = false; }
  };
  return {
    /** true while a transaction runs: a statement now is part of it (the engine must not open its own) */
    get open() { return open; },
    transaction(fn: () => Promise<void>): Promise<void> {
      return line(() => one(fn));
    },
    /** one statement: inside the open transaction = at once (part of it); else in the line, a busy refusal tried again */
    statement<T>(fn: (inTx: boolean) => Promise<T>): Promise<T> {
      return open ? fn(true) : line(() => retry(() => fn(false)));
    },
  };
}
