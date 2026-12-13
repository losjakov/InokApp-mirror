import { describe, expect, it } from 'vitest';
import { getMeta, SCHEMA_VERSION, ensureSchema } from '@/data/db/schema';
import { getEparchy } from '@/data/repo/eparchies';
import { importDirectory } from '@/data/db/import';
import { freshDb } from './helpers';
import { readFileSync } from 'node:fs';
import { networkIcon, NETWORK_ICON } from '@/data/links/social';
import type { Directory } from '@/data/api/types';

// R-68 (cloud_47, T7): the eparchy's «Офіційні ресурси єпархії» - schema 13, the import, the network logos
const dir = (): Directory => JSON.parse(readFileSync('fixtures/directory_v1.json', 'utf8'));
describe('R-68 eparchy resources', () => {
  it('the import keeps monasteries_page + social (all three / only the site / none), the live sample', async () => {
    const { db, fts } = await freshDb();
    await importDirectory(db, dir(), fts);
    const bc = (await getEparchy(db, 2))!; // Білоцерківська: site + page + 3 networks (live 03.12.2026)
    expect([bc.own_site_url, bc.monasteries_page]).toEqual(['https://bilatserkva.church.ua/', 'https://bilatserkva.church.ua/monastiri']);
    expect(JSON.parse(bc.social_json!).map((x: { network: string }) => x.network)).toEqual(['youtube', 'telegram', 'instagram']);
    const dp = (await getEparchy(db, 8))!; // Дніпропетровська: site + page, no social
    expect([!!dp.own_site_url, !!dp.monasteries_page, dp.social_json]).toEqual([true, true, null]);
    const none = (await getEparchy(db, 3))!;
    expect([none.monasteries_page, none.social_json]).toEqual([null, null]);
  });
  it('a database of schema 12 (1.0.19) keeps its eparchies; the two columns are added; the next sync re-imports', async () => {
    const { db, fts } = await freshDb();
    await importDirectory(db, dir(), fts);
    const before = (await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM eparchy'))[0].n;
    await db.exec('CREATE TABLE eparchy_old AS SELECT id, name_uk, name_ru, name_en, site_url, residents, wiki_url, image_url, image_w, image_h, credit_json, about_uk, about_ru, about_en, own_site_url FROM eparchy');
    await db.exec('DROP TABLE eparchy'); await db.exec('ALTER TABLE eparchy_old RENAME TO eparchy');
    await db.run("UPDATE meta SET value = '12' WHERE key = 'schema_version'");
    await ensureSchema(db);
    const cols = (await db.query<{ name: string }>('PRAGMA table_info(eparchy)')).map((c) => c.name);
    expect(cols).toEqual(expect.arrayContaining(['monasteries_page', 'social_json']));
    expect((await db.query<{ n: number }>('SELECT COUNT(*) AS n FROM eparchy'))[0].n).toBe(before);
    expect((await getEparchy(db, 2))!.name_uk).toContain('Білоцерків');
    expect(await getMeta(db, 'export_version')).toBeNull();
    expect(await getMeta(db, 'schema_version')).toBe(String(SCHEMA_VERSION));
    expect(SCHEMA_VERSION).toBe(15); // cloud_48: 14 = the covers' sha256 + social; cloud_49: 15 = the own tables in «inok_user»
  });
  it('one logo per network; an unknown network = the neutral link', () => {
    for (const n of ['telegram', 'facebook', 'instagram', 'youtube', 'tiktok', 'x', 'viber', 'link']) expect(NETWORK_ICON[n], n).toBeTruthy();
    expect(networkIcon('myspace')).toBe(NETWORK_ICON.link);
  });
});
