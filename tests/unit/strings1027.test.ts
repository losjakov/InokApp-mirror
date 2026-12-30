import { describe, expect, it } from 'vitest';
import uk from '@/i18n/uk.json'; import ru from '@/i18n/ru.json'; import en from '@/i18n/en.json';

/** A-317 (30.12.2026): the owner approved these words byte for byte; `monasteries.no_location` is said only for a refused permission */
describe('strings of 1.0.27', () => {
  it('the place', () => expect([uk, ru, en].map((d) => [d['place.finding'], d['place.not_found']])).toEqual([
    ['Визначаємо місце…', 'Не вдалося визначити місце. Спробуйте ще раз за кілька хвилин.'],
    ['Определяем место…', 'Не удалось определить место. Попробуйте ещё раз через несколько минут.'],
    ['Finding your location…', 'Could not find your location. Try again in a few minutes.'],
  ]));
});
