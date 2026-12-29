/*
 * Der Westrand der neuen Landschaft: eine tiefe Schlucht mit Wasser auf dem Grund, dahinter der Schwarzwald, ein dichter
 * Tannenwald auf steilen Bergen. Begehbar ist die Welt bis an die östliche Kante. Der Neckar kommt aus der Schlucht.
 * Weltkoordinaten in Metern, rein, ohne three und DOM.
 */
import { valueNoise } from '../rng';
import { flussDistance } from './heimat';
import { NEUE_LANDSCHAFT } from './landschaft';

/** Mitte der Schlucht von Norden nach Süden. */
export const SCHLUCHT: readonly (readonly [x: number, z: number])[] = [
  [-2300, -3100],
  [-2320, -2300],
  [-2250, -1700],
  [-2350, -900],
  [-2230, -300],
  [-2350, 300],
  [-2390, 900],
  [-2430, 1500],
  [-2360, 2100],
  [-2200, 2600],
  [-2120, 3100],
  [-2150, 3700],
];

/** Halbe Breite der Sohle (Meter). */
const SOHLE = 24;
/** So weit reicht die östliche Wand über die Sohle hinaus. */
const WAND = 20;
/** So hoch hebt sich die östliche Kante über das Land davor (Meter), ab `HANG` östlich der Mitte. */
const RANDHOEHE = 14;
const HANG = 190;
/** Bis hierher (östlich der Mitte) kommt man. */
const KANTE = SOHLE + WAND + 6;

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Mitte der Schlucht (x) auf der Höhe `z`. */
export function schluchtX(z: number): number {
  let i = 1;
  while (i < SCHLUCHT.length - 1 && SCHLUCHT[i]![1] < z) i += 1;
  const [[ax, az], [bx, bz]] = [SCHLUCHT[i - 1]!, SCHLUCHT[i]!];
  const t = Math.min(1, Math.max(0, (z - az) / (bz - az)));
  return ax + (bx - ax) * t + 26 * (valueNoise(9201, 0, z, 130) - 0.5);
}

/** Abstand zur Mitte der Schlucht: östlich (bei der Stadt) positiv, im Schwarzwald negativ. */
export const schluchtSeite = (x: number, z: number): number => (NEUE_LANDSCHAFT ? x - schluchtX(z) : Infinity);

/** Liegt `(x, z)` im Schwarzwald, jenseits der Schlucht? */
export const imSchwarzwald = (x: number, z: number): boolean => schluchtSeite(x, z) < -KANTE;

/** Westliche Grenze der begehbaren Welt bei `z`, die östliche Kante der Schlucht. */
export const westGrenze = (z: number): number => (NEUE_LANDSCHAFT ? schluchtX(z) + KANTE : -Infinity);

/** Höhe mit Schlucht und Schwarzwald aus der Höhe `h` davor. */
export function mitSchlucht(x: number, z: number, h: number): number {
  const d = schluchtSeite(x, z);
  if (d >= HANG) return h;
  // Zur Kante hin steigt das Land an, damit die Schlucht tief wirkt; an Flüssen bleibt es, wie es war.
  const rand = h < -0.45 ? h : Math.max(h, 1) + RANDHOEHE * (1 - smooth(KANTE, HANG, d)) * smooth(14, 60, flussDistance(x, z));
  if (d >= SOHLE + WAND) return rand;
  if (d > -SOHLE) {
    const t = smooth(SOHLE, SOHLE + WAND, d);
    // Wo ein Fluss aus der Schlucht kommt, bleibt sein Bett.
    return -3 + (rand + 3) * t;
  }
  // Drüben steigt die Wand höher als das Land diesseits, dahinter bewaldete Berge.
  const w = -d;
  const berg = 14 + 60 * smooth(SOHLE + 30, 320, w) + 45 * (valueNoise(9202, x, z, 210) - 0.35) * smooth(SOHLE + 30, 140, w);
  const oben = Math.max(h, 2) + berg;
  return -3 + (oben + 3) * smooth(SOHLE, SOHLE + WAND + 8, w);
}
