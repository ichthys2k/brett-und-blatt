/** Wohin die Figur eine Ware legt und welchen Haufen sie meint. */
import type { WareId } from '@brett-und-blatt/fabrik';
import type { Heap } from '@brett-und-blatt/werkort';
import { REACH_M, distance, type Spot } from './aim';

/** So weit neben der Figur, und ab so nah kommt es zum vorhandenen Haufen derselben Ware (Meter). */
const BESIDE_M = 1.4;
const JOIN_M = 2;
/** So viel Platz braucht ein Haufen. */
const ROOM_M = 1;
/** So nah muss der Finger treffen, und so weit reicht der Griff ohne Zielen. */
const TAP_M = 1;
export const GRAB_M = 3;
/** Winkel zur Blickrichtung: erst rechts, dann links, vorn zuletzt. Dort will man weitergraben. */
const SIDES = [-90, 90, -135, 135, 180, -45, 45, 0] as const;

const spotOf = ([x, z]: Heap): Spot => ({ x: x / 10, z: z / 10 });

/** Stelle in Dezimetern; `mine` sind die Haufen, zu denen man etwas dazulegen darf. */
export function layAt(mine: readonly Heap[], all: readonly Heap[], ware: WareId, feet: Spot, yaw: number): Spot {
  const near = mine.filter((h) => h[2] === ware && distance(spotOf(h), feet) <= JOIN_M).sort((a, b) => distance(spotOf(a), feet) - distance(spotOf(b), feet))[0];
  if (near) return { x: near[0], z: near[1] };
  const beside = (angle: number, far: number): Spot => {
    const turn = yaw + (angle * Math.PI) / 180;
    return { x: Math.round((feet.x - Math.sin(turn) * far) * 10) + 0, z: Math.round((feet.z - Math.cos(turn) * far) * 10) + 0 };
  };
  const spots = [BESIDE_M, BESIDE_M + ROOM_M, BESIDE_M + 2 * ROOM_M].flatMap((far) => SIDES.map((angle) => beside(angle, far)));
  return spots.find((s) => all.every((h) => distance(spotOf(h), { x: s.x / 10, z: s.z / 10 }) >= ROOM_M)) ?? spots[0]!;
}

/** Haufen im Umkreis, der nächste zuerst. */
export const heapsNear = (heaps: readonly Heap[], feet: Spot, reach: number): Heap[] =>
  heaps.filter((h) => distance(spotOf(h), feet) <= reach).sort((a, b) => distance(spotOf(a), feet) - distance(spotOf(b), feet));

/** Der angetippte Haufen: `aim` ist der getroffene Boden. */
export const tappedHeap = (heaps: readonly Heap[], aim: Spot, feet: Spot): Heap | null =>
  heapsNear(heaps, aim, TAP_M).find((h) => distance(spotOf(h), feet) <= REACH_M) ?? null;

/** Der Haufen vor der Figur (bis 45 Grad zur Seite); mit `around` auch neben oder hinter ihr. */
export function heapAhead(heaps: readonly Heap[], feet: Spot, yaw: number, around: boolean): Heap | null {
  const near = heapsNear(heaps, feet, GRAB_M);
  const ahead = near.find((h) => {
    const { x, z } = spotOf(h);
    const along = -(x - feet.x) * Math.sin(yaw) - (z - feet.z) * Math.cos(yaw);
    return along >= distance({ x, z }, feet) * Math.SQRT1_2;
  });
  return ahead ?? (around ? (near[0] ?? null) : null);
}
