import { BUILDING, BUILDINGS } from '@brett-und-blatt/fabrik';
import { describe, expect, it } from 'vitest';
import { footprints } from '../src/console/fabrikGelaende/footprints';

describe('Grundflächen der Fabrik', () => {
  it('rechnet Gebäude und Bänder in Weltmeter um', () => {
    const breite = 10;
    const spuren = new Uint8Array(100);
    for (const feld of [8, 9, 10, 11]) spuren[feld] = 1;
    const type = BUILDING.quarry;
    const boxes = footprints([{ area: { corner: { x: 700, z: 900 } }, bau: { breite, spuren, gebaeude: [{ id: 1, type, at: 23, filter: -1 }] } }]);
    expect(boxes).toEqual([
      { x0: 703, z0: 902, x1: 703 + BUILDINGS[type]!.width, z1: 902 + BUILDINGS[type]!.height },
      // Ein Band über den Zeilenrand sind zwei Flächen.
      { x0: 708, z0: 900, x1: 710, z1: 901 },
      { x0: 700, z0: 901, x1: 702, z1: 902 },
    ]);
  });
});
