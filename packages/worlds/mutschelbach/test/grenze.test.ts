import { describe, expect, it } from 'vitest';
import { begrenze } from '../src/geo/ferne';
import { randBei } from '../src/geo/grenze';
import { NEUE_LANDSCHAFT } from '../src/geo/landschaft';

describe.runIf(NEUE_LANDSCHAFT)('Ränder der Welt', () => {
  it('nennt an jeder Seite den richtigen Rand', () => {
    for (const [rand, x, z] of [['sued', -300, 5000], ['nord', 500, -5000], ['west', -5000, -500], ['ost', 5000, -200]] as const) {
      const [a, b] = begrenze(x, z);
      expect(randBei(a, b), `${rand} ${a}/${b}`).toBe(rand);
    }
  });
});
