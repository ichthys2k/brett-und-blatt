import { describe, expect, it } from 'vitest';
import { schimmerAn } from '../src/durchschimmern';
import { belegteFlaechen, GRASFELD, grasImFeld } from '../src/grasnarbe';
import { FUSS_R, MITTE } from '../src/ruebenacker/huegel';
import { buildRelief, WASSER_Y } from '../src/relief';

describe('Grasnarbe', () => {
  const relief = buildRelief();
  const leer = belegteFlaechen();
  const felder: [number, number][] = [];
  for (let cx = -12; cx <= 12; cx += 3) for (let cz = -12; cz <= 12; cz += 3) felder.push([cx, cz]);
  const alle = felder.flatMap(([cx, cz]) => grasImFeld(relief, leer, cx, cz));

  it('wächst wiederholbar, über Wasser und im eigenen Feld', () => {
    expect(alle.length).toBeGreaterThan(1000);
    expect(grasImFeld(relief, leer, 3, 3)).toEqual(grasImFeld(relief, leer, 3, 3));
    for (const h of grasImFeld(relief, leer, 3, 3)) {
      expect(h.x).toBeGreaterThanOrEqual(3 * GRASFELD);
      expect(h.x).toBeLessThan(4 * GRASFELD);
      expect(h.y).toBeGreaterThan(WASSER_Y);
    }
  });

  it('nur auf grünem Boden', () => {
    // Über einem Lager nimmt das Gras mit Absicht dessen Ton an.
    for (const h of alle.filter((h) => !schimmerAn(h.x, h.z))) expect(h.farbe[1]).toBeGreaterThan(h.farbe[0]);
  });

  it('spart Bausteine und den Rübenacker aus', () => {
    const teil = { kit: 'nature-kit', model: 'ground_grass', pos: [56, 0, 56] as [number, number, number], scale: 8 };
    const belegt = belegteFlaechen([teil]);
    expect(belegt.belegt(56, 56)).toBe(true);
    expect(belegt.belegt(80, 80)).toBe(false);
    for (let cx = 11; cx <= 14; cx += 1) for (let cz = 11; cz <= 14; cz += 1) for (const h of grasImFeld(relief, leer, cx, cz)) expect(Math.hypot(h.x - MITTE.x, h.z - MITTE.z)).toBeGreaterThan(FUSS_R);
  });
});
