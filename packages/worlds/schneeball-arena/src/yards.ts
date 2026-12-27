import { buildYard, type ArenaLayout, type Point } from './arena';

/*
 * Zwei Abwandlungen des Marktplatzes mit denselben Wegen, Schneemännern und Häusern (so bleibt keine Seite bevorzugt),
 * aber eigenem Innenhof: die Winterbäckerei mit offenem Backhof, die Lawinenglocken mit Eisteich und zwei Glockenplätzen.
 */

/** Die beiden Glocken, weit auseinander: je eine mitten auf einem Weg. */
export const BELL_SPOTS: readonly Point[] = [
  [0, -19],
  [0, 19],
];

/** Die beiden Feuerschalen der Schneeriesen-Karte und der Mantel dazwischen. */
export const FIRE_SPOTS: readonly Point[] = [
  [0, -9],
  [0, 9],
];
export const MANTLE_SPOT: Point = [0, 0];

export const buildGiantYard = (): ArenaLayout =>
  buildYard({
    clumps: [
      [9, -4.3, 1.5],
      [6.5, -11, 1.4],
      [16.8, -5.2, 1.6],
    ],
    brush: [
      [3.5, 6.5, -5.5, -3.5],
      [11, 14, -4, -1.8],
      [1.5, 5.5, -23.6, -21.4],
      [8, 10.8, -13.9, -11.6],
    ],
    gaps: [
      [0, 3.5],
      [7.6, 11.6],
    ],
    floorAt: (x, z) => (Math.hypot(x, z) <= 2.6 || Math.hypot(x, Math.abs(z) - 9) <= 3 ? 2 : null),
  });

export const buildBakeryYard = (): ArenaLayout =>
  buildYard({
    clumps: [
      [9, -4.3, 1.5],
      [16.8, -5.2, 1.6],
      [4, -11, 1.2],
    ],
    brush: [
      [11, 14, -4, -1.8],
      [1.5, 5.5, -23.6, -21.4],
      [8, 10.8, -13.9, -11.6],
    ],
    gaps: [
      [0, 2.2],
      [5, 11.6],
    ],
    floorAt: (x, z) => (Math.abs(x) <= 7 && Math.abs(z) <= 4.5 ? 2 : null),
  });

export const buildBellYard = (): ArenaLayout =>
  buildYard({
    clumps: [
      [9, -4.3, 1.5],
      [5, -10, 1.6],
      [16.8, -5.2, 1.6],
    ],
    brush: [
      [2, 5, -7.5, -5.5],
      [11, 14, -4, -1.8],
      [4, 6.5, -23.6, -21.4],
      [8, 10.8, -13.9, -11.6],
    ],
    gaps: [
      [0, 3.5],
      [7.6, 11.6],
    ],
    floorAt: (x, z) => (Math.hypot(x, Math.abs(z) - 19) <= 3.6 ? 2 : Math.hypot(x, z) <= 4.6 ? 3 : null),
  });
