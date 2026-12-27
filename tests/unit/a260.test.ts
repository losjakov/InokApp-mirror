import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const src = (p: string) => readFileSync(p, 'utf8');
describe('A-260 «Усі книги ›», «Усі єпархії ›», «Усі цитати ›»', () => {
  it('ONE component, three places, each its own approved string and the list\'s own path', () => {
    expect(src('src/pages/Bible.tsx')).toMatch(/<AllLink to=\{BIBLE_PATH\} label=\{t\('scripture\.all_books'\)\}/);
    expect(src('src/pages/Eparchies.tsx')).toMatch(/<AllLink to=\{EPARCHIES_PATH\} label=\{t\('eparchies\.all'\)\}/);
    expect(src('src/pages/Quotes.tsx')).toMatch(/<AllLink to=\{QUOTES_PATH\} label=\{t\('quotes\.all'\)\}/);
    expect(src('src/components/AllLink.tsx')).toMatch(/state: \{ reset: Date\.now\(\), \.\.\.OPENED_FROM \}/);
  });
  it('the phone form only: the pane beside its list has no link', () => {
    expect(src('src/pages/Eparchies.tsx')).toMatch(/<EparchyDetail id=\{id\} all \/>/);
    expect(src('src/pages/Eparchies.tsx')).toMatch(/<EparchyDetail id=\{selected\} \/>/);
    expect(src('src/pages/Quotes.tsx')).toMatch(/<QuoteCard q=\{sel\} all \/>/);
  });
  it('the quotes list opens as if just opened (search, filter, sort, book)', () => {
    expect(src('src/pages/Quotes.tsx')).toMatch(/useListEntry\(\(\) => \{ setQ\(''\); setFilter\('all'\); setSort\('new'\); setBook\(null\); \}\)/);
  });
});
