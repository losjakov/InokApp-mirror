import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

/** cloud_49 (A-232 (1), SPEC T1) - iOS: the directory db + its side files and the photo folders are marked «do not back up»; the own
 *  database «inok_user» never. Android: nothing (its include-only rules). The Swift side reads the flag back (the ring prints it). */
const calls: { paths: string[] }[] = [];
let ios = true;
vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({ noBackup: async (o: { paths: string[] }) => { calls.push(o); return { set: o.paths.map((p) => `${p.split('/').pop()}=true`), absent: [] }; } }) }));
vi.mock('@capacitor/filesystem', () => ({ Directory: { Data: 'DATA' }, Filesystem: { getUri: async ({ path }: { path: string }) => ({ uri: `file:///var/mobile/X/Documents/${path}` }) } }));
vi.mock('@/native/platform', () => ({ isIos: () => ios, isNative: () => true, platform: () => (ios ? 'ios' : 'android') }));

const DB = '/var/mobile/X/Documents/inokSQLite.db';
afterEach(() => { calls.length = 0; ios = true; });

describe('markNoBackup', () => {
  it('iOS: the «inok» file + -journal / -wal / -shm and the photo folders (kept, photos, covers) - never «inok_user»', async () => {
    const { markNoBackup } = await import('@/native/noBackup');
    const r = await markNoBackup(DB);
    expect(calls).toHaveLength(1);
    expect(calls[0].paths).toEqual([DB, `${DB}-journal`, `${DB}-wal`, `${DB}-shm`,
      '/var/mobile/X/Documents/kept', '/var/mobile/X/Documents/photos', '/var/mobile/X/Documents/covers', '/var/mobile/X/Documents/scripture']);
    expect(calls[0].paths.some((p) => p.includes('inok_user'))).toBe(false);
    expect(r?.set).toContain('inokSQLite.db=true');
  });
  it('a folder created later (covers.ts ensureDir) is marked on its own', async () => {
    const { markNoBackup } = await import('@/native/noBackup');
    await markNoBackup(undefined, ['photos']);
    expect(calls[0].paths).toEqual(['/var/mobile/X/Documents/photos']);
  });
  it('Android: no native call (the include-only rules decide)', async () => {
    ios = false;
    const { markNoBackup } = await import('@/native/noBackup');
    expect(await markNoBackup(DB)).toBeNull();
    expect(calls).toHaveLength(0);
  });
  it('the Swift method exists, is registered, sets AND reads back isExcludedFromBackup, refuses a path outside the app home', () => {
    const swift = readFileSync('ios/App/App/InokWidgetsPlugin.swift', 'utf8');
    expect(swift).toContain('CAPPluginMethod(name: "noBackup"');
    expect(swift).toMatch(/v\.isExcludedFromBackup = true/);
    expect(swift).toMatch(/resourceValues\(forKeys: \[\.isExcludedFromBackupKey\]\)/);
    expect(swift).toMatch(/guard path\.hasPrefix\(home\)/);
  });
  it('the boot marks the db after the schema; covers.ts marks a folder after making it', () => {
    expect(readFileSync('src/state/AppContext.tsx', 'utf8')).toMatch(/ensureSchema\(d\);[\s\S]{0,120}markNoBackup\(d\.file\)/);
    expect(readFileSync('src/native/covers.ts', 'utf8')).toMatch(/Filesystem\.mkdir[\s\S]{0,200}markNoBackup\(undefined, \[dir\]\)/);
  });
});

describe('Android backup rules (res/xml) - the manifest names both files', () => {
  it('fullBackupContent (8-11) + dataExtractionRules (12+), allowBackup on', () => {
    const m = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
    expect(m).toContain('android:fullBackupContent="@xml/backup_rules"');
    expect(m).toContain('android:dataExtractionRules="@xml/data_extraction_rules"');
    expect(m).toContain('android:allowBackup="true"');
  });
  it('the included database file is the own one, named as the plugin names it (USER_DB + SQLite.db); never the directory db', async () => {
    const { USER_DB } = await import('@/data/db/schema');
    for (const f of ['backup_rules.xml', 'data_extraction_rules.xml']) {
      const x = readFileSync(`android/app/src/main/res/xml/${f}`, 'utf8');
      expect(x).toContain(`path="${USER_DB}SQLite.db"`);
      expect(x).toContain('domain="sharedpref" path="CapacitorStorage.xml"');
      expect(x).not.toMatch(/path="inokSQLite/);
    }
    expect(readFileSync('android/app/src/main/res/xml/data_extraction_rules.xml', 'utf8')).toMatch(/<cloud-backup>[\s\S]*<device-transfer>/);
  });
});
