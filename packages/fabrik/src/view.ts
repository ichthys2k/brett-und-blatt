/** Lage der Waren für die Anzeige. Nur hier entstehen Kommazahlen, sie fließen nie in den Kern zurück. */
import { slotOf } from './site';
import type { Strand } from './site';

/**
 * Ort der `j`-ten Ware von vorn, in Feldern ab dem Anfang des Strangs. `time` darf zwischen zwei
 * Takten liegen. Das letzte Feld hat die Nummer Länge - 1.
 */
export function warePosition(s: Strand, j: number, time: number): number {
  const moving = (time - s.entered[slotOf(s, j)]!) / s.ticksPerCell;
  const queued = s.lanes.length - 2 - j + Math.min(1, (time - s.lastOut) / s.ticksPerCell);
  return Math.max(0, Math.min(moving, queued));
}
