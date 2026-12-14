import { describe, expect, it } from 'vitest';
import { openWasmDb } from '@/data/db/wasmDb';
import { txQueue } from '@/data/db/txQueue';

// cloud_50 (ios 49259353708): the quotes restore met the app's own start-up write - «cannot start a transaction within a transaction».
describe('transactions wait for each other', () => {
  it('two transactions at once: both commit, one after the other (was: «nested transaction»)', async () => {
    const db = await openWasmDb();
    await db.exec('CREATE TABLE t(v INTEGER)');
    const order: string[] = [];
    const a = db.transaction(async () => { order.push('a1'); await new Promise((r) => setTimeout(r, 30)); await db.run('INSERT INTO t VALUES (1)'); order.push('a2'); });
    const b = db.transaction(async () => { order.push('b1'); await db.run('INSERT INTO t VALUES (2)'); order.push('b2'); });
    await Promise.all([a, b]);
    expect(order).toEqual(['a1', 'a2', 'b1', 'b2']);
    expect((await db.query<{ n: number }>('SELECT count(*) AS n FROM t'))[0].n).toBe(2);
  });
  it('a failed transaction rolls back and the next one still runs', async () => {
    const db = await openWasmDb();
    await db.exec('CREATE TABLE t(v INTEGER)');
    const a = db.transaction(async () => { await db.run('INSERT INTO t VALUES (1)'); throw new Error('x'); });
    const b = db.transaction(async () => { await db.run('INSERT INTO t VALUES (2)'); });
    await expect(a).rejects.toThrow('x');
    await b;
    expect((await db.query<{ v: number }>('SELECT v FROM t')).map((r) => r.v)).toEqual([2]);
  });
  it('a BEGIN refused «within a transaction» is tried again', async () => {
    let refusals = 2; const log: string[] = [];
    const q = txQueue({ begin: async () => { if (refusals-- > 0) throw new Error('cannot start a transaction within a transaction'); log.push('begin'); },
      commit: async () => { log.push('commit'); }, rollback: async () => { log.push('rollback'); } }, async () => undefined);
    await q.transaction(async () => { log.push('work'); });
    expect(log).toEqual(['begin', 'work', 'commit']);
  });
  it('single statements never overlap (the iOS plugin wraps each in its own BEGIN), and join an open transaction at once', async () => {
    let busyNow = 0, overlap = 0; const seen: boolean[] = [];
    const q = txQueue({ begin: async () => undefined, commit: async () => undefined, rollback: async () => undefined }, async () => undefined);
    const st = (ms: number) => q.statement(async (inTx) => { seen.push(inTx); if (busyNow++) overlap++; await new Promise((r) => setTimeout(r, ms)); busyNow--; });
    await Promise.all([st(20), st(5), st(10)]);
    expect(overlap).toBe(0);
    await q.transaction(async () => { await st(1); });
    expect(seen).toEqual([false, false, false, true]);
  });
  it('an orphan transaction (none of ours open) is closed by recover, then BEGIN goes through', async () => {
    let orphan = true; const log: string[] = [];
    const q = txQueue({ begin: async () => { if (orphan) throw new Error('cannot start a transaction within a transaction'); log.push('begin'); },
      commit: async () => { log.push('commit'); }, rollback: async () => { log.push('rollback'); },
      recover: async () => { orphan = false; log.push('recover'); } }, async () => undefined);
    await q.transaction(async () => { log.push('work'); });
    expect(log).toEqual(['recover', 'begin', 'work', 'commit']);
  });
});
