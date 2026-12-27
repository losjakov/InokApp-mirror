import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

/** cloud_52 T5 (A-284): a sheet whose head carries the closing word (`done`) has no button at its foot that only closes. RED on v1.0.24: three. */
const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx')).map((f) => [f, readFileSync(`src/${f}`, 'utf8')] as const);
describe('A-284 one closing word in a sheet', () => {
  it('no foot button «Готово» / «Закрити» in a file whose sheet has `done`', () => {
    const own = files.filter(([, s]) => /<FormSheet[^>]*?\sdone=/s.test(s.replace(/=>/g, '')));
    expect(own.map(([f]) => f.replace(/.*[\\/]/, '')).sort()).toEqual(expect.arrayContaining(['Bookmarks.tsx', 'PlaceSheet.tsx', 'Quotes.tsx', 'ReaderPanel.tsx']));
    const two = own.flatMap(([f, s]) => [...s.matchAll(/<div className="form-sheet__actions">(.*?)<\/div>/gs)].filter((m) => /t\('(common\.close|chron\.done)'\)/.test(m[1])).map(() => f));
    expect(two).toEqual([]);
  });
});
