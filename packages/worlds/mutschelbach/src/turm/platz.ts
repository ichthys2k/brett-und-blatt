/*
 * Turmplatz (Turmbau in der Stadtwelt): eine Wiese östlich vor dem Gartentor. Wer an der Tafel eine Runde beginnt, baut mit
 * richtigen Antworten einen Turm unter die eigene Figur. Der Standort steht nur in `sperre.ts` (`TURM_ORT`), alles andere
 * leitet sich davon ab; so lässt sich der Platz mit einer Zahl verschieben. Rein, ohne three und DOM.
 */
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d';
import { STADT_NEU } from '../stadtNeu/an';
import { TURM_ORT, TURMPLATZ } from './sperre';

export { TURM_ORT, TURMPLATZ };

/** Höhe eines Stockwerks in Metern. */
export const BLOCK_H = 0.8;
/** Kante eines Stockwerks und eines Sockels. */
export const BLOCK_B = 1.8;
export const SOCKEL_H = 0.3;
/** Höchstens so viele Türme: die eigene Figur und fünf Bots. */
export const TURM_PLAETZE = 6;

/** Sockel je Platz: ein Halbrund, offen nach Westen (zum Tor); Platz 0 steht vorn in der Mitte. */
export const SOCKEL: readonly (readonly [number, number])[] = [
  [-5, 0],
  [-3, -5.5],
  [-3, 5.5],
  [2.5, -8],
  [2.5, 8],
  [6, 0],
].map(([x, z]) => [TURM_ORT.x + x!, TURM_ORT.z + z!] as const);

/** Die Tafel am Eingang; wer davor steht, kann eine Runde beginnen. */
export const TAFEL = { x: TURM_ORT.x - 12, z: TURM_ORT.z + 3 } as const;
/** Ankunft per Schnellreise: vor der Tafel, die Kamera im Westen (Blick nach Osten auf die Sockel). */
export const TURM_START = { x: TAFEL.x - 2.5, z: TAFEL.z, yaw: -Math.PI / 2 } as const;

/** In der neuen Stadt (`stadt=neu`) gibt es den Turmplatz nicht; Turmbau spielt man am Stausee. */
export const TURMPLATZ_DA = !STADT_NEU;

export const amTurmplatz = (x: number, z: number): boolean => TURMPLATZ_DA && x > TURMPLATZ.x0 && x < TURMPLATZ.x1 && z > TURMPLATZ.z0 && z < TURMPLATZ.z1;
export const anTafel = (x: number, z: number): boolean => TURMPLATZ_DA && Math.hypot(x - TAFEL.x, z - TAFEL.z) < 3.2;

/** Feste Teile: Sockel und Tafel, jeweils auf dem Gelände. */
export function turmColliders(y: (x: number, z: number) => number): WorldStaticColliderSpec[] {
  if (!TURMPLATZ_DA) return [];
  const sockel: WorldStaticColliderSpec[] = SOCKEL.map(([x, z], i) => ({
    kind: 'cuboid',
    id: `turm-sockel-${i}`,
    position: [x, y(x, z) + SOCKEL_H / 2, z],
    half: [BLOCK_B / 2, SOCKEL_H / 2, BLOCK_B / 2],
  }));
  return [...sockel, { kind: 'cuboid', id: 'turm-tafel', position: [TAFEL.x, y(TAFEL.x, TAFEL.z) + 1.2, TAFEL.z], half: [0.15, 1.2, 1.3] }];
}

/** Sockel eines Platzes; im Hochwasser gibt es mehr Plätze als Sockel. */
export const sockelVon = (platz: number): readonly [number, number] => SOCKEL[platz % SOCKEL.length]!;
