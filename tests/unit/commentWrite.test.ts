import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { freshDb, serveFixtures } from './helpers';
import { dataSource } from '@/data/source';
import { _setIntegrityProvider, installId } from '@/data/repo/cast';
import { playIntegrityToken } from '@/native/integrity';
import { APP_VERSION } from '@/app/version';
import { ApiError } from '@/data/api/client';
import { acceptRules, commentProblem, fieldOf, hasLink, lastName, rulesAccepted, sendComment, textHash } from '@/data/repo/commentWrite';

// R-71 (cloud_47, T9): the comment written in the app
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const TOKEN = 'fake.Token_from-Play=0123456789';
afterEach(() => { _setIntegrityProvider(playIntegrityToken); vi.restoreAllMocks(); vi.unstubAllGlobals(); delete (globalThis as { __inokCommentAnswer?: unknown }).__inokCommentAnswer; });

describe('R-71 comment write', () => {
  beforeEach(() => { serveFixtures(); });
  it('the line `comment|<id>|<sha256 hex of the TRIMMED text>|<install>` (spaces / emoji); the body trimmed + parent + lang + app_version', async () => {
    const { db } = await freshDb();
    const id = await installId(db);
    const seen: string[] = []; _setIntegrityProvider(async (h) => { seen.push(h); return TOKEN; });
    const send = vi.spyOn(dataSource(), 'comment');
    const text = '  Дякую за статтю 🙏 дуже цікаво  ';
    expect(await textHash(text)).toBe(sha('Дякую за статтю 🙏 дуже цікаво'));
    expect(await sendComment(db, 2869, { name: ' Олександр ', text, parent: 109 }, 'uk')).toEqual({ ok: true });
    expect(seen).toEqual([sha(`comment|2869|${sha('Дякую за статтю 🙏 дуже цікаво')}|${id}`)]);
    expect(send.mock.calls[0][1]).toEqual({ text: 'Дякую за статтю 🙏 дуже цікаво', name: 'Олександр', parent: 109, lang: 'uk', app_version: APP_VERSION, install_id: id, integrity_token: TOKEN });
    expect(await lastName(db), 'the name kept for next time (after a 202 only)').toBe('Олександр');
  });
  it('the client\'s check: name 1 / 2 / 50 / 51, text 9 / 10 / 1000 / 1001, a link in the spellings people type', () => {
    const ok = 'x'.repeat(10);
    expect(commentProblem('О', ok)).toEqual({ field: 'name', key: 'name' });
    expect(commentProblem(' Ол ', ok)).toBeNull();
    expect(commentProblem('я'.repeat(50), ok)).toBeNull();
    expect(commentProblem('я'.repeat(51), ok)).toEqual({ field: 'name', key: 'name' });
    expect(commentProblem('Олена', 'x'.repeat(9))).toEqual({ field: 'text', key: 'short' });
    expect(commentProblem('Олена', '😀'.repeat(10))).toBeNull();
    expect(commentProblem('Олена', 'я'.repeat(1000))).toBeNull();
    expect(commentProblem('Олена', 'я'.repeat(1001))).toEqual({ field: 'text', key: 'long' });
    for (const l of ['див. https://x.y/z ok ok', 'див. www.site.org тут', 'пишіть на inok.info тепер', 'сайт example.com.ua тут']) expect(commentProblem('Олена', l), l).toEqual({ field: 'text', key: 'links' });
    expect(hasLink('о 10.30 у храмі, т.д. і т.п.')).toBe(false);
  });
  it('the site\'s 400 keys go under their field with the site\'s own words; refused / parent = the form line', async () => {
    expect(['name', 'short', 'long', 'links', 'refused', 'parent'].map(fieldOf)).toEqual(['name', 'text', 'text', 'text', 'form', 'form']);
    const { db } = await freshDb();
    (globalThis as { __inokCommentAnswer?: unknown }).__inokCommentAnswer = { status: 400, error: 'links', message: 'Посилання в коментарях не допускаються.' };
    expect(await sendComment(db, 2869, { name: 'Олена', text: 'звичайний текст коментаря' }, 'uk')).toEqual({ ok: false, field: 'text', message: 'Посилання в коментарях не допускаються.', key: 'links' });
    expect(await lastName(db), 'no name kept without a 202').toBe('');
  });
  it('403 / 429 / 503 comments_closed / no network = THE cast lines', async () => {
    const { db } = await freshDb();
    for (const [status, code, f] of [[403, 'refused', 'refused'], [429, 'rate_limited', 'rate_limited'], [503, 'comments_closed', 'closed']] as const) {
      vi.spyOn(dataSource(), 'comment').mockRejectedValueOnce(new ApiError(status, code));
      expect(await sendComment(db, 2869, { name: 'Олена', text: 'звичайний текст коментаря' }, 'uk')).toEqual({ ok: false, failure: f });
    }
  });
  it('the rules are asked ONCE per install', async () => {
    const { db } = await freshDb();
    expect(await rulesAccepted(db)).toBe(false);
    await acceptRules(db);
    expect(await rulesAccepted(db)).toBe(true);
  });
});
