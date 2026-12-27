/** The approved tables of new words (CLOUD_RULES 11): one parser for every version's test. */
/** words of earlier tables a later version took out of the app (its own table says so) */
export const GONE = ['bookmarks.optina_go', 'bookmarks.rename', 'bookmarks.all', 'calendar.today', 'calendar.pick',
  ...['tabs.map', 'home.map', 'visited.count_short', 'scripture.plate_sub', 'sections.scripture_text'], // A-282
  ...['find.chapter', 'find.book', 'find.in_book']]; // A-285
/** The rows of the approved table: key -> [uk, ru, en]; the ALT table (first cell = a frame name, no dot) is not i18n. */
export function approved(md: string): Record<string, [string, string, string]> {
  const out: Record<string, [string, string, string]> = {};
  for (const r of md.split('\n')) {
    if (!/^\| `?[a-z]/.test(r) || r.startsWith('| key') || r.startsWith('| frame')) continue;
    const c = r.split('|').slice(1, -1).map((x) => x.trim());
    const key = c[0].replace(/`/g, '').split(' ')[0];
    if (!/^[a-z_]+\.[a-z_0-9]+$/.test(key)) continue;
    const many = /^(\S+_)1 … _5/.exec(c[0]);
    if (many) {
      const parts = c.slice(1, 4).map((x) => x.split(', '));
      for (let i = 0; i < 5; i++) out[`${many[1]}${i + 1}`] = [parts[0][i], parts[1][i], parts[2][i]];
      continue;
    }
    if (c[0].includes('/ _ru / _en / _grc')) { // «scripture.short_uk / _ru / _en / _grc»: one cell, the same in three languages
      const w = c[1].split(' / ');
      ['uk', 'ru', 'en', 'grc'].forEach((l, i) => { out[key.replace(/uk$/, l)] = [w[i], w[i], w[i]]; });
      continue;
    }
    out[key] = [c[1], c[2], c[3]].map((x) => x.replace(/ \(\*\)$/, '')) as [string, string, string]; // «(*)» = CD's mark, not a word
  }
  return out;
}

