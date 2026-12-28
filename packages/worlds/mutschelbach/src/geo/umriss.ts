/*
 * Verrauschter Umriss eines Landes (Umbau „Klimakranz“): statt der Rechteckkante ein abgerundetes Rechteck, das sich mit
 * zwei Lagen Rauschen nach außen ausbeult. Nach innen ändert sich nichts: Wer 100 m oder mehr im Rechteck steht, steht
 * auch im Umriss so tief. Gerechnet in den lokalen Koordinaten des Landes. Rein, ohne three und DOM.
 */
import { valueNoise } from '../rng';

/** So weit reicht der Umriss höchstens über das Rechteck hinaus. */
export const AUSBEULUNG = 255;
const RUNDUNG = 100;

/** Wie tief `(x, z)` im Land liegt (Meter); 0 ist der Umriss, negativ ist draußen. */
export function umriss(seed: number, g: { x0: number; z0: number; x1: number; z1: number }, x: number, z: number): number {
  const qx = Math.abs(x - (g.x0 + g.x1) / 2) - (g.x1 - g.x0) / 2 + RUNDUNG;
  const qz = Math.abs(z - (g.z0 + g.z1) / 2) - (g.z1 - g.z0) / 2 + RUNDUNG;
  const aussen = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - RUNDUNG;
  if (aussen > AUSBEULUNG) return -1;
  const t = Math.min(1, Math.max(0, (valueNoise(seed + 101, x, z, 190) - 0.25) / 0.55));
  return -aussen + 210 * t * t * (3 - 2 * t) + 45 * valueNoise(seed + 102, x, z, 55);
}
