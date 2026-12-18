import { BLOCK_AIR, getVoxelBlockDef, VOXEL_MAX_Y } from '@brett-und-blatt/welt3d/light';
import { dorfBlockAt } from './gelaende';

/*
 * Begehbarkeit der Karte als Rechenmodell (für Tests und Karten-Werkzeuge, nicht für die Physik):
 * Eine Zelle ist begehbar, wenn darunter fester Boden liegt (kein Wasser) und die beiden Blöcke
 * darüber frei sind (Körperhöhe zwei Blöcke). Ein Schritt geht zu einer Nachbarzelle mit höchstens
 * einem Block Anstieg (Sprunghöhe) und bis zu vier Blöcken Abstieg.
 */

export type BlockLookup = (x: number, y: number, z: number) => number;

export interface WalkCell {
  x: number;
  /** Höhe der Füße (Oberkante des Bodens). */
  y: number;
  z: number;
}

const solid = (id: number): boolean => getVoxelBlockDef(id).solid;

/** Steht man mit den Füßen auf Höhe `y` in `(x, z)`? */
export function standableAt(get: BlockLookup, x: number, y: number, z: number): boolean {
  if (y < 1 || y + 2 >= VOXEL_MAX_Y) return false;
  return solid(get(x, y - 1, z)) && get(x, y, z) === BLOCK_AIR && get(x, y + 1, z) === BLOCK_AIR;
}

const STEP_UP = 1;
const STEP_DOWN = 4;

/** Höhe, auf der man nach einem Schritt nach `(x, z)` steht (höchste erreichbare), oder `null`. */
function stepTarget(get: BlockLookup, from: WalkCell, x: number, z: number): number | null {
  for (let dy = STEP_UP; dy >= -STEP_DOWN; dy -= 1) {
    const y = from.y + dy;
    if (!standableAt(get, x, y, z)) continue;
    // Sprung nach oben braucht Platz über dem Kopf der Ausgangszelle
    if (dy > 0 && get(from.x, from.y + 2, from.z) !== BLOCK_AIR) continue;
    return y;
  }
  return null;
}

export interface ReachOptions {
  /** Karte; Standard ist die unveränderte Dorfkarte. */
  get?: BlockLookup;
  /** Gesperrte Zellen (z. B. Torpassagen, um die Geschlossenheit der Mauer zu prüfen). */
  blocked?: (x: number, y: number, z: number) => boolean;
  /** Suchgebiet (einschließlich), sonst unbegrenzt bis `max` Zellen. */
  area?: readonly [x0: number, z0: number, x1: number, z1: number];
  max?: number;
}

/** Alle von `start` aus zu Fuß erreichbaren Zellen als Menge von `x,y,z`. */
export function reachableFrom(start: WalkCell, options: ReachOptions = {}): Set<string> {
  const get = options.get ?? dorfBlockAt;
  const seen = new Set<string>();
  const key = (x: number, y: number, z: number): string => `${x},${y},${z}`;
  const queue: WalkCell[] = [start];
  seen.add(key(start.x, start.y, start.z));
  const max = options.max ?? 4_000_000;
  for (let head = 0; head < queue.length && seen.size < max; head += 1) {
    const cell = queue[head]!;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const x = cell.x + dx;
      const z = cell.z + dz;
      if (options.area && (x < options.area[0] || x > options.area[2] || z < options.area[1] || z > options.area[3])) continue;
      const y = stepTarget(get, cell, x, z);
      if (y === null) continue;
      if (options.blocked?.(x, y, z)) continue;
      const k = key(x, y, z);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push({ x, y, z });
    }
  }
  return seen;
}

/** Alle Standhöhen über `(x, z)`, von oben nach unten. */
export function findWalkCells(get: BlockLookup, x: number, z: number): number[] {
  const out: number[] = [];
  for (let y = VOXEL_MAX_Y - 3; y >= 1; y -= 1) if (standableAt(get, x, y, z)) out.push(y);
  return out;
}
