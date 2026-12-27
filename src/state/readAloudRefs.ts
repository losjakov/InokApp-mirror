import type { BibleManifest } from '@/data/bible/types';

/**
 * A-273 (cloud_52): the voice does not say a bracket that is only a Scripture reference - it took «5:8» for a time. A ( ) or [ ] that OPENS with
 * a reference: the references go; no letter left = the whole bracket goes with the space before it; words left = the bracket with the words.
 * Everything else is said as written («в 10:30», «910/5832/24», «Рим, 1054 год»). Only the voice's copy: the screen and a quote keep all.
 */
/** the usual short names (both Testaments) and the English full ones of the Old; the New Testament's full names come from the Bible's manifest */
const SHORT = 'Быт|Бут|Исх|Вих|Лев|Числ?|Втор|Повт|Нав|Суд|Руф|Рут|Цар|Пар|Хр|Езд|Ездр|Неем|Тов|Иудиф|Юдиф|Есф|Ест|Иов|Йов|Іов|Пс|Псал|Притч|Прип|Еккл?|Проп|Песн|' +
  'Пісн|Прем|Мудр|Сир|Ис|Іс|Иер|Єр|Ієр|Плач|Вар|Иез|Єз|Дан|Ос|Иоил|Йоіл|Ам|Авд|Овд|Ион|Йон|Мих|Наум|Авв|Соф|Агг|Ог|Зах|Мал|Макк?|Мф|Матф?|Мт|Мк|Мр|Марк|' +
  'Лк|Лук|Ин|Ін|Иоан|Іоан|Йн|Деян|Діян|Дії|Рим|Кор|Гал|Еф|Фил|Филип|Флп|Кол|Фесс?|Сол|Тим|Тит|Флм|Филим|Евр|Євр|Иак|Іак|Як|Пет|Петр|Иуд|Іуд|Юд|Откр|Апок|' +
  'Одкр|Об';
const LATIN = 'Gen|Ex|Exod|Lev|Num|Deut|Josh|Judg|Ruth|Sam|Kings|Kgs|Chr|Chron|Ezra|Neh|Tob|Jdt|Esth|Job|Pss?|Psalms?|Prov|Eccl|Song|Wis|Sir|Isa?|Jer|Lam|Bar|Ezek|' +
  'Dan|Hos|Joel|Amos|Obad|Jon|Jonah|Mic|Nah|Hab|Zeph|Hag|Zech|Mal|Macc|Matt|Mt|Mark|Mk|Luke|Lk|John|Jn|Acts|Rom|Cor|Gal|Eph|Phil|Col|Thess|Tim|Tit|Titus|' +
  'Philem|Phlm|Heb|Jas|James|Jacob|Pet|Peter|Jude|Rev|Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Psalm|Proverbs|Isaiah|Jeremiah|Ezekiel|Daniel';
const NUM = '\\d{1,3}(?:\\s*[:,.\\-–—]\\s*\\d{1,3})*'; // 5:8 | 6, 68 | 11:20-26, 38 | 148
const PRE = '(?:(?:ср|см|пор|див|cf|see)\\.?:?\\s*)?';

/** the manifest's names: as printed, and the tail people write («от Матфея» -> «Матфея», «к Римлянам» -> «Римлянам», «послание Петра» -> «Петра») */
export function bookNames(m: BibleManifest | null): string[] {
  const out = new Set<string>();
  for (const b of m?.books ?? []) for (const n of Object.values(b.names)) for (const s of [n.long, n.short, n.label]) {
    out.add(s); out.add(s.replace(/^(?:.*\s)?(?:от|від|к|до|послание|послання)\s/iu, ''));
  }
  return [...out].map((s) => s.replace(/^\d\s*/, '').replace(/\.$/, '')).filter(Boolean);
}

/** the rule for a set of full names (built once per manifest) */
export function unsaidRefs(names: string[] = []): (s: string) => string {
  const full = names.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’ʼ]/g, "['’ʼ]").replace(/\s+/g, '\\s'));
  const book = `(?:[1-4]\\s?-?\\s?)?(?:${[...full, SHORT, LATIN].join('|')})\\.?`;
  const ref = `${PRE}${book}\\s?${NUM}(?:\\s*[;,]\\s*(?:${PRE}${book}\\s?)?${NUM})*`; // several, a book named once
  const open = new RegExp(`^\\s*${ref}(?![\\p{L}\\d])\\s*(.*)$`, 'su');
  return (s) => {
    const out = s.replace(/(\s*)([([])([^()[\]]{3,240})([)\]])/gu, (all: string, sp: string, a: string, inner: string, b: string) => {
      const m = open.exec(inner);
      if (!m) return all;
      const rest = m[1].replace(/^[\s;,.:–—-]+/u, '').trim();
      return /\p{L}/u.test(rest) ? `${sp}${a}${rest}${b}` : '';
    }).trim();
    return out === s || /[\p{L}\d]/u.test(out) ? out : ''; // a paragraph that was a reference alone is no step
  };
}
