import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
// @ts-expect-error a plain build script without types
import { bundleBible, LISTS, sha256, TARGETS } from '../../scripts/bundle_bible.mjs';

// cloud_52 T9 (A-289): the build carries the six texts, the intros and the eight lists - or is red
type M = { texts: { key: string; version: string }[]; intro: { version: string }; data?: { key: string; version: string }[]; format: number };
const MAN = JSON.parse(readFileSync('fixtures/bible_manifest.json', 'utf8')) as M;
const site = (m: M, by: Record<string, Buffer> = {}) => { const asked: string[] = []; return { asked, get: async (u: string) => { asked.push(u); const k = /text=(\w+)/.exec(u)?.[1];
  if (!k) return new Response(JSON.stringify(m)); const f = `fixtures/bible_${k}.json.gz`; const b = by[k] ?? (existsSync(f) ? readFileSync(f) : null); return b ? new Response(new Uint8Array(b)) : new Response('', { status: 404 }); } }; };
const out = () => ({ ...TARGETS.app, out: mkdtempSync(join(tmpdir(), 'bb-')) });
const quiet = () => undefined;
const withList = (key: string, version: string): M => ({ ...MAN, data: MAN.data!.map((x) => (x.key === key ? { ...x, version } : x)) });
describe.skipIf(!existsSync('fixtures/bible_uk.json.gz'))('scripts/bundle_bible.mjs', () => {
  it('manifest + 6 texts + intro + 8 lists = 16 requests, the served bytes untouched', async () => {
    const s = site(MAN), t = out(); await bundleBible(t, s.get, quiet);
    expect(s.asked).toHaveLength(16); expect(readdirSync(t.out)).toHaveLength(16);
    for (const k of LISTS as string[]) expect(sha256(readFileSync(join(t.out, `${k}.json.gz.bin`)))).toBe(MAN.data!.find((x) => x.key === k)!.version);
  });
  it('a list missing, a wrong sha, another shape = red, nothing written', async () => {
    const odd = gzipSync('{"text":"ru","families":["a"]}');
    for (const [m, by, say] of [[{ ...MAN, data: undefined }, {}, /no list forms_uk/], [{ ...MAN, data: MAN.data!.slice(1) }, {}, /no list/], [withList('titla', 'f'.repeat(64)), {}, /sha256/],
      [withList('forms_uk', sha256(odd) as string), { forms_uk: odd }, /not the pack of forms_uk/]] as [M, Record<string, Buffer>, RegExp][]) {
      const t = out(); await expect(bundleBible(t, site(m, by).get, quiet)).rejects.toThrow(say); expect(readdirSync(t.out)).toEqual([]);
    }
  });
});
