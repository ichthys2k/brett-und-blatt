/** Wohin die Figur gräbt: der getroffene Boden unter Maus oder Finger, sonst die Stelle vor ihren Füßen. */
import { heightAt, type HeightField } from '@brett-und-blatt/gelaende';

export interface Spot {
  x: number;
  z: number;
}

/** So weit reicht die Figur, waagrecht gemessen (Meter). */
export const REACH_M = 6;
/** So weit vor den Füßen gräbt, wer nicht zielt (Tastatur, Controller, Daumenknopf). */
export const AHEAD_M = 3;

/** Stelle vor der Figur; bei `yaw` 0 blickt sie nach −z, wie in `welt3d`. */
export const spotAhead = (feet: Spot, yaw: number): Spot => ({ x: feet.x - Math.sin(yaw) * AHEAD_M, z: feet.z - Math.cos(yaw) * AHEAD_M });

/** Ohne `Math.hypot`: Das rundet nicht in jedem Browser gleich, und in einer Gruppe rechnen alle Geräte dasselbe nach. */
export const distance = (a: Spot, b: Spot): number => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z));

export const inReach = (feet: Spot, spot: Spot): boolean => distance(spot, feet) <= REACH_M;

/** Dieselbe Richtung, aber höchstens so weit, wie die Figur reicht (Zielen über die Bildmitte). */
export function withinReach(feet: Spot, spot: Spot): Spot {
  const far = Math.hypot(spot.x - feet.x, spot.z - feet.z);
  if (far <= REACH_M) return spot;
  // Knapp darunter, damit das Runden sie nicht wieder hinausschiebt.
  const k = (REACH_M - 0.01) / far;
  return { x: feet.x + (spot.x - feet.x) * k, z: feet.z + (spot.z - feet.z) * k };
}

const STEP_M = 0.25;

/** Erste Stelle, an der ein Strahl unter den Boden taucht; `direction` hat die Länge 1. */
export function hitGround(
  field: Pick<HeightField, 'cm'>,
  origin: readonly [number, number, number],
  direction: readonly [number, number, number],
  far: number,
): Spot | null {
  const under = (t: number): boolean => origin[1] + direction[1] * t <= heightAt(field, origin[0] + direction[0] * t, origin[2] + direction[2] * t);
  for (let t = STEP_M; t <= far; t += STEP_M) {
    if (!under(t)) continue;
    let above = t - STEP_M;
    let below = t;
    for (let k = 0; k < 5; k++) {
      const middle = (above + below) / 2;
      if (under(middle)) below = middle;
      else above = middle;
    }
    return { x: origin[0] + direction[0] * below, z: origin[2] + direction[2] * below };
  }
  return null;
}
