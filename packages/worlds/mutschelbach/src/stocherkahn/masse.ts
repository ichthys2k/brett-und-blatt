/*
 * Maße des Tübinger Stocherkahns, an die echten Kähne angelehnt: flach gebaut wie eine Zille, an beiden Enden gleich, aus
 * Lärche, neue Kähne höchstens 10,8 m lang und 1,65 m breit mit 0,52 m Bordwand. Die Stange ist bis zu 7 m lang. Alle
 * Angaben in Metern, Höhen über dem Wasserspiegel.
 */
import { WASSER_Y } from '../relief';

export const KAHN = {
  laenge: 10.4,
  breite: 1.55,
  bord: 0.45,
  /** Oberkante des Bodens im Kahn (knapp über dem Wasser, sonst stünde die Wasserfläche im Rumpf). */
  boden: 0.07,
  /** Oberkante der Sitzbretter und des Stands am Heck. */
  sitz: 0.24,
  stand: 0.3,
  stange: 5.8,
} as const;

/** Wo der Stocherer steht (entlang des Kahns, Heck = negativ) und wo man als Fahrgast sitzt. */
export const STAND_Z = -4.15;
export const PLATZ_Z = 0.55;
/** Sitzbretter entlang des Kahns. */
export const SITZBRETTER = [-2.5, -1.5, -0.5, 0.55, 1.6, 2.65] as const;

/** Fußpunkt der Figur beim Stehen am Heck bzw. beim Sitzen (die Sitzpose hängt tiefer als der Fuß). */
export const STAND_Y = WASSER_Y + KAHN.stand;
export const SITZ_Y = WASSER_Y - 0.08;
/** Augenhöhe in der Brille über dem Fußpunkt. */
export const AUGE_STAND = 1.55;
export const AUGE_SITZ = 1.2;

/** Weltpunkt zu einem Punkt im Kahn (`quer` positiv = links, `laengs` positiv = Bug). */
export function imKahnOrt(x: number, z: number, yaw: number, quer: number, laengs: number): [number, number] {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  return [x + c * quer + s * laengs, z - s * quer + c * laengs];
}
