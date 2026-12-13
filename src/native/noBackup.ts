import { registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { isIos } from './platform';
import { CLEAR_DIR, KEEP_DIR, LEGACY_DIR } from '@/data/photos/store';
import { SCRIPTURE_DIR } from '@/data/bible/types';

/**
 * cloud_49 (A-232 (1), SPEC T1) - iOS: what the app can download again never goes into the iCloud backup / a new iPhone's copy. The
 * Capacitor SQLite plugin keeps its files in Documents (its default `databaseLocation`), the photos live in Documents too (Directory.Data)
 * - both are backed up unless marked. Marked here: the directory database «inok» (+ its SQLite side files), the photo folders and (cloud_49 T9) the
 * Scripture folder. NOT marked: «inok_user» (the person's own data - backed up on purpose) and Preferences.
 * ONE native method (InokWidgetsPlugin.swift `noBackup`, the existing Inok bridge - DRY); re-run after each folder is created (covers.ts).
 * Android needs none of this: its include-only rules (res/xml/backup_rules.xml, data_extraction_rules.xml) name what goes.
 */
export const NO_BACKUP_DIRS: readonly string[] = [KEEP_DIR, CLEAR_DIR, LEGACY_DIR, SCRIPTURE_DIR];
export const SQLITE_SIDE = ['', '-journal', '-wal', '-shm'] as const;

export interface NoBackupResult { set: string[]; absent: string[] }
const Native = registerPlugin<{ noBackup(o: { paths: string[] }): Promise<NoBackupResult> }>('InokWidgets');

/** the absolute paths to mark: the database file (+ side files) and the folders (as Filesystem resolves Directory.Data) */
export async function noBackupPaths(dbFile: string | undefined, dirs: readonly string[] = NO_BACKUP_DIRS,
  uri: (path: string) => Promise<string> = async (path) => (await Filesystem.getUri({ path, directory: Directory.Data })).uri): Promise<string[]> {
  const out: string[] = dbFile ? SQLITE_SIDE.map((s) => dbFile + s) : [];
  for (const d of dirs) {
    try { out.push(decodeURIComponent((await uri(d)).replace(/^file:\/\//, ''))); } catch { /* not resolvable: skipped */ }
  }
  return out;
}

/** iOS only; never throws (a backup flag is no reason to stop the app). Returns what the native side set, for the boot line / the ring. */
export async function markNoBackup(dbFile: string | undefined, dirs: readonly string[] = NO_BACKUP_DIRS): Promise<NoBackupResult | null> {
  if (!isIos()) return null;
  try {
    const r = await Native.noBackup({ paths: await noBackupPaths(dbFile, dirs) });
    console.info(`InokBoot: no-backup set ${r.set.length} absent ${r.absent.length}`);
    if (dbFile) (globalThis as { __inokNoBackup?: NoBackupResult }).__inokNoBackup = r; // the boot's answer, read back by the iOS ring
    return r;
  } catch (e) {
    console.warn('InokNoBackup:', e instanceof Error ? e.message : String(e));
    return null;
  }
}
