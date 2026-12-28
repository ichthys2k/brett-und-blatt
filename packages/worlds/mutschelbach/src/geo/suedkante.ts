/*
 * Südrand der Alb in der neuen Landschaft (`landschaft.ts`): Die Hochfläche reicht als breites Band bis hierher, erst
 * unter diesem Hang beginnt die Savanne. Die Linie folgt der Vorgabe von Cornelius (28.12.2026). Rein, ohne three und DOM.
 */
import { valueNoise } from '../rng';

/** Obere Hangkante von Westen nach Osten. */
const SUEDKANTE: readonly (readonly [x: number, z: number])[] = [
  [-1100, 1450],
  [-930, 1540],
  [-750, 1650],
  [-600, 1668],
  [-450, 1680],
  [-300, 1690],
  [-150, 1688],
  [0, 1668],
  [150, 1654],
  [300, 1644],
  [450, 1616],
  [600, 1604],
  [750, 1566],
  [900, 1440],
  [1100, 1330],
  [1350, 1200],
];

/** Lage der Kante (z) bei `x`, mit Spornen und Buchten; am Albweg bleibt sie glatt. */
export function suedKante(x: number): number {
  let i = 1;
  while (i < SUEDKANTE.length - 1 && SUEDKANTE[i]![0] < x) i += 1;
  const [[ax, az], [bx, bz]] = [SUEDKANTE[i - 1]!, SUEDKANTE[i]!];
  const t = Math.min(1, Math.max(0, (x - ax) / (bx - ax)));
  const ruhig = Math.min(1, Math.max(0, (Math.abs(x + 200) - 30) / 80));
  return az + (bz - az) * t + ruhig * ((valueNoise(8812, x, 0, 150) - 0.5) * 64 + (valueNoise(8813, x, 0, 46) - 0.5) * 24);
}

/** Abstand zum Südrand in Metern: positiv auf der Alb, negativ davor in der Savanne. */
export const suedAbstand = (x: number, z: number): number => suedKante(x) - z;
