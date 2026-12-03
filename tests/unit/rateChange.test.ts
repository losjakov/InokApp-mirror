import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { freshDb, serveFixtures } from './helpers';
import { dataSource } from '@/data/source';
import { _setIntegrityProvider, installId } from '@/data/repo/cast';
import { playIntegrityToken } from '@/native/integrity';
import { APP_VERSION } from '@/app/version';
import { ApiError } from '@/data/api/client';
import { REASON_MAX, REASON_MIN, changeRating, myRating, parseArticles, rateArticle, rateBody, readMyRating, reasonLength, reasonOk, removeRating } from '@/data/repo/articles';

// R-70 (cloud_47, T8): change / remove the install's own rating + «Що не так?» for 1-2
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const TOKEN = 'fake.Token_from-Play=0123456789';
const item = parseArticles(JSON.parse(readFileSync('fixtures/articles.json', 'utf8'))).items[0];

describe('R-70 lines and bodies', () => {
  beforeEach(() => { serveFixtures(); });
  afterEach(() => { _setIntegrityProvider(playIntegrityToken); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  it('change = `rating_change|<id>|<value>|<install>`, remove = `rating_remove|<id>|<install>`; op + app_version in the body', async () => {
    const { db } = await freshDb();
    const id = await installId(db);
    const seen: string[] = []; _setIntegrityProvider(async (h) => { seen.push(h); return TOKEN; });
    const rate = vi.spyOn(dataSource(), 'rate').mockResolvedValue({ rating: { value: 4.5, count: 2 }, mine: 5 });
    await changeRating(db, item, 5, 'uk');
    rate.mockResolvedValueOnce({ rating: { value: 4, count: 1 }, mine: 0 });
    await removeRating(db, item, 'uk');
    expect(seen).toEqual([sha(`rating_change|${item.id}|5|${id}`), sha(`rating_remove|${item.id}|${id}`)]);
    expect(rate.mock.calls[0][1]).toEqual({ op: 'change', value: 5, app_version: APP_VERSION, install_id: id, integrity_token: TOKEN });
    expect(rate.mock.calls[1][1]).toEqual({ op: 'remove', app_version: APP_VERSION, install_id: id, integrity_token: TOKEN });
    expect(await myRating(db, item.id), 'removed = no own value on the device').toBeNull();
  });
  it('a 1 or 2 carries the TRIMMED reason + lang; 3-5 never; app_version always', () => {
    expect(rateBody({ value: 2, reason: '  Дата в тексті  ', lang: 'ru' })).toEqual({ value: 2, app_version: APP_VERSION, reason: 'Дата в тексті', lang: 'ru' });
    expect(rateBody({ value: 4, reason: 'whatever text', lang: 'uk' })).toEqual({ value: 4, app_version: APP_VERSION });
    expect(rateBody({ op: 'change', value: 1, reason: 'x'.repeat(12), lang: 'en' })).toMatchObject({ op: 'change', reason: 'x'.repeat(12), lang: 'en' });
  });
  it('the reason counted in CHARACTERS (an emoji or a Cyrillic letter = 1), trimmed; 10 .. 1000', () => {
    expect([REASON_MIN, REASON_MAX]).toEqual([10, 1000]);
    expect(reasonLength('😀'.repeat(10))).toBe(10);
    expect(reasonLength('  абвгдежзий  ')).toBe(10);
    expect(reasonOk('абвгдежзі')).toBe(false); // 9
    expect(reasonOk(' абвгдежзій ')).toBe(true); // 10 after trim
    expect(reasonOk('я'.repeat(1000))).toBe(true);
    expect(reasonOk('я'.repeat(1001))).toBe(false);
  });
  it('a cast of 2 with its reason: one request with value + reason + lang + app_version', async () => {
    const { db } = await freshDb();
    const rate = vi.spyOn(dataSource(), 'rate');
    const ans = await rateArticle(db, item, 2, 'uk', 'Дата в тексті невірна');
    expect(rate).toHaveBeenCalledTimes(1);
    expect(rate.mock.calls[0][1]).toMatchObject({ value: 2, reason: 'Дата в тексті невірна', lang: 'uk', app_version: APP_VERSION });
    expect(ans.mine).toBe(2);
    expect(await myRating(db, item.id)).toBe(2);
  });
  it('fixtures play the server: a 1-2 without a reason = 400 `reason`; a change with no own rating = 409 `none` (mine 0)', async () => {
    const { db } = await freshDb();
    await expect(rateArticle(db, item, 1, 'uk')).rejects.toMatchObject({ status: 400, code: 'reason' });
    await expect(changeRating(db, { ...item, id: 1821 }, 4, 'uk')).rejects.toBeInstanceOf(ApiError);
  });
  it('online the server\'s own value wins over the device\'s memory (another install / removed elsewhere); offline = the memory', async () => {
    const { db } = await freshDb();
    await db.run('INSERT OR REPLACE INTO article_rating(id, value) VALUES (?, ?)', [item.id, 3]);
    vi.spyOn(dataSource(), 'myRating').mockResolvedValueOnce({ rating: null, mine: 0 });
    expect(await readMyRating(db, item)).toBeNull();
    expect(await myRating(db, item.id)).toBeNull();
    await db.run('INSERT OR REPLACE INTO article_rating(id, value) VALUES (?, ?)', [item.id, 3]);
    vi.spyOn(dataSource(), 'myRating').mockRejectedValueOnce(new TypeError('offline'));
    expect(await readMyRating(db, item)).toBe(3);
  });
});
