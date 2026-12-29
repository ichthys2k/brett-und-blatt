/*
 * Der Ostrand der neuen Landschaft: Dünen bis an einen ewigen Sandsturm. Östlich und südöstlich der Alb liegt nördlich der
 * Donau Wüste und südlich Savanne. Weltkoordinaten in Metern, rein, ohne three und DOM.
 */
import { valueNoise } from '../rng';
import { donauDistance } from './heimat';
import { NEUE_LANDSCHAFT } from './landschaft';
import { donauZ } from './suedkante';
import { albGilt } from './trauf';

/** Hier steht der Sturm (x). */
export const STURM_X = 2860;

/** Östliche Grenze der begehbaren Welt bei `z`, am Rand des Sturms. */
export const ostGrenze = (z: number): number => (NEUE_LANDSCHAFT ? STURM_X - 45 + 60 * (valueNoise(9401, 0, z, 160) - 0.5) : Infinity);

/** Die Ecke im Südosten: Wüste oder Savanne, je nach Seite der Donau; sonst `null`. */
export function suedostLand(x: number, z: number): 'wueste' | 'savanne' | null {
  if (!NEUE_LANDSCHAFT || x < 1150 || z < 700 || albGilt(x, z) > 0.5) return null;
  return z < donauZ(x) ? 'wueste' : 'savanne';
}

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Höhe mit den Dünen vor dem Sturm aus der Höhe `h` davor; Flüsse und Wasser bleiben. */
export function mitDuenen(x: number, z: number, h: number): number {
  if (!NEUE_LANDSCHAFT || x < 2100 || h < -0.3) return h;
  const kamm = 1 - Math.abs(2 * valueNoise(9402, x + 0.6 * z, z * 0.45, 130) - 1);
  return h + 11 * kamm * kamm * smooth(2100, 2500, x) * smooth(25, 90, donauDistance(x, z));
}
