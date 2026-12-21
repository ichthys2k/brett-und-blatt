import { ACHIEVEMENTS } from '../packages/brezelbach/src';
import { HOF_MARKS } from '../packages/hof/src';
import { describe, expect, it } from 'vitest';

describe('Hof und Mutschelbach bleiben im Gleichschritt (#988)', () => {
  it('jede Marke des Hofs hat genau einen Stempel in Mutschelbach', () => {
    const stamps = ACHIEVEMENTS.filter((a) => a.id.startsWith('hof-'));
    expect(stamps.length).toBe(HOF_MARKS.length);
  });
});
