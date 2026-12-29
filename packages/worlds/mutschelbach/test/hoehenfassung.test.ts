import { describe, expect, it, vi } from 'vitest';
import { WELT_SEED } from '../src/spec';

/*
 * Höhen der fertigen Welt auf einem festen Raster, auf ganze Zentimeter gerundet, als Prüfsumme je Fassung. Die Raster
 * stehen hier absichtlich als eigene Zahlen: Wer etwas in der Geografie verschiebt, verschiebt die Messpunkte nicht mit.
 */

const SOLL: Readonly<Record<number, string>> = {
  1: '96c3cada',
  2: 'a96ab541',
  3: '18672a8d',
  4: '7cbf6317',
  5: 'a632ce31',
  6: 'b5c9b8c5',
  7: '73519c52',
  8: '07693c0a',
  9: 'cfadabbb',
  10: '9b16197d',
};

/** Je Raster: Ecke im Nordwesten, Ecke im Südosten und Punktabstand in Metern. */
const RASTER: readonly (readonly [x0: number, z0: number, x1: number, z1: number, schritt: number])[] = [
  // Ganze Welt, grob.
  [-3000, -3000, 3000, 3000, 20],
  // Stadt samt Landstraßen.
  [-150, -150, 150, 150, 2.5],
  // Achalm mit Stausee.
  [260, -300, 700, 130, 3],
  // Albtrauf mit Lichtenstein, Georgenberg und Roßberg.
  [-900, 700, 900, 1200, 5],
];

/** FNV-1a über die Höhen in Zentimetern (je vier Byte). */
function pruefsumme(y: (x: number, z: number) => number): string {
  let h = 2166136261;
  for (const [x0, z0, x1, z1, schritt] of RASTER) {
    for (let z = z0; z <= z1; z += schritt) {
      for (let x = x0; x <= x1; x += schritt) {
        const cm = Math.round(y(x, z) * 100);
        for (let b = 0; b < 32; b += 8) h = Math.imul(h ^ ((cm >> b) & 0xff), 16777619) >>> 0;
      }
    }
  }
  return h.toString(16).padStart(8, '0');
}

describe('Höhenfassung von Mutschelbach', () => {
  it.each(['alt', 'neu'])('die Höhen passen zur Fassung (Landschaft „%s“)', async (landschaft) => {
    vi.stubEnv('MUTSCHEL_LANDSCHAFT', landschaft);
    vi.resetModules();
    const { HEIGHT_VERSION, buildRelief } = await import('../src/relief');
    vi.unstubAllEnvs();
    const ist = pruefsumme(buildRelief(WELT_SEED).y);
    expect(ist, `Höhen haben sich geändert: HEIGHT_VERSION erhöhen und neuen Sollwert eintragen (Fassung ${HEIGHT_VERSION}, jetzt ${ist}).`).toBe(SOLL[HEIGHT_VERSION]);
  });
});
