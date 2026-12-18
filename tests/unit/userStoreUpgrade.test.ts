import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { userDdl } from '@/data/db/schema';

/** cloud_51 (SPEC §5 «old -> new data», pre-mortem 10): 10024 over a 1.0.23 «inok_user» - the old db has no `bookmark` table; the app's open
 *  runs `userDdl` (IF NOT EXISTS) -> the table is born, the quotes / readings already there are untouched; a second open changes nothing.
 *  The real SQLite of Node (node:sqlite) in a child process: the plugin's engine on the phone is SQLite too. */
const run = (sql: string[]): string => execFileSync(process.execPath, ['--no-warnings', '-e', `
  const { DatabaseSync } = require('node:sqlite'); const d = new DatabaseSync(':memory:'); const sql = ${JSON.stringify(sql)};
  for (const s of sql.slice(0, -1)) d.exec(s); console.log(JSON.stringify(d.prepare(sql[sql.length - 1]).all()));`], { encoding: 'utf8' });
// the 1.0.23 store = today's DDL without the bookmark table (born in 1.0.24), with one quote in it
const OLD = userDdl('').replace(/CREATE TABLE IF NOT EXISTS bookmark\([^;]*\);/, '')
  + "INSERT INTO quote(id, kind, created, anchor, akey, quoted_text, source_title, lang) VALUES (1, 'scripture', 1, 'mt.5.3', 'k', 'Блаженні вбогі духом', 'Мф. 5:3', 'uk');";

describe('a 1.0.23 user store opened by 10024', () => {
  it('the old schema has no bookmark table; after the open: bookmark exists, the quote row kept; twice = the same', () => {
    expect(JSON.parse(run([OLD, "SELECT name FROM sqlite_master WHERE name = 'bookmark'"]))).toEqual([]);
    const after = JSON.parse(run([OLD, userDdl(''), userDdl(''), "SELECT (SELECT count(*) FROM sqlite_master WHERE name = 'bookmark') AS bm, (SELECT quoted_text FROM quote WHERE id = 1) AS q"]));
    expect(after).toEqual([{ bm: 1, q: 'Блаженні вбогі духом' }]);
  });
});
