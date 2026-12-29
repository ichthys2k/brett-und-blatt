/*
 * Der Nordrand der neuen Landschaft: Tafelberge wie im Hochland von Venezuela, senkrechte Wände mit flachen grünen
 * Gipfeln, Wasserfällen und Wolken. Man kommt bis an den Fuß, nicht hinauf. Weltkoordinaten in Metern, rein, ohne three
 * und DOM.
 */
import { valueNoise } from '../rng';
import { NEUE_LANDSCHAFT } from './landschaft';

/** Fuß der Wände von Westen nach Osten (x steigend). */
export const WAND_FUSS: readonly (readonly [x: number, z: number])[] = [
  [-3100, -2500],
  [-2150, -2500],
  [-1450, -2420],
  [-900, -2700],
  [-200, -2580],
  [500, -2760],
  [1200, -2550],
  [1850, -2150],
  [2450, -1800],
  [3100, -1450],
];

/** Stellen (x), an denen ein Wasserfall von der Wand stürzt. */
export const WASSERFAELLE = [-1650, -520, 420, 1450, 2300] as const;

/** So weit vor dem Fuß ist Schluss (Meter südlich der Wand). */
const ABSTAND = 8;

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Lage des Wandfußes (z) bei `x`, mit Buchten und Pfeilern. */
export function wandZ(x: number): number {
  let i = 1;
  while (i < WAND_FUSS.length - 1 && WAND_FUSS[i]![0] < x) i += 1;
  const [[ax, az], [bx, bz]] = [WAND_FUSS[i - 1]!, WAND_FUSS[i]!];
  const t = Math.min(1, Math.max(0, (x - ax) / (bx - ax)));
  return az + (bz - az) * t + 90 * (valueNoise(9301, x, 0, 210) - 0.5) + 30 * (valueNoise(9302, x, 0, 60) - 0.5);
}

/** Wie weit `(x, z)` hinter dem Wandfuß liegt (Meter nach Norden); davor negativ. */
export const hinterDerWand = (x: number, z: number): number => (NEUE_LANDSCHAFT ? wandZ(x) - z : -Infinity);

/** Nördliche Grenze der begehbaren Welt bei `x`, kurz vor der Wand. */
export const nordGrenze = (x: number): number => (NEUE_LANDSCHAFT ? wandZ(x) + ABSTAND : -Infinity);

/** Höhe der Tafel über dem Land davor bei `x`: meist hoch, dazwischen Scharten. */
export function tafelHoehe(x: number): number {
  return 95 + 95 * smooth(0.3, 0.55, valueNoise(9303, x, 0, 300)) + 26 * (valueNoise(9304, x, 0, 90) - 0.5);
}

/** Höhe mit Schutthalde und Tafelbergen aus der Höhe `h` davor. */
export function mitTafelbergen(x: number, z: number, h: number): number {
  if (!NEUE_LANDSCHAFT || z > -1200) return h;
  const w = hinterDerWand(x, z);
  if (w < -70) return h;
  // Schutt am Fuß, dann die Wand in zwei Stufen, oben fast eben.
  const schutt = 16 * smooth(-70, 4, w);
  const hoch = tafelHoehe(x);
  const wand = hoch * 0.45 * smooth(0, 14, w) + hoch * 0.55 * smooth(22, 36, w);
  const wellen = 9 * valueNoise(9305, x, z, 120) * smooth(36, 80, w);
  return Math.max(h, 0) + schutt + wand + wellen;
}
