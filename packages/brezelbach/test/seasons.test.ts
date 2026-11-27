import { describe, expect, it } from 'vitest';
import { SEASONS, seasonFor } from '../src';

describe('Jahreszeiten (#846)', () => {
  it('meteorologische Jahreszeiten der Nordhalbkugel', () => {
    const at = (month: number, day = 15) => seasonFor(new Date(2026, month - 1, day));
    expect([at(12), at(1), at(2)]).toEqual(['winter', 'winter', 'winter']);
    expect([at(3), at(4), at(5)]).toEqual(['fruehling', 'fruehling', 'fruehling']);
    expect([at(6), at(7), at(8)]).toEqual(['sommer', 'sommer', 'sommer']);
    expect([at(9), at(10), at(11)]).toEqual(['herbst', 'herbst', 'herbst']);
    expect(seasonFor(new Date(2026, 1, 28))).toBe('winter');
    expect(seasonFor(new Date(2026, 2, 1))).toBe('fruehling');
    expect(new Set(SEASONS).size).toBe(4);
  });
});
