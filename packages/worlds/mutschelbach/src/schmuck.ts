import type { Bau } from './bau';
import { hash2, seedNumber } from './rng';
import { CELL, STADT_HALB } from './spec';
import { MARKT_HALB } from './stadt';

/*
 * Schmuck der Stadt (#2101): Laternen und Bänke entlang der Hauptstraßen, Straßenfahnen, Bäume und Hecken in den Ecken,
 * Karren, Räder und Steine als Streu. Nur Kenney-Bausteine; fast alles ohne Kollision, damit die Straßen frei bleiben.
 */

const TOWN = 'fantasy-town-kit';

/** Abstand der Straßenmöbel von der Straßenmitte (Straße ist 3 Zellen breit, die Häuser stehen ab 1,5 Zellen). */
const RAND = 1.5 * CELL + 0.45;

export function baueSchmuck(b: Bau, seedText: string): void {
  const seed = seedNumber(seedText) + 99;
  b.from = 'schmuck';
  let n = 0;
  // Entlang der vier Straßenarme zwischen Markt und Tor: Laterne alle vier Zellen, dazwischen Bank oder Fahne.
  for (let i = MARKT_HALB + 1; i < STADT_HALB - 1; i += 2) {
    const t = i * CELL;
    for (const dir of [-1, 1]) {
      for (const side of [-1, 1]) {
        const r = hash2(seed, i * 7 + dir, side + 5);
        const along = dir * t;
        const across = side * RAND;
        for (const achse of ['z', 'x'] as const) {
          const x = achse === 'z' ? across : along;
          const z = achse === 'z' ? along : across;
          const gerade = (i - MARKT_HALB) % 4 === 1;
          if (gerade) {
            b.put(TOWN, 'lantern', [x, 0, z], 0, CELL);
          } else if (r < 0.34) {
            // Bank, mit der Lehne zur Hauswand.
            const rot = achse === 'z' ? (side > 0 ? 270 : 90) : side > 0 ? 180 : 0;
            b.put(TOWN, 'stall-bench', [x, 0, z], rot as 0 | 90 | 180 | 270, CELL * 0.8);
          } else if (r < 0.62) {
            // Straßenfahne: Holzpfosten mit rotem oder grünem Banner.
            b.put(TOWN, 'pillar-wood', [x, 0, z], 0, [CELL * 1.4, CELL * 2.6, CELL * 1.4]);
            b.put(TOWN, n++ % 2 === 0 ? 'banner-red' : 'banner-green', [x, CELL * 0.9, z], achse === 'z' ? 90 : 0, CELL * 1.5);
          } else if (r < 0.8) {
            b.put(TOWN, 'tree', [x, 0, z], 0, 2.8, true);
          }
        }
      }
    }
  }
  // Streu: Karren, Räder und kleine Steine an den Straßenrändern nahe dem Markt.
  for (let k = 0; k < 14; k += 1) {
    const ang = hash2(seed, k, 1) * Math.PI * 2;
    const rad = (MARKT_HALB + 1.2 + hash2(seed, k, 2) * 3) * CELL;
    const x = Math.cos(ang) * rad;
    const z = Math.sin(ang) * rad;
    // nicht auf den Straßen
    if (Math.abs(x) < 1.8 * CELL || Math.abs(z) < 1.8 * CELL) continue;
    const kind = hash2(seed, k, 3);
    if (kind < 0.4) b.put(TOWN, 'cart', [x, 0, z], 0, CELL * 0.9);
    else if (kind < 0.7) b.put(TOWN, 'wheel', [x, 0, z], 0, CELL * 0.7);
    else b.put(TOWN, 'rock-small', [x, 0, z], 0, CELL * 0.7);
  }
}
