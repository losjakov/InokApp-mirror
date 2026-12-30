import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

/**
 * cloud_52 T5 (A-284) + cloud_54 T1 (A-313): ONE rule of a sheet's words. A head word that SAVES (`onDone`) = the foot has «Скасувати» (`cancel`);
 * a head word that only closes (`done` without `onDone`) = no foot button that only closes. RED on v1.0.25: five openings with `onDone`, no `cancel`.
 */
const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx')).map((f) => [f.replace(/.*[\\/]/, ''), readFileSync(`src/${f}`, 'utf8')] as const);
/** the opening tags `<FormSheet ...>` of a file, each with what stands between it and `</FormSheet>` ({...} skipped as one piece) */
function sheets(s: string): { tag: string; body: string }[] {
  const out: { tag: string; body: string }[] = [];
  for (let i = s.indexOf('<FormSheet '); i >= 0; i = s.indexOf('<FormSheet ', i + 1)) {
    let depth = 0; let j = i;
    for (; j < s.length; j++) { if (s[j] === '{') depth++; else if (s[j] === '}') depth--; else if (s[j] === '>' && depth === 0) break; }
    out.push({ tag: s.slice(i, j), body: s.slice(j, s.indexOf('</FormSheet>', j)) });
  }
  return out;
}
const all = files.flatMap(([f, s]) => sheets(s).map((x) => ({ f, ...x })));
const has = (tag: string, prop: string) => new RegExp(`\\s${prop}=`).test(tag);
describe('A-284 / A-313 the words of a sheet', () => {
  it('finds the sheets', () => {
    expect([...new Set(all.map((x) => x.f))]).toEqual(expect.arrayContaining(['Bookmarks.tsx', 'CommentSheet.tsx', 'FilterSheet.tsx', 'PlaceSheet.tsx', 'Quotes.tsx', 'ReaderPanel.tsx', 'ReasonSheet.tsx']));
    expect(all.filter((x) => has(x.tag, 'onDone')).length).toBeGreaterThanOrEqual(3);
  });
  it('a word that saves = «Скасувати» at the foot, and only there', () => {
    expect(all.filter((x) => has(x.tag, 'onDone') !== has(x.tag, 'cancel')).map((x) => `${x.f}: ${x.tag.slice(0, 120)}`)).toEqual([]);
    expect(all.filter((x) => has(x.tag, 'onDone') && !has(x.tag, 'done')).length).toBe(0);
  });
  it('a word that only closes = no foot button that only closes', () => {
    const two = all.filter((x) => has(x.tag, 'done') && !has(x.tag, 'onDone') && [...x.body.matchAll(/<div className="form-sheet__actions">(.*?)<\/div>/gs)].some((m) => /t\('(common\.close|chron\.done)'\)/.test(m[1])));
    expect(two.map((x) => x.f)).toEqual([]);
  });
});
