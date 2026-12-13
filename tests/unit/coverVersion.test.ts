import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixtureDirectory, freshDb, importedDb } from './helpers';
import { ensureSchema, getMeta, SCHEMA_VERSION } from '@/data/db/schema';
import { importDirectory } from '@/data/db/import';
import { getMonastery } from '@/data/repo/monasteries';
import { photoName, staleHouseNames, staleGalleryNames, galleryNames, memPhotoStore, CLEAR_DIR, KEEP_DIR, type HousePictures } from '@/data/photos/store';
import { socialItems, splitLabel } from '@/data/links/social';
import type { Directory } from '@/data/api/types';

// A-197 (2) (cloud_48, T8): a card's cover follows the site's picture version; A-198 (T9): the house's social pages - schema 14
afterEach(() => { vi.restoreAllMocks(); });
const house = (m: Partial<HousePictures>): HousePictures => ({ code: 140, cover_url: 'https://inok.info/images/monasteries/medium/140.jpg', cover_sha256: 'a',
  cover_large_url: 'https://inok.info/images/monasteries/og_img/140.jpg?v=1', cover_large_sha256: 'b', thumb_url: 'https://inok.info/images/monasteries/small/140.webp', thumb_sha256: 'c', ...m });

describe('T8 the cover version and the orphans', () => {
  it('only cover_large.sha256 moves -> the old large name is stale, nothing else', () => {
    const before = house({}), after = house({ cover_large_sha256: 'B2' });
    expect(staleHouseNames([before], [after])).toEqual([photoName(140, before.cover_large_url!, 'b')]);
    expect(photoName(140, after.cover_large_url!, 'B2')).not.toBe(photoName(140, before.cover_large_url!, 'b'));
  });
  it('the URL\'s `?v=` moves -> the old name is stale; an unchanged export -> none; a house gone -> all three of its names', () => {
    const before = house({}), after = house({ cover_large_url: 'https://inok.info/images/monasteries/og_img/140.jpg?v=2' });
    expect(staleHouseNames([before], [after])).toEqual([photoName(140, before.cover_large_url!, 'b')]);
    expect(staleHouseNames([before], [house({})])).toEqual([]);
    expect(staleHouseNames([before], [])).toHaveLength(3);
  });
  it('a 1.0.20 file (cover without a version) is stale once the export names the version', () => {
    const old = house({ cover_large_sha256: null, cover_sha256: null });
    expect(staleHouseNames([old], [house({})])).toEqual([photoName(140, old.cover_url!, null), photoName(140, old.cover_large_url!, null)]);
  });
  it('exact names only: a gallery photo / a publication picture of the same code is never stale by the house rule', () => {
    const names = staleHouseNames([house({})], []);
    expect(names).not.toContain(photoName(140, 'https://inok.info/images/monasteries/140/00.jpg'));
    expect(names.every((n) => n.startsWith('140-'))).toBe(true);
  });
  it('a gallery answer that no longer names a stored photo: only that file', () => {
    const was = galleryNames(140, ['https://inok.info/images/monasteries/140/00.jpg?v=1', 'https://inok.info/images/monasteries/140/01.jpg?v=1']);
    const now = galleryNames(140, ['https://inok.info/images/monasteries/140/00.jpg?v=2', 'https://inok.info/images/monasteries/140/01.jpg?v=1']);
    expect(staleGalleryNames(was, now)).toEqual([was[0]]);
  });
  it('dropPhotoNames removes those names in every folder and nothing else', async () => {
    const store = memPhotoStore(1000, { [`${KEEP_DIR}/${photoName(140, 'x', 'c')}`]: 10, [`${CLEAR_DIR}/${photoName(140, 'y', 'b')}`]: 10, [`${CLEAR_DIR}/${photoName(140, 'z')}`]: 10 });
    const g = globalThis as { __inokPhotoStore?: object; __inokPhotoStoreLive?: unknown };
    g.__inokPhotoStore = {}; g.__inokPhotoStoreLive = store; // the browser ring's seam (covers.ts activeStore)
    try {
      const { dropPhotoNames } = await import('@/native/covers');
      await dropPhotoNames([photoName(140, 'x', 'c'), photoName(140, 'y', 'b'), 'no-such-file.jpg']);
      expect([...store.files.keys()]).toEqual([`${CLEAR_DIR}/${photoName(140, 'z')}`]);
    } finally { delete g.__inokPhotoStore; delete g.__inokPhotoStoreLive; }
  });
});

describe('schema 14: the import keeps the covers\' sha256 and the social pages; a 13 database migrates', () => {
  it('the import: cover_sha256 / cover_large_sha256 / social_json (four pages; none = null; an old export without the key = null)', async () => {
    const { db } = await importedDb();
    const m = (await getMonastery(db, 159))!;
    expect(m.cover_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(m.cover_large_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(socialItems(m.social_json).map((s) => s.id)).toEqual(['telegram', 'facebook', 'instagram', 'youtube']);
    expect((await getMonastery(db, 242))!.social_json).toBeNull();
    const old = fixtureDirectory() as Directory;
    for (const x of old.monasteries) delete (x as { social?: unknown }).social;
    const { db: db2 } = await importedDb(old);
    expect((await getMonastery(db2, 159))!.social_json).toBeNull();
  });
  it('a database of schema 13 (1.0.20) keeps every row; the three columns are added; the next sync re-imports', async () => {
    const { db, fts } = await freshDb();
    await importDirectory(db, fixtureDirectory(), fts);
    const count = async () => (await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM monastery'))[0].n;
    const before = await count();
    for (const c of ['cover_sha256', 'cover_large_sha256', 'social_json']) await db.exec(`ALTER TABLE monastery DROP COLUMN ${c}`);
    await db.run("UPDATE meta SET value = '13' WHERE key = 'schema_version'");
    await ensureSchema(db);
    const cols = (await db.query<{ name: string }>('PRAGMA table_info(monastery)')).map((c) => c.name);
    expect(cols).toEqual(expect.arrayContaining(['cover_sha256', 'cover_large_sha256', 'social_json']));
    expect(await count()).toBe(before);
    expect(await getMeta(db, 'export_version')).toBeNull();
    expect(SCHEMA_VERSION).toBe(15); // cloud_49: 15 moved the own tables (userStore.test)
  });
});

describe('T9 the labelled social buttons', () => {
  it('the label split at « — »: name + handle; no « — » = the name only; a broken value = none', () => {
    expect(splitLabel('Facebook — zimnemonastyr')).toEqual({ name: 'Facebook', handle: 'zimnemonastyr' });
    expect(splitLabel('YouTube')).toEqual({ name: 'YouTube', handle: null });
    expect(socialItems('not json')).toEqual([]);
    expect(socialItems(null)).toEqual([]);
    expect(socialItems('[{"network":"x","url":"https://x.com/a"}]')[0].label, 'no label = the network\'s own name').toBe('X');
  });
});
