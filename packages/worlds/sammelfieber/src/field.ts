import {
  createVoxelRng,
  voxelPlatform,
  voxelRock,
  voxelTree,
  type VoxelBlueprint,
  type VoxelBox,
} from '@brett-und-blatt/welt3d/light';

/*
 * Reines Gelände von „Sammelfieber“ (#1690): Insel, Hindernisse, Sammelplätze und Deko entstehen
 * deterministisch aus dem Seed und den Voxel-Generatoren von `welt3d` (keine Zusatz-Assets).
 * Strikt frei von `three`, React und DOM.
 */

export const ARENA_HALF = 17;
export const BASE_RADIUS = 3.2;
export const ROUND_DURATION_MS = 180_000;
export const CARRY_CAP = 4;
export const ITEM_PICK_RADIUS = 1.05;
export const ITEM_RESPAWN_MS = 14_000;
export const ITEM_COUNT = 24;
export const GOLD_VALUE = 3;
export const PLAYER_RADIUS = 0.45;
export const GROUND_Y = 0;
/** Gewinnstufen für 1, 2 und 3 Sterne bei Rundenende (gemeinsamer Vorrat, Wert in Punkten). */
export const STAR_THRESHOLDS = [30, 60, 90] as const;

export type FieldItemKind = 'brezel' | 'gold';

export interface FieldItem {
  id: string;
  kind: FieldItemKind;
  value: number;
  x: number;
  z: number;
}

export interface FieldObstacle {
  id: string;
  kind: 'tree' | 'rock';
  x: number;
  z: number;
  r: number;
  seed: number;
}

export interface FieldDecor {
  id: string;
  x: number;
  z: number;
  seed: number;
}

export interface Field {
  seed: string;
  obstacles: readonly FieldObstacle[];
  items: readonly FieldItem[];
  decor: readonly FieldDecor[];
}

const cache = new Map<string, Field>();

const r3 = (n: number): number => Math.round(n * 1000) / 1000;

export function buildField(seed: string): Field {
  const hit = cache.get(seed);
  if (hit) return hit;
  const rng = createVoxelRng(`sammelfieber/${seed}`);
  const limit = ARENA_HALF - 1.4;

  const obstacles: FieldObstacle[] = [];
  for (let attempt = 0; attempt < 400 && obstacles.length < 14; attempt += 1) {
    const x = r3(rng.range(-limit, limit));
    const z = r3(rng.range(-limit, limit));
    const kind = obstacles.length % 3 === 2 ? 'rock' : 'tree';
    const r = kind === 'tree' ? 0.7 : 0.95;
    if (Math.hypot(x, z) < BASE_RADIUS + 3.5) continue;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 3)) continue;
    obstacles.push({ id: `o${obstacles.length}`, kind, x, z, r, seed: rng.int(1, 9999) });
  }

  const items: FieldItem[] = [];
  for (let attempt = 0; attempt < 2000 && items.length < ITEM_COUNT; attempt += 1) {
    const x = r3(rng.range(-limit, limit));
    const z = r3(rng.range(-limit, limit));
    if (Math.hypot(x, z) < BASE_RADIUS + 2) continue;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 1.4)) continue;
    if (items.some((it) => Math.hypot(it.x - x, it.z - z) < 2.6)) continue;
    const gold = items.length % 6 === 5;
    items.push({
      id: `i${items.length}`,
      kind: gold ? 'gold' : 'brezel',
      value: gold ? GOLD_VALUE : 1,
      x,
      z,
    });
  }

  const decor: FieldDecor[] = [];
  for (let i = 0; i < 16; i += 1) {
    const x = r3(rng.range(-limit, limit));
    const z = r3(rng.range(-limit, limit));
    if (Math.hypot(x, z) < BASE_RADIUS + 0.8) continue;
    decor.push({ id: `d${i}`, x, z, seed: rng.int(1, 9999) });
  }

  const field: Field = { seed, obstacles, items, decor };
  cache.set(seed, field);
  if (cache.size > 24) cache.delete(cache.keys().next().value as string);
  return field;
}

/** Schiebt alle Boxen eines Blaupausen-Objekts an eine Stelle auf der Insel. */
function placed(blueprint: VoxelBlueprint, x: number, y: number, z: number): VoxelBox[] {
  return blueprint.boxes.map((b) => ({ ...b, at: [b.at[0] + x, b.at[1] + y, b.at[2] + z] as const }));
}

/** Boden der Insel: vier Wiesenplatten, die Oberseite liegt auf `GROUND_Y`. */
export function buildGroundBoxes(): VoxelBox[] {
  const half = ARENA_HALF + 1;
  const w = half;
  const boxes: VoxelBox[] = [];
  const height = 0.8;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const plate = voxelPlatform({ id: `sf-boden-${sx}${sz}`, width: w, depth: w, height, theme: 'wiese', origin: 'bottom' });
      boxes.push(...placed(plate, (sx * w) / 2, GROUND_Y - height, (sz * w) / 2));
    }
  }
  return boxes;
}

/** Bäume und Felsen als zusammengeführte Boxen (Hindernisse mit Kollisionskreis). */
export function buildObstacleBoxes(field: Field): VoxelBox[] {
  const boxes: VoxelBox[] = [];
  for (const o of field.obstacles) {
    const blueprint =
      o.kind === 'tree'
        ? voxelTree({ seed: o.seed, id: `sf-baum-${o.id}`, height: 3 })
        : voxelRock({ seed: o.seed, id: `sf-fels-${o.id}`, size: 1.5 });
    boxes.push(...placed(blueprint, o.x, GROUND_Y, o.z));
  }
  return boxes;
}

/** Korb-Rand und Wiesendeko (ohne Kollision). */
export function buildDecorBoxes(field: Field): VoxelBox[] {
  const boxes: VoxelBox[] = [];
  for (const d of field.decor) {
    boxes.push({
      at: [d.x, GROUND_Y + 0.12, d.z],
      size: [0.14, 0.24, 0.14],
      color: d.seed % 2 === 0 ? '#e8c4d8' : '#fff1a8',
      outline: false,
    });
  }
  const ring = 12;
  for (let i = 0; i < ring; i += 1) {
    const a = (i / ring) * Math.PI * 2;
    boxes.push({
      at: [Math.cos(a) * BASE_RADIUS, GROUND_Y + 0.14, Math.sin(a) * BASE_RADIUS],
      size: [0.5, 0.28, 0.5],
      color: i % 2 === 0 ? '#c98644' : '#a4682f',
      outline: false,
    });
  }
  return boxes;
}

/** Schiebt einen Punkt aus Hindernissen heraus und hält ihn auf der Insel. */
export function resolveObstacles(field: Field, x: number, z: number): [number, number] {
  let px = Math.max(-ARENA_HALF, Math.min(ARENA_HALF, x));
  let pz = Math.max(-ARENA_HALF, Math.min(ARENA_HALF, z));
  for (const o of field.obstacles) {
    const dx = px - o.x;
    const dz = pz - o.z;
    const min = o.r + PLAYER_RADIUS;
    const d = Math.hypot(dx, dz);
    if (d < min) {
      if (d < 1e-6) {
        px = o.x + min;
      } else {
        px = o.x + (dx / d) * min;
        pz = o.z + (dz / d) * min;
      }
    }
  }
  return [px, pz];
}
