import type { Db } from '@/data/db/types';
import { getMeta, setMeta } from '@/data/db/schema';
import { ApiError } from '@/data/api/client';
import { dataSource } from '@/data/source';
import { APP_VERSION } from '@/app/version';
import { isNative, platform } from '@/native/platform';
import type { Lang } from '@/i18n';
import { castFailureNow, sendCast, type CastFailure } from './cast';
import { sha256, toHex } from './castLine';
import { reasonLength } from './articles';

/**
 * R-71 (cloud_47, InokSite 597 (1), 600; board 12): a comment written IN the app. The site's own rules, checked here first and again by the
 * site: the name REQUIRED 2..50 characters, the text 10..1000 (the site's FEEDBACK_MAX_CHARS), no link in any spelling, trimmed; the
 * cast's line `comment|<id>|<sha256 hex of the TRIMMED text>|<install>` (Play Integrity / App Attest - THE sendCast). 202 = pending: nothing
 * is shown until an administrator approves it. The last name used and the rules accepted are kept on the device; the text never is.
 */
export const NAME_MIN = 2;
export const NAME_MAX = 50;
export const TEXT_MIN = 10;
export const TEXT_MAX = 1000;
/** a link in the spellings people type (the site refuses every one; the server's check is the truth) */
const LINK = /(https?:\/\/|\bwww\.|\b[a-z0-9-]{2,}\.(com|net|org|info|ua|ru|io|me|tv|be|ly|site|online|top|xyz|pro|biz)\b)/i;
export const hasLink = (s: string): boolean => LINK.test(s);

/** which field a problem belongs to (the site's 400 keys: refused | name | short | long | links | parent) */
export type CommentField = 'name' | 'text' | 'form';
export type CommentProblem = { field: CommentField; key: string };
/** the client's own check, in the order the person reads the form; null = can be sent */
export function commentProblem(name: string, text: string): CommentProblem | null {
  const n = reasonLength(name), m = reasonLength(text);
  if (n < NAME_MIN || n > NAME_MAX) return { field: 'name', key: 'name' };
  if (m < TEXT_MIN) return { field: 'text', key: 'short' };
  if (m > TEXT_MAX) return { field: 'text', key: 'long' };
  if (hasLink(text)) return { field: 'text', key: 'links' };
  return null;
}
/** the site's 400 key -> the field its message is shown under */
export const fieldOf = (error: string): CommentField => (error === 'name' ? 'name' : error === 'short' || error === 'long' || error === 'links' ? 'text' : 'form');

/** sha256 hex of the trimmed text (the line's middle part) */
export const textHash = async (text: string): Promise<string> => toHex(await sha256(text.trim()));

export type CommentResult = { ok: true } | { ok: false; field: CommentField; message: string; key: string } | { ok: false; failure: CastFailure };
export async function sendComment(db: Db, articleId: number, o: { name: string; text: string; parent?: number | null }, lang: Lang): Promise<CommentResult> {
  const text = o.text.trim(), name = o.name.trim();
  const h = await textHash(text);
  const body = { text, name, ...(o.parent ? { parent: o.parent } : {}), lang, app_version: APP_VERSION, ...(isNative() ? { platform: platform() === 'ios' ? 'ios' as const : 'android' as const } : {}) };
  try {
    await sendCast(db, (i) => ['comment', articleId, h, i], body, (b) => dataSource().comment(articleId, b));
    await setMeta(db, NAME_KEY, name); // the name prefilled next time (this device only)
    return { ok: true };
  } catch (e) {
    if (e instanceof ApiError && e.status === 400 && e.code !== 'bad_request') return { ok: false, field: fieldOf(e.code), message: String(e.body?.message ?? ''), key: e.code };
    return { ok: false, failure: await castFailureNow(e) };
  }
}

const NAME_KEY = 'comment_name';
const RULES_KEY = 'comment_rules_ok';
export const lastName = async (db: Db): Promise<string> => (await getMeta(db, NAME_KEY)) ?? '';
/** the rules are asked ONCE per install (Google Play UGC; board 12 «питаємо один раз») */
export const rulesAccepted = async (db: Db): Promise<boolean> => (await getMeta(db, RULES_KEY)) === '1';
export const acceptRules = (db: Db): Promise<void> => setMeta(db, RULES_KEY, '1');
