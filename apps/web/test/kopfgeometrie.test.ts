import { Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { CORNERS, cubeCount, missingForCuboid, pickTask, randomWalk, sameViews } from '../src/lib/kopfgeometrie';

describe('Kopfgeometrie', () => {
  it('läuft nur über Kanten und endet an der richtigen Ecke', () => {
    const steps: Record<string, [number, number]> = { 'nach links': [0, -1], 'nach rechts': [0, 1], 'nach unten': [1, -1], 'nach oben': [1, 1], 'nach vorne': [2, -1], 'nach hinten': [2, 1] };
    for (let seed = 0; seed < 100; seed++) {
      const walk = randomWalk(Rng.fromSeed(String(seed)), 6);
      const at = [...CORNERS[walk.start]!];
      for (const word of walk.steps) {
        const [axis, by] = steps[word]!;
        at[axis]! += by;
        expect([0, 1]).toContain(at[axis]);
      }
      expect(at).toEqual(CORNERS[walk.end]);
    }
  });

  it('zählt Würfel und fehlende Würfel zum Quader', () => {
    const h = [
      [2, 1],
      [0, 1],
    ];
    expect(cubeCount(h)).toBe(4);
    expect(missingForCuboid(h)).toBe(4);
  });

  it('bietet genau ein Gebäude an, das zu den Ansichten passt', () => {
    for (let seed = 0; seed < 100; seed++) {
      const { target, options } = pickTask(Rng.fromSeed(String(seed)), 3, seed % 2 ? 2 : 3);
      expect(options).toHaveLength(4);
      expect(options.filter((o) => sameViews(o, target))).toHaveLength(1);
    }
  });
});
