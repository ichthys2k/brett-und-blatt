import { describe, expect, it } from 'vitest';
import { WATER_Y, buildField, terrainHeight } from '../src/field';
import { ISLAND_IDS } from '../src/islands';
import { MAP_HALF, groundMapData, pathDistance } from '../src/ui/boden';

describe('Bodenkarte von Sammelfieber', () => {
  const size = 256;
  const cell = (MAP_HALF * 2) / size;
  const at = (i: number) => (i + 0.5) * cell - MAP_HALF;

  for (const island of ISLAND_IDS) {
    for (const seed of ['a', 'b', 'c']) {
      it(`${island}/${seed}: Weg, Ufer und Schatten passen zum Gelände`, () => {
        const field = buildField(seed, island);
        const data = groundMapData(field, size);
        let wrong = 0;
        let shade = 0;
        for (let k = 0; k < size; k += 1) {
          for (let i = 0; i < size; i += 1) {
            const o = (k * size + i) * 4;
            const [x, z] = [at(i), at(k)];
            const path = pathDistance(field, x, z);
            const wet = terrainHeight(field, x, z) - WATER_Y;
            // Ein Byte löst rund 1 cm auf; knapp an der Kante darf es kippen.
            if (Math.abs(path) > 0.02 && data[o]! > 127 !== path > 0) wrong += 1;
            if (Math.abs(wet) > 0.02 && data[o + 1]! > 127 !== wet > 0) wrong += 1;
            if (data[o + 2]! > 127) shade += 1;
          }
        }
        expect(wrong).toBe(0);
        expect(shade).toBeGreaterThan(50);
      });
    }
  }

  it('Körbe und Marktplatz stehen auf dem Weg', () => {
    const field = buildField('korb', 'bach');
    expect(pathDistance(field, 0, 0)).toBeGreaterThan(3);
    for (const [x, z] of field.bases) expect(pathDistance(field, x, z)).toBeGreaterThan(3);
  });
});
