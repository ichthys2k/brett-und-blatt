import type { Vec3 } from '../light/types';
import { worldToChunkCoord, type VoxelWorldGrid } from '../voxel/chunks';
import { voxelAabbCollides, type WorldAabb } from '../voxel/shapes';
import { isBodyInWater, type VoxelBlockQuery } from '../voxel/voxelPhysics';

/*
 * Wegfindung (#2110, A3 aus #2107): Begehbarkeitsraster und A*-Suche.
 * Reine Logik ohne three, React und DOM; läuft bei der Raumleitung (Host), die Gäste bekommen nur Posen.
 *
 * Ein Feld ist `cellSize` Meter breit und steht auf Höhe `y` (ganze Zahl, Höhenstufe). Ein Feld ist begehbar,
 * wenn dort eine Figur steht und darunter fester Boden ist.
 */

export interface NavBounds {
  /** Kleinste Feldkoordinate (inklusive) je Achse, in Feldern. */
  min: readonly [number, number, number];
  /** Größe in Feldern je Achse. */
  size: readonly [number, number, number];
}

export interface NavGridOptions {
  cellSize?: number;
  /** Höchster Aufstieg zwischen zwei Nachbarfeldern in Stufen. */
  maxStepUp?: number;
  /** Tiefster Abstieg zwischen zwei Nachbarfeldern in Stufen. */
  maxStepDown?: number;
}

export const DEFAULT_MAX_STEP_UP = 1;
export const DEFAULT_MAX_STEP_DOWN = 2;

const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

export class NavGrid {
  readonly bounds: NavBounds;
  readonly cellSize: number;
  readonly maxStepUp: number;
  readonly maxStepDown: number;
  /** 1 = begehbar. Index `(y * sizeZ + z) * sizeX + x` über lokale Feldkoordinaten. */
  readonly walk: Uint8Array;

  constructor(bounds: NavBounds, options: NavGridOptions = {}) {
    this.bounds = bounds;
    this.cellSize = options.cellSize ?? 1;
    this.maxStepUp = options.maxStepUp ?? DEFAULT_MAX_STEP_UP;
    this.maxStepDown = options.maxStepDown ?? DEFAULT_MAX_STEP_DOWN;
    this.walk = new Uint8Array(bounds.size[0] * bounds.size[1] * bounds.size[2]);
  }

  private index(x: number, y: number, z: number): number {
    const { min, size } = this.bounds;
    const lx = x - min[0];
    const ly = y - min[1];
    const lz = z - min[2];
    if (lx < 0 || ly < 0 || lz < 0 || lx >= size[0] || ly >= size[1] || lz >= size[2]) return -1;
    return (ly * size[2] + lz) * size[0] + lx;
  }

  inside(x: number, y: number, z: number): boolean {
    return this.index(x, y, z) >= 0;
  }

  isWalkable(x: number, y: number, z: number): boolean {
    const i = this.index(x, y, z);
    return i >= 0 && this.walk[i] === 1;
  }

  setWalkable(x: number, y: number, z: number, value: boolean): void {
    const i = this.index(x, y, z);
    if (i >= 0) this.walk[i] = value ? 1 : 0;
  }

  /** Feld unter einer Weltposition (Füße). */
  cellOf(pos: Vec3): [number, number, number] {
    return [Math.floor(pos[0] / this.cellSize), Math.floor(pos[1] + 1e-3), Math.floor(pos[2] / this.cellSize)];
  }

  /** Mitte eines Feldes als Standort der Füße. */
  centerOf(x: number, y: number, z: number): Vec3 {
    return [(x + 0.5) * this.cellSize, y, (z + 0.5) * this.cellSize];
  }

  /** Nächstes begehbares Feld nahe an `pos` (gleiche Spalte zuerst, dann wachsender Ring), sonst `null`. */
  nearestWalkable(pos: Vec3, maxRing = 4): [number, number, number] | null {
    const [cx, cy, cz] = this.cellOf(pos);
    let best: [number, number, number] | null = null;
    let bestD = Infinity;
    for (let r = 0; r <= maxRing; r += 1) {
      for (let dz = -r; dz <= r; dz += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          for (let y = this.bounds.min[1]; y < this.bounds.min[1] + this.bounds.size[1]; y += 1) {
            if (!this.isWalkable(cx + dx, y, cz + dz)) continue;
            const d = dx * dx + dz * dz + (y - cy) * (y - cy) * 4;
            if (d < bestD) {
              bestD = d;
              best = [cx + dx, y, cz + dz];
            }
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /** Alle begehbaren Nachbarn eines Feldes (Schritt, Aufstieg, Abstieg; Diagonalen nur ohne Ecke). */
  neighbors(x: number, y: number, z: number, out: [number, number, number, number][] = []): [number, number, number, number][] {
    out.length = 0;
    for (let d = 0; d < DIRS.length; d += 1) {
      const [dx, dz] = DIRS[d]!;
      const ny = this.levelAt(x + dx, z + dz, y);
      if (ny === null) continue;
      if (dx !== 0 && dz !== 0) {
        // Ecken schneiden verboten: beide Nachbarn der Diagonale müssen selbst begehbar sein.
        if (this.levelAt(x + dx, z, y) === null || this.levelAt(x, z + dz, y) === null) continue;
      }
      out.push([x + dx, ny, z + dz, dx !== 0 && dz !== 0 ? Math.SQRT2 : 1]);
    }
    return out;
  }

  /** Begehbare Höhe in Spalte (x, z), erreichbar von Höhe `fromY` (gleich, hoch bis `maxStepUp`, runter bis `maxStepDown`). */
  private levelAt(x: number, z: number, fromY: number): number | null {
    if (this.isWalkable(x, fromY, z)) return fromY;
    for (let s = 1; s <= this.maxStepUp; s += 1) if (this.isWalkable(x, fromY + s, z)) return fromY + s;
    for (let s = 1; s <= this.maxStepDown; s += 1) if (this.isWalkable(x, fromY - s, z)) return fromY - s;
    return null;
  }
}

/** Zeichnet ein Raster aus Voxeln: begehbar = Figurenkörper frei, fester Boden darunter, kein Wasser. */
export function buildVoxelNavGrid(
  getBlock: VoxelBlockQuery,
  bounds: NavBounds,
  options: NavGridOptions & { radius?: number; height?: number } = {},
): NavGrid {
  const grid = new NavGrid(bounds, { ...options, cellSize: 1 });
  for (let y = bounds.min[1]; y < bounds.min[1] + bounds.size[1]; y += 1) {
    for (let z = bounds.min[2]; z < bounds.min[2] + bounds.size[2]; z += 1) {
      for (let x = bounds.min[0]; x < bounds.min[0] + bounds.size[0]; x += 1) {
        grid.setWalkable(x, y, z, voxelCellWalkable(getBlock, x, y, z, options.radius ?? 0.3, options.height ?? 1.8));
      }
    }
  }
  return grid;
}

function voxelCellWalkable(getBlock: VoxelBlockQuery, x: number, y: number, z: number, radius: number, height: number): boolean {
  const cx = x + 0.5;
  const cz = z + 0.5;
  const body: WorldAabb = [cx - radius, y + 0.01, cz - radius, cx + radius, y + height, cz + radius];
  if (voxelAabbCollides(body, getBlock)) return false;
  const ground: WorldAabb = [cx - radius, y - 0.1, cz - radius, cx + radius, y - 0.01, cz + radius];
  if (!voxelAabbCollides(ground, getBlock)) return false;
  return !isBodyInWater(cx, y, cz, getBlock);
}

/** So viele Stufen über und unter einer Stelle sucht das träge Raster nach Boden. */
const LAZY_LEVELS = 3;

/**
 * Träges Raster für offene Streaming-Welten (#2230): bewertet ein Feld erst, wenn eine Figur es braucht, und merkt es sich
 * bis `forget()`. Es erzeugt nie Chunks: Felder in ungeladenem Gebiet sind nicht begehbar und werden nicht gemerkt, so
 * wartet eine Figur am Rand des Geladenen, statt die Welt zu vergrößern.
 */
export class LazyVoxelNavGrid extends NavGrid {
  private readonly known = new Map<string, boolean>();
  private readonly query: VoxelBlockQuery;

  constructor(
    private readonly world: Pick<VoxelWorldGrid, 'getChunk'>,
    options: NavGridOptions & { radius?: number; height?: number } = {},
  ) {
    super({ min: [0, 0, 0], size: [0, 0, 0] }, { ...options, cellSize: 1 });
    this.radius = options.radius ?? 0.3;
    this.height = options.height ?? 1.8;
    const cell = (x: number, y: number, z: number) => {
      const { coord, idx } = worldToChunkCoord(x, y, z);
      return { chunk: this.world.getChunk(coord), idx };
    };
    const q = ((x, y, z) => {
      const { chunk, idx } = cell(x, y, z);
      return chunk?.blocks[idx] ?? 0;
    }) as VoxelBlockQuery;
    q.meta = (x, y, z) => {
      const { chunk, idx } = cell(x, y, z);
      return chunk?.meta?.[idx] ?? 0;
    };
    this.query = q;
  }

  private readonly radius: number;
  private readonly height: number;

  /** Ist das Gebiet einer Zelle geladen? */
  loadedAt(x: number, y: number, z: number): boolean {
    return this.world.getChunk(worldToChunkCoord(x, y, z).coord) !== undefined;
  }

  /** Gemerktes verwerfen (nach Bauen oder regelmäßig). */
  forget(): void {
    this.known.clear();
  }

  override inside(x: number, y: number, z: number): boolean {
    return this.loadedAt(x, y, z);
  }

  override isWalkable(x: number, y: number, z: number): boolean {
    const key = `${x},${y},${z}`;
    const have = this.known.get(key);
    if (have !== undefined) return have;
    if (!this.loadedAt(x, y - 1, z) || !this.loadedAt(x, Math.floor(y + this.height), z)) return false;
    const ok = voxelCellWalkable(this.query, x, y, z, this.radius, this.height);
    this.known.set(key, ok);
    return ok;
  }

  override setWalkable(): void {
    // Das Raster liest nur die Welt.
  }

  override nearestWalkable(pos: Vec3, maxRing = 2): [number, number, number] | null {
    const [cx, cy, cz] = this.cellOf(pos);
    for (let r = 0; r <= maxRing; r += 1) {
      for (let dz = -r; dz <= r; dz += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          for (let s = 0; s <= LAZY_LEVELS; s += 1) {
            if (this.isWalkable(cx + dx, cy + s, cz + dz)) return [cx + dx, cy + s, cz + dz];
            if (s > 0 && this.isWalkable(cx + dx, cy - s, cz + dz)) return [cx + dx, cy - s, cz + dz];
          }
        }
      }
    }
    return null;
  }
}

/** Nach einer Blockänderung die Felder um (x, y, z) neu bewerten (Spalte ±1, Höhe −1…+2). */
export function refreshVoxelNavCells(grid: NavGrid, getBlock: VoxelBlockQuery, x: number, y: number, z: number, radius = 0.3, height = 1.8): void {
  for (let dz = -1; dz <= 1; dz += 1)
    for (let dx = -1; dx <= 1; dx += 1)
      for (let dy = -1; dy <= 2; dy += 1) {
        const cx = x + dx;
        const cy = y + dy;
        const cz = z + dz;
        if (grid.inside(cx, cy, cz)) grid.setWalkable(cx, cy, cz, voxelCellWalkable(getBlock, cx, cy, cz, radius, height));
      }
}

/** Flaches Raster (eine Höhe) für Inseln und Level auf Feldbasis, `blocked(x, z)` sperrt Felder. */
export function createFlatNavGrid(
  size: readonly [number, number],
  blocked: (x: number, z: number) => boolean,
  options: NavGridOptions & { origin?: readonly [number, number]; y?: number } = {},
): NavGrid {
  const [ox, oz] = options.origin ?? [0, 0];
  const y = options.y ?? 0;
  const grid = new NavGrid({ min: [ox, y, oz], size: [size[0], 1, size[1]] }, options);
  for (let z = oz; z < oz + size[1]; z += 1) for (let x = ox; x < ox + size[0]; x += 1) grid.setWalkable(x, y, z, !blocked(x, z));
  return grid;
}

export interface FindPathOptions {
  /** Höchstens so viele Felder untersuchen (Zeitbudget je Aufruf). */
  maxNodes?: number;
}

export interface PathResult {
  /** Standorte der Füße von Start bis Ziel (Feldmitten), leer bei „kein Weg“. */
  points: Vec3[];
  /** Ziel wirklich erreicht; sonst der Weg zum nächstgelegenen untersuchten Feld. */
  complete: boolean;
}

/** A* über das Raster. Bei Budgetende oder unerreichbarem Ziel kommt ein Teilweg zum Feld nahe am Ziel (`complete: false`). */
export function findPath(grid: NavGrid, from: Vec3, to: Vec3, options: FindPathOptions = {}): PathResult {
  const start = grid.isWalkable(...grid.cellOf(from)) ? grid.cellOf(from) : grid.nearestWalkable(from);
  const goal = grid.isWalkable(...grid.cellOf(to)) ? grid.cellOf(to) : grid.nearestWalkable(to);
  if (!start || !goal) return { points: [], complete: false };
  const maxNodes = options.maxNodes ?? 4000;
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const h = (x: number, z: number, y: number) => {
    const dx = Math.abs(x - goal[0]);
    const dz = Math.abs(z - goal[2]);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz) + Math.abs(y - goal[1]) * 0.1;
  };
  interface Node { x: number; y: number; z: number; g: number; f: number; parent: Node | null }
  const heap: Node[] = [];
  const push = (n: Node) => {
    heap.push(n);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p]!.f <= heap[i]!.f) break;
      [heap[p], heap[i]] = [heap[i]!, heap[p]!];
      i = p;
    }
  };
  const pop = (): Node => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l]!.f < heap[m]!.f) m = l;
        if (r < heap.length && heap[r]!.f < heap[m]!.f) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i]!, heap[m]!];
        i = m;
      }
    }
    return top;
  };
  const best = new Map<string, number>();
  const closed = new Set<string>();
  const startNode: Node = { x: start[0], y: start[1], z: start[2], g: 0, f: h(start[0], start[2], start[1]), parent: null };
  push(startNode);
  best.set(key(start[0], start[1], start[2]), 0);
  let nearest = startNode;
  let nearestH = startNode.f;
  let visited = 0;
  const buf: [number, number, number, number][] = [];
  let found: Node | null = null;
  while (heap.length > 0 && visited < maxNodes) {
    const cur = pop();
    const ck = key(cur.x, cur.y, cur.z);
    if (closed.has(ck)) continue;
    closed.add(ck);
    visited += 1;
    if (cur.x === goal[0] && cur.y === goal[1] && cur.z === goal[2]) {
      found = cur;
      break;
    }
    const hc = h(cur.x, cur.z, cur.y);
    if (hc < nearestH) {
      nearestH = hc;
      nearest = cur;
    }
    for (const [nx, ny, nz, cost] of grid.neighbors(cur.x, cur.y, cur.z, buf)) {
      const nk = key(nx, ny, nz);
      if (closed.has(nk)) continue;
      const g = cur.g + cost + (ny !== cur.y ? 0.25 : 0);
      const old = best.get(nk);
      if (old !== undefined && old <= g) continue;
      best.set(nk, g);
      push({ x: nx, y: ny, z: nz, g, f: g + h(nx, nz, ny), parent: cur });
    }
  }
  const end = found ?? nearest;
  const points: Vec3[] = [];
  for (let n: Node | null = end; n; n = n.parent) points.push(grid.centerOf(n.x, n.y, n.z));
  points.reverse();
  return { points, complete: found !== null };
}
