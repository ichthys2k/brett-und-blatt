import { describe, expect, it } from 'vitest';
import { GIPFEL, PLAETZE, SCHNEEGRENZE, WEGE, hochwegDistance, massiv, schneeAnteil } from '../src/gebirge';
import { buildRelief } from '../src/relief';
import { seedNumber } from '../src/rng';
import { WELT_SEED } from '../src/spec';

const relief = buildRelief();
const seed = seedNumber(WELT_SEED);

describe('Hochalb', () => {
  it('hat einen Hauptgipfel weit über der Schneegrenze', () => {
    const [haupt] = GIPFEL;
    const oben = relief.y(haupt!.x, haupt!.z);
    expect(oben).toBeGreaterThan(SCHNEEGRENZE + 180);
    expect(schneeAnteil(haupt!.x, haupt!.z, oben)).toBe(1);
  });

  it('lässt Stadt, Albtrauf und Länder in Ruhe', () => {
    for (const [x, z] of [[0, 0], [-500, 900], [290, 945], [-400, 1600], [-1500, -100], [1400, 1400]] as const) expect(massiv(seed, x, z), `${x}, ${z}`).toBe(0);
  });

  it('hält die Plätze eben', () => {
    for (const p of PLAETZE) expect(Math.abs(relief.y(p.x, p.z) - p.y), p.name).toBeLessThan(6);
  });

  it('führt auf den Wegen ohne unbegehbare Stellen über den Berg', () => {
    for (const [n, weg] of WEGE.entries()) {
      let vor: number | null = null;
      for (let i = 1; i < weg.length; i += 1) {
        const [ax, az] = weg[i - 1]!;
        const [bx, bz] = weg[i]!;
        const lang = Math.hypot(bx - ax, bz - az);
        for (let t = 0; t < lang; t += 2) {
          const [x, z] = [ax + ((bx - ax) * t) / lang, az + ((bz - az) * t) / lang];
          expect(hochwegDistance(x, z)).toBeLessThan(1e-6);
          const y = relief.y(x, z);
          if (vor !== null) expect(Math.abs(y - vor) / 2, `Weg ${n} bei ${Math.round(x)}, ${Math.round(z)}`).toBeLessThan(0.9);
          vor = y;
        }
      }
    }
  });
});
