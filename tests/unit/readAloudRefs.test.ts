import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { bookNames, unsaidRefs } from '@/state/readAloudRefs';
import { placeOf } from '@/state/readAloud';
import type { BibleManifest } from '@/data/bible/types';

const names = bookNames(JSON.parse(readFileSync('fixtures/bible_manifest.json', 'utf8')) as BibleManifest);
const say = unsaidRefs(names);

// A-273 (cloud_52): RED on v1.0.24 - every bracket was handed to the voice as it stands
describe('A-273 a bracket that is only a Scripture reference is not said', () => {
  it.each([
    ['Блаженны чистые сердцем (Мф. 5:8).', 'Блаженны чистые сердцем.'],
    ['Блаженні чисті серцем (Мф. 5, 8), каже Господь', 'Блаженні чисті серцем, каже Господь'],
    ['«Глас вопиющего» (ср.: Ис. 40:3; Мф. 3, 3), говорит святой.', '«Глас вопиющего», говорит святой.'],
    ['Псалом (Пс. 118) великий', 'Псалом великий'],
    ['Воздвижение [1 Кор. 1:18-24; Ин. 19:6–11, 13–20] поётся', 'Воздвижение поётся'],
    ['He says (cf. Matthew 5:8; 1 Cor. 13:4-7) so', 'He says so'],
    ['слово (Послание к Римлянам 5:8) его', 'слово его'], ['слово (Римлянам 5:8) его', 'слово его'], ['слово (1 Петра 5:8) его', 'слово его'],
    ["слово (Послання до Филип’ян 2:5) його", 'слово його'], ['слово (див. Діян. 2:1-11) його', 'слово його'],
    ['(Мф. 5:8)', ''], ['(Мф. 5:8).', ''],
  ])('%s', (a, b) => expect(say(a)).toBe(b));
  it.each([
    ['слово (Мф. 5:8, перевод Синодальный) его', 'слово (перевод Синодальный) его'],
    ['word (Ps. 50:3, LXX) here', 'word (LXX) here'],
  ])('the words beside a reference are said: %s', (a, b) => expect(say(a)).toBe(b));
  it.each(['Собор начался (в 10:30) и окончился.', 'Папа Лев (Рим, 1054 год).', 'Дело (№ 910/5832/24, т. 3, л. 15) закрыто.', 'Служба (О 17:31) шла.', 'длиной (7,5 км) путь',
    'как сказано в Мф. 5:8 ясно', 'храм (Одесса, 5) стоит', 'отец (Марк) пришёл'])('untouched: %s', (s) => expect(say(s)).toBe(s));
  it('without the manifest the short names still hold; every short form of the trial\'s list too', () => {
    expect(unsaidRefs()('чистые (Мф. 5:8).')).toBe('чистые.');
    for (const b of ['Быт', 'Вих', 'Повт', '1 Цар', '2Пар', 'Йов', 'Притч', 'Єз', 'Мал', 'Лк', 'Ін', 'Дії', '1 Фес', '2 Сол', 'Флм', 'Євр', 'Одкр', 'Gen', 'Ps', '1 Pet', 'Rev'])
      expect(unsaidRefs()(`слово (${b}. 5:8) его`)).toBe('слово его');
  });
  it('every name of the 27 books, three languages, as the manifest prints it', () => {
    for (const n of names) expect(say(`a (${n} 5:8) b`), n).toBe('a b');
  });
});

// A-283 (1): ONE rule «the same text»
describe('A-283 the place of a text', () => {
  it('a chapter by its path, a publication by its id wherever it is open, any other screen = none', () => {
    expect(placeOf('/bible/hebr/10?r=5-8')).toBe(placeOf('/bible/hebr/10'));
    expect(placeOf('/bible/hebr/10')).not.toBe(placeOf('/bible/hebr/11'));
    expect(placeOf('/articles?sort=date&id=5')).toBe(placeOf('/articles?id=5'));
    expect(placeOf('/articles/tag/7?n=x&a=5')).toBe(placeOf('/articles?id=5'));
    for (const s of ['/bible', '/bible/hebr', '/articles', '/articles/chronicle', '/home', '/map', '/monasteries/U1?id=5']) expect(placeOf(s), s).toBeNull();
  });
});
