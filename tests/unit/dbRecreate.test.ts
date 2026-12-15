import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** cloud_50 RUN 9 (mirror emulator 49418654132, API 34 google_apis): 2.7 s into the first start the system re-created MainActivity
 * (runtime overlays applied: «ctl.start idmap2d», «Activity paused» -> «onActivityCreated» with no new START) while the first import held
 * a transaction on the OLD bridge's connection; the new bridge's open waited and failed («database is locked ... PRAGMA journal_mode»),
 * the home stayed a spinner. An activity can always be re-created (asset paths cannot be declared in configChanges), so: MainActivity
 * ends the old connection ON the old plugin thread (a transaction belongs to its thread) before the bridge dies, and the JS open retries a
 * lock a few times instead of giving up. */
describe('a re-created activity never leaves the database locked', () => {
  const main = readFileSync('android/app/src/main/java/info/inok/app/MainActivity.java', 'utf8');
  it('MainActivity.onDestroy ends the old SQLite connection on the plugin thread, then super.onDestroy', () => {
    const body = main.slice(main.indexOf('public void onDestroy()'));
    expect(body).toMatch(/closeDatabaseOnPluginThread\(\);[\s\S]*?super\.onDestroy\(\);/);
    expect(main).toMatch(/bridge\.execute\(/);
    expect(main).toMatch(/isTransactionActive\(DB_NAME\)[\s\S]*?rollbackTransaction\(DB_NAME\)[\s\S]*?closeConnection\(DB_NAME, false\)/);
  });
  it('the plugin field read by reflection exists in the pinned plugin (and Capacitor keeps Plugin members from R8)', () => {
    const p = readFileSync('node_modules/@capacitor-community/sqlite/android/src/main/java/com/getcapacitor/community/database/sqlite/CapacitorSQLitePlugin.java', 'utf8');
    expect(p).toMatch(/private CapacitorSQLite implementation;/);
    expect(main).toMatch(/getDeclaredField\("implementation"\)/);
    expect(readFileSync('node_modules/@capacitor/android/capacitor/proguard-rules.pro', 'utf8')).toMatch(/-keep public class \* extends com\.getcapacitor\.Plugin \{ \*; \}/);
  });
  it('the JS open retries «database is locked» (the old thread may still finish its statement)', () => {
    const js = readFileSync('src/data/db/nativeDb.ts', 'utf8');
    expect(js).toMatch(/locked/);
    expect(js).toMatch(/LOCK_RETRIES/);
  });
});
