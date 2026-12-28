/** Felder, Richtungen und Spuren. */
import type { Site } from './site';
import type { BeltCell, CellKey, Dir, LaneKey, Tier } from './types';

export const DX = [1, 0, -1, 0] as const;
export const DY = [0, 1, 0, -1] as const;
export const opposite = (dir: number): Dir => ((dir + 2) & 3) as Dir;

/** Nachbarfeld oder -1 außerhalb der Fläche. */
export function neighbour(cell: CellKey, dir: number, width: number, height: number): CellKey {
  const x = (cell % width) + DX[dir]!;
  const y = Math.floor(cell / width) + DY[dir]!;
  return x < 0 || y < 0 || x >= width || y >= height ? -1 : y * width + x;
}

/** Nachbarfeld oder, wenn dort nur eine Bahn liegt, das Feld dahinter. `over` ist das überquerte Bahnfeld oder -1. */
export function beyond(site: Pick<Site, 'width' | 'height' | 'owner' | 'lanes'>, cell: CellKey, dir: number): { near: CellKey; over: CellKey } {
  const near = neighbour(cell, dir, site.width, site.height);
  if (near < 0 || site.owner[near] || !(site.lanes[near * 2] || site.lanes[near * 2 + 1])) return { near, over: -1 };
  return { near: neighbour(near, dir, site.width, site.height), over: near };
}

/** Wert einer Spur: 0 leer, sonst 1 + Richtung, bei schneller Bahn 5 + Richtung. */
export const laneValue = (dir: Dir, tier: Tier): number => 1 + dir + (tier - 1) * 4;
export const laneDir = (value: number): Dir => ((value - 1) & 3) as Dir;
export const laneTier = (value: number): Tier => (value > 4 ? 2 : 1);
export const ticksPerCell = (value: number): number => (value > 4 ? 5 : 10);

export const laneOf = (belt: BeltCell): LaneKey => belt.at * 2 + (belt.bridge ? 1 : 0);
export const laneCell = (lane: LaneKey): CellKey => lane >> 1;

/**
 * Bahn entlang von Wegpunkten, waagerecht oder senkrecht. `end` ist die Richtung des letzten Felds,
 * ohne Angabe geht es geradeaus weiter.
 */
export function beltPath(width: number, points: readonly (readonly [number, number])[], end?: Dir, tier: Tier = 1): BeltCell[] {
  const cells: BeltCell[] = [];
  let dir: Dir = end ?? 0;
  for (let i = 0; i + 1 < points.length; i++) {
    let [x, y] = points[i]!;
    const [tx, ty] = points[i + 1]!;
    if ((x !== tx) === (y !== ty)) throw new Error('Wegpunkte müssen in einer Reihe liegen');
    dir = tx > x ? 0 : ty > y ? 1 : tx < x ? 2 : 3;
    while (x !== tx || y !== ty) {
      cells.push({ at: y * width + x, dir, tier });
      x += DX[dir]!;
      y += DY[dir]!;
    }
  }
  const [x, y] = points[points.length - 1]!;
  cells.push({ at: y * width + x, dir: end ?? dir, tier });
  return cells;
}
