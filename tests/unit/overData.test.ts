import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { userDdl } from '@/data/db/schema';

/** cloud_52 (SPEC §5): scripts/db_over.py judges «old -> new data» on the emulator (tags over21 / over24): its rows must fit the app's real tables,
 *  a lost or a changed row must be a fault, and only the reader's place may change its id (-1 -> -2, A-270). */
describe('old data -> the new build (scripts/db_over.py, scripts/emu_over.sh)', () => {
  it('its own test: a row lost, a row changed, a place left at -1 = faults', () => {
    expect(execFileSync('python3', ['-I', 'scripts/db_over.py', '--self-test'], { encoding: 'utf8' })).toMatch(/self-test: ok/);
  });
  it('every column it writes stands in the app\'s table', () => {
    const src = readFileSync('scripts/db_over.py', 'utf8'); const d = new DatabaseSync(':memory:'); d.exec(userDdl(''));
    const own = JSON.parse(execFileSync('python3', ['-I', '-c', `import json, runpy; m = runpy.run_path('scripts/db_over.py'); print(json.dumps({'own': m['OWN'], 'rows': {t: sorted(r[0]) for t, r in m['ROWS'].items()}}))`], { encoding: 'utf8' })) as { own: string[]; rows: Record<string, string[]> };
    const tables = (d.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name);
    expect([...own.own].sort(), 'a new table of the person\'s = a new row here').toEqual(tables.sort());
    for (const [t, cols] of Object.entries(own.rows)) expect((d.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name)).toEqual(expect.arrayContaining(cols));
    expect(src).toContain("'reader.v1'");
  });
});
