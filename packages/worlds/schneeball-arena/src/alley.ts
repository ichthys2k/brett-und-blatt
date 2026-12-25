import { axisWorld, createStratMap } from '@brett-und-blatt/strategie/light';
import { ARENA_SIZE, budeOf, dress, flagOf, stoveOf, type ArenaLayout, type Point, type SnowmanSpot } from './arena';

/*
 * Die Schneegasse („Die große Kugel“): ein breiter, gerader Weg von Haus zu Haus, an den Seiten kleine Buchten für Lager
 * und Boni. Landschaft, Schneemänner und Lager sind wie auf dem Marktplatz links und rechts gespiegelt, damit keine Seite den
 * besseren Weg zu Punsch oder Kakao hat. Häuser, Öfen, Buden und Fahnen stehen wie auf dem Marktplatz.
 */

/** Halbe Breite der Gasse (m). */
const HALF = 7;

export const ALLEY_LANES: readonly (readonly Point[])[] = [
  [
    [-27, 0],
    [-18, 0],
    [-9, 0],
    [9, 0],
    [18, 0],
    [27, 0],
  ],
];

/** Reihenfolge wie auf dem Marktplatz: Team Brett außen, innen, dann Team Blatt. */
export const ALLEY_SNOWMEN: readonly SnowmanSpot[] = [
  { team: 1, lane: 0, row: 0, x: -9, z: 3.5 },
  { team: 1, lane: 0, row: 1, x: -18, z: -3.5 },
  { team: 2, lane: 0, row: 0, x: 9, z: 3.5 },
  { team: 2, lane: 0, row: 1, x: 18, z: -3.5 },
];

export const ALLEY_CAMPS: readonly Point[] = [
  [-13, -9.5],
  [13, 9.5],
  [13, -9.5],
  [-13, 9.5],
];
const BOON_SPOTS: readonly Point[] = [
  [0, -9.2],
  [0, 9.2],
];
export const ALLEY_BOONS = [
  { kind: 'punsch' as const, x: 0, z: -9.2 },
  { kind: 'kakao' as const, x: 0, z: 9.2 },
];

/** Gebüsch eines Viertels (|x|, |z| von … bis …). */
const BRUSH: readonly (readonly [number, number, number, number])[] = [
  [3, 7, 5, 7],
  [14.5, 17.5, 5, 7],
];
/** Schneehaufen als Deckung: [|x|, |z|, Halbmesser]. */
const CLUMPS: readonly (readonly [number, number, number])[] = [
  [5.5, 2.8, 0.8],
  [14, 3.6, 0.8],
];

export function buildAlley(): ArenaLayout {
  const n = ARENA_SIZE;
  const map = createStratMap(n);
  const blocked = map.blocked;
  const brush = new Uint8Array(n * n);
  const floor = new Uint8Array(n * n);
  const water = new Uint8Array(n * n);
  for (let cz = 0; cz < n; cz += 1) {
    for (let cx = 0; cx < n; cx += 1) {
      const i = cz * n + cx;
      const x = axisWorld(map, cx);
      const z = axisWorld(map, cz);
      const ax = Math.abs(x);
      const az = Math.abs(z);
      const base = Math.hypot(ax - 27.5, z) <= 8.3;
      const street = ax <= 27 && az <= HALF;
      const pocket = [...ALLEY_CAMPS, ...BOON_SPOTS].some(([px, pz]) => Math.hypot(x - px, z - pz) <= 3.6);
      let solid = !(street || base || pocket);
      for (const [x0, z0, r] of CLUMPS) if (Math.hypot(ax - x0, az - z0) <= r) solid = true;
      for (const s of ALLEY_SNOWMEN) if (Math.abs(x - s.x) < 1 && Math.abs(z - s.z) < 1) solid = true;
      for (const t of [1, 2] as const) {
        const [fx, fz] = flagOf(t);
        if (Math.abs(x - fx) < 1 && Math.abs(z - fz) < 1) solid = true;
        const [bx, bz] = budeOf(t);
        if (Math.abs(x - bx) < 1.1 && Math.abs(z - bz) < 1.1) solid = true;
        const [ox, oz] = stoveOf(t);
        if (Math.abs(x - ox) < 1 && Math.abs(z - oz) < 1) solid = true;
      }
      blocked[i] = solid ? 1 : 0;
      if (!solid && BRUSH.some(([x0, x1, z0, z1]) => ax >= x0 && ax <= x1 && az >= z0 && az <= z1)) brush[i] = 1;
      floor[i] = base ? 2 : street && az <= 3.2 ? 1 : 0;
    }
  }
  return { size: n, blocked, brush, floor, water, scenery: dress(map, blocked, water, { snowmen: ALLEY_SNOWMEN, lanes: ALLEY_LANES, half: HALF, lampSides: [[-1, 1]] }) };
}
