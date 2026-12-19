import { VOXEL_BLOCK_DEFS, getVoxelBlockDef, type VoxelShape } from './chunks';
import type { VoxelBlockQuery } from './voxelPhysics';

/*
 * Blockformen (Welten-Ausbau 3.C, #1843): Halbstufen, Treppen, Zäune, Zauntore, Türen und Falltüren als Teilquader.
 * Rein und ohne three/DOM (`./light`): dieselben Quader nutzen Mesher (Zeichnen), Raycast (Antippen) und Physik (Hülle).
 *
 * Zustand je Block (`meta`, ein Byte):
 * - Bits 0–1 Richtung, in die der Setzende geschaut hat: 0 Nord (−Z), 1 Ost (+X), 2 Süd (+Z), 3 West (−X).
 * - Bit 2 oben (Halbstufe oben, Treppe kopfüber, Falltür oben, obere Türhälfte).
 * - Bit 3 offen (Tür, Zauntor, Falltür).
 * Quader stehen in Blockeinheiten relativ zur kleinsten Ecke des Blocks (0..1; die Hülle eines Zauns reicht bis 1,5).
 */

export const META_DIR_MASK = 0b0011;
export const META_TOP = 0b0100;
export const META_OPEN = 0b1000;

/** Himmelsrichtung 0..3 (Nord, Ost, Süd, West). */
export type VoxelFacing = 0 | 1 | 2 | 3;
/** Schritt (dx, dz) je Richtung. */
export const FACING_STEP: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export function metaFacing(meta: number): VoxelFacing {
  return (meta & META_DIR_MASK) as VoxelFacing;
}
export function metaTop(meta: number): boolean {
  return (meta & META_TOP) !== 0;
}
export function metaOpen(meta: number): boolean {
  return (meta & META_OPEN) !== 0;
}
export function makeMeta(facing: VoxelFacing, top = false, open = false): number {
  return (facing & META_DIR_MASK) | (top ? META_TOP : 0) | (open ? META_OPEN : 0);
}

/** Richtung aus dem Blickwinkel (`yaw`: vorwärts = (−sin, −cos)), wie `facingBlock` bei den Förderbändern. */
export function facingFromYaw(yaw: number): VoxelFacing {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  if (Math.abs(fx) >= Math.abs(fz)) return fx >= 0 ? 1 : 3;
  return fz >= 0 ? 2 : 0;
}

/**
 * Teilquader in Blockeinheiten. `hide` ist eine Bitmaske der Seiten (Bit = Richtung wie `VoxelFaceDir`: +X, −X, +Y, −Y,
 * +Z, −Z), die nie gezeichnet werden, weil sie immer verdeckt sind (Enden der Zaunlatten).
 */
export interface ShapeBox {
  min: readonly [number, number, number];
  max: readonly [number, number, number];
  hide?: number;
}

/** Nachbar eines Blocks relativ zu ihm (für Zaunverbindungen); fehlt = Luft. */
export type ShapeNeighborQuery = (dx: number, dy: number, dz: number) => number;

const SHAPES: readonly VoxelShape[] = (() => {
  const out: VoxelShape[] = new Array(256).fill('cube');
  for (const def of VOXEL_BLOCK_DEFS) out[def.id] = def.shape ?? 'cube';
  return out;
})();

/** Form eines Blocks (`cube` für unbekannte Kennungen). */
export function shapeOf(blockId: number): VoxelShape {
  return SHAPES[blockId & 255]!;
}

/** Formblock (nicht ganzer Würfel)? */
export function isShapedBlock(blockId: number): boolean {
  return SHAPES[blockId & 255] !== 'cube';
}

/** Lässt sich der Block mit „Benutzen“ öffnen und schließen (Tür, Zauntor, Falltür)? */
export function isUsableBlock(blockId: number): boolean {
  const s = SHAPES[blockId & 255];
  return s === 'door' || s === 'gate' || s === 'trapdoor';
}

const CONTAINER_BLOCKS: readonly boolean[] = (() => {
  const out: boolean[] = new Array(256).fill(false);
  for (const def of VOXEL_BLOCK_DEFS) out[def.id] = def.container === true;
  return out;
})();

/** Behälterblock (Kiste): „Benutzen“ öffnet ein Fenster mit Inhalt. */
export function isContainerBlock(blockId: number): boolean {
  return CONTAINER_BLOCKS[blockId & 255] === true;
}

const SIGN_BLOCKS: readonly boolean[] = (() => {
  const out: boolean[] = new Array(256).fill(false);
  for (const def of VOXEL_BLOCK_DEFS) out[def.id] = def.sign === true;
  return out;
})();

/** Schild (3.W2): „Benutzen“ schaltet den Textbaustein weiter (der Zustand `meta` wählt ihn aus einer festen Liste). */
export function isSignBlock(blockId: number): boolean {
  return SIGN_BLOCKS[blockId & 255] === true;
}

const P = 1 / 16;
/** Dicke von Tür und Falltür. */
const THIN = 3 * P;
/**
 * Höhe der Hülle von Zaun und geschlossenem Zauntor: nicht überspringbar. Geplant waren 1,5 Blöcke wie in Minecraft; die
 * Figur springt hier aber 1,6 m hoch (`VOXEL_MOTION_CONFIG.jumpSpeed`), deshalb 1,75 – gezeichnet bleibt der Zaun 1 Block hoch.
 */
export const FENCE_COLLISION_HEIGHT = 1.75;

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hide?: number): ShapeBox =>
  hide ? { min: [x0, y0, z0], max: [x1, y1, z1], hide } : { min: [x0, y0, z0], max: [x1, y1, z1] };

/** Seiten-Bits (wie `VoxelFaceDir`). */
const F_PX = 1;
const F_NX = 2;
const F_PZ = 16;
const F_NZ = 32;
/** Seitenbits beim Drehen um eine Vierteldrehung im Uhrzeigersinn (von oben): −Z → +X → +Z → −X. */
function rotateHide(hide: number): number {
  let out = hide & 0b1100; // oben/unten bleiben
  if (hide & F_NZ) out |= F_PX;
  if (hide & F_PX) out |= F_PZ;
  if (hide & F_PZ) out |= F_NX;
  if (hide & F_NX) out |= F_NZ;
  return out;
}

/** Dreht einen Quader, der für Richtung Nord beschrieben ist, in die Richtung `facing` (um die Blockmitte). */
export function rotateBox(b: ShapeBox, facing: VoxelFacing): ShapeBox {
  let x0 = b.min[0];
  let z0 = b.min[2];
  let x1 = b.max[0];
  let z1 = b.max[2];
  let hide = b.hide ?? 0;
  for (let k = 0; k < facing; k += 1) {
    // (u, w) → (−w, u) um die Mitte: Nord (0, −1) wird Ost (1, 0).
    const nx0 = 1 - z1;
    const nx1 = 1 - z0;
    const nz0 = x0;
    const nz1 = x1;
    x0 = nx0;
    x1 = nx1;
    z0 = nz0;
    z1 = nz1;
    hide = rotateHide(hide);
  }
  return box(x0, b.min[1], z0, x1, b.max[1], z1, hide);
}

/** Verbindet sich ein Zaun mit diesem Nachbarn? Ja bei Zaun, Zauntor und festen ganzen Würfeln. */
export function fenceConnects(neighborId: number): boolean {
  const s = SHAPES[neighborId & 255];
  if (s === 'fence' || s === 'gate') return true;
  if (s !== 'cube') return false;
  const def = getVoxelBlockDef(neighborId);
  return def.solid && def.opaque && !def.liquid && neighborId !== 0;
}

/** Richtungen (0..3), in die ein Zaun verbunden ist. */
export function fenceLinks(neighbor: ShapeNeighborQuery | undefined): boolean[] {
  return FACING_STEP.map(([dx, dz]) => Boolean(neighbor && fenceConnects(neighbor(dx, 0, dz))));
}

const SLAB_BOTTOM = [box(0, 0, 0, 1, 0.5, 1)];
const SLAB_TOP = [box(0, 0.5, 0, 1, 1, 1)];

/**
 * Teilquader zum Zeichnen und Antippen (Raycast) – höchstens bis zur Blockoberkante. Zaunlatten zeigen nur in verbundene
 * Richtungen; ihre Enden sind immer verdeckt (am Pfosten bzw. am Nachbarn) und werden nicht gezeichnet.
 */
export function shapeBoxes(shape: VoxelShape, meta: number, neighbor?: ShapeNeighborQuery): readonly ShapeBox[] {
  const facing = metaFacing(meta);
  const top = metaTop(meta);
  const open = metaOpen(meta);
  switch (shape) {
    case 'cube':
      return [box(0, 0, 0, 1, 1, 1)];
    case 'slab':
      return top ? SLAB_TOP : SLAB_BOTTOM;
    case 'stairs': {
      // Nord: hoher Teil im Norden (kleines z), man steigt in Blickrichtung hinauf.
      const half = top ? box(0, 0.5, 0, 1, 1, 1) : box(0, 0, 0, 1, 0.5, 1);
      const step = top ? box(0, 0, 0, 1, 0.5, 0.5) : box(0, 0.5, 0, 1, 1, 0.5);
      return [half, rotateBox(step, facing)];
    }
    case 'fence': {
      const out: ShapeBox[] = [box(6 * P, 0, 6 * P, 10 * P, 1, 10 * P)];
      const links = fenceLinks(neighbor);
      // Latte nach Norden, beide Enden verdeckt (außen Nachbar, innen Pfosten).
      const rail = box(7 * P, 6 * P, 0, 9 * P, 12 * P, 6 * P, F_NZ | F_PZ);
      for (let d = 0; d < 4; d += 1) if (links[d]) out.push(rotateBox(rail, d as VoxelFacing));
      return out;
    }
    case 'gate': {
      // Nord: das Tor spannt sich quer (entlang X), mittig in z; offen schwingen beide Flügel nach Norden.
      const parts: ShapeBox[] = [box(0, 0, 7 * P, 2 * P, 1, 9 * P), box(14 * P, 0, 7 * P, 1, 1, 9 * P)];
      if (open) parts.push(box(0, 6 * P, 1 * P, 2 * P, 12 * P, 7 * P, F_PZ), box(14 * P, 6 * P, 1 * P, 1, 12 * P, 7 * P, F_PZ));
      else parts.push(box(2 * P, 6 * P, 7 * P, 14 * P, 12 * P, 9 * P, F_PX | F_NX));
      return parts.map((b) => rotateBox(b, facing));
    }
    case 'door': {
      // Nord: geschlossen am Rand zum Setzenden hin (Süden), offen zur Seite nach Westen geschwenkt.
      const plate = open ? box(0, 0, 0, THIN, 1, 1) : box(0, 0, 1 - THIN, 1, 1, 1);
      return [rotateBox(plate, facing)];
    }
    case 'trapdoor': {
      if (open) return [rotateBox(box(0, 0, 0, 1, 1, THIN), facing)];
      return [top ? box(0, 1 - THIN, 0, 1, 1, 1) : box(0, 0, 0, 1, THIN, 1)];
    }
  }
}

/**
 * Hülle für die Physik. Zaun und geschlossenes Zauntor reichen bis `FENCE_COLLISION_HEIGHT` (nicht überspringbar); offene Türen, Tore und
 * Falltüren haben keine Hülle, damit niemand hängen bleibt oder eingeklemmt wird.
 */
export function shapeCollisionBoxes(shape: VoxelShape, meta: number, neighbor?: ShapeNeighborQuery): readonly ShapeBox[] {
  const facing = metaFacing(meta);
  const open = metaOpen(meta);
  switch (shape) {
    case 'fence': {
      const h = FENCE_COLLISION_HEIGHT;
      const out: ShapeBox[] = [box(6 * P, 0, 6 * P, 10 * P, h, 10 * P)];
      const links = fenceLinks(neighbor);
      const arm = box(6 * P, 0, 0, 10 * P, h, 6 * P);
      for (let d = 0; d < 4; d += 1) if (links[d]) out.push(rotateBox(arm, d as VoxelFacing));
      return out;
    }
    case 'gate':
      return open ? [] : [rotateBox(box(0, 0, 6 * P, 1, FENCE_COLLISION_HEIGHT, 10 * P), facing)];
    case 'door':
    case 'trapdoor':
      return open ? [] : shapeBoxes(shape, meta, neighbor);
    default:
      return shapeBoxes(shape, meta, neighbor);
  }
}

/** Ragt die Hülle dieser Form über die Blockoberkante (Zaun, Tor)? Dann prüft die Physik auch die Zeile darunter. */
export function shapeReachesAbove(shape: VoxelShape): boolean {
  return shape === 'fence' || shape === 'gate';
}

/** Nachbarabfrage relativ zu einem Weltblock. */
export function neighborQueryAt(getBlock: VoxelBlockQuery, bx: number, by: number, bz: number): ShapeNeighborQuery {
  return (dx, dy, dz) => getBlock(bx + dx, by + dy, bz + dz);
}

/** Weltquader `[minX, minY, minZ, maxX, maxY, maxZ]`. */
export type WorldAabb = readonly [number, number, number, number, number, number];

const EPS = 1e-4;

/**
 * Hüllen der Blöcke, die ein Quader berührt (Welt-Koordinaten). Ganze feste Würfel liefern ihren Einheitswürfel.
 * `ignoreShapes` lässt Formblöcke weg (Befreien, wenn jemand schon in einer Hülle steckt).
 */
export function voxelCollisionBoxesIn(aabb: WorldAabb, getBlock: VoxelBlockQuery, ignoreShapes = false): WorldAabb[] {
  const out: WorldAabb[] = [];
  forEachCollisionBox(aabb, getBlock, ignoreShapes, (b) => {
    out.push(b);
    return false;
  });
  return out;
}

/** Berührt der Quader eine Hülle der Blockwelt? Ohne Speicher für ganze Würfel. */
export function voxelAabbCollides(aabb: WorldAabb, getBlock: VoxelBlockQuery, ignoreShapes = false): boolean {
  return forEachCollisionBox(aabb, getBlock, ignoreShapes, () => true);
}

function overlaps(a: WorldAabb, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean {
  return a[3] - EPS > x0 && a[0] + EPS < x1 && a[4] - EPS > y0 && a[1] + EPS < y1 && a[5] - EPS > z0 && a[2] + EPS < z1;
}

function forEachCollisionBox(aabb: WorldAabb, getBlock: VoxelBlockQuery, ignoreShapes: boolean, visit: (b: WorldAabb) => boolean): boolean {
  const x0 = Math.floor(aabb[0] + EPS);
  const x1 = Math.floor(aabb[3] - EPS);
  const y0 = Math.floor(aabb[1] + EPS);
  const y1 = Math.floor(aabb[4] - EPS);
  const z0 = Math.floor(aabb[2] + EPS);
  const z1 = Math.floor(aabb[5] - EPS);
  // Eine Zeile tiefer: Zaun und Tor ragen über ihren Block hinaus.
  for (let by = y0 - 1; by <= y1; by += 1) {
    for (let bz = z0; bz <= z1; bz += 1) {
      for (let bx = x0; bx <= x1; bx += 1) {
        const id = getBlock(bx, by, bz);
        const shape = SHAPES[id & 255]!;
        if (shape === 'cube') {
          if (by < y0) continue;
          if (!getVoxelBlockDef(id).solid) continue;
          if (visit([bx, by, bz, bx + 1, by + 1, bz + 1])) return true;
          continue;
        }
        if (ignoreShapes) continue;
        if (by < y0 && !shapeReachesAbove(shape)) continue;
        const meta = getBlock.meta ? getBlock.meta(bx, by, bz) : 0;
        for (const b of shapeCollisionBoxes(shape, meta, neighborQueryAt(getBlock, bx, by, bz))) {
          const wx0 = bx + b.min[0];
          const wy0 = by + b.min[1];
          const wz0 = bz + b.min[2];
          const wx1 = bx + b.max[0];
          const wy1 = by + b.max[1];
          const wz1 = bz + b.max[2];
          if (!overlaps(aabb, wx0, wy0, wz0, wx1, wy1, wz1)) continue;
          if (visit([wx0, wy0, wz0, wx1, wy1, wz1])) return true;
        }
      }
    }
  }
  return false;
}

/** Liegt ein Punkt in einer Hülle der Blockwelt? */
export function voxelPointCollides(x: number, y: number, z: number, getBlock: VoxelBlockQuery): boolean {
  const d = 1e-3;
  return voxelAabbCollides([x - d, y - d, z - d, x + d, y + d, z + d], getBlock);
}

/**
 * Schnitt eines Strahls mit den Teilquadern eines Formblocks bei `(bx, by, bz)` (Slab-Verfahren). Liefert den kleinsten
 * Abstand `t` im Bereich `[tMin, tMax]` und die Außennormale der getroffenen Seite, sonst `null`.
 */
export function rayHitsShape(
  origin: readonly [number, number, number],
  dir: readonly [number, number, number],
  boxes: readonly ShapeBox[],
  bx: number,
  by: number,
  bz: number,
  tMin: number,
  tMax: number,
): { t: number; normal: [number, number, number] } | null {
  let best: { t: number; normal: [number, number, number] } | null = null;
  for (const b of boxes) {
    let lo = tMin;
    let hi = tMax;
    let normal: [number, number, number] = [0, 0, 0];
    let ok = true;
    for (let a = 0; a < 3 && ok; a += 1) {
      const o = origin[a]!;
      const d = dir[a]!;
      const base = a === 0 ? bx : a === 1 ? by : bz;
      const mn = base + b.min[a]!;
      const mx = base + b.max[a]!;
      if (Math.abs(d) < 1e-12) {
        if (o < mn || o > mx) ok = false;
        continue;
      }
      let t0 = (mn - o) / d;
      let t1 = (mx - o) / d;
      let sign = -1;
      if (t0 > t1) {
        const tmp = t0;
        t0 = t1;
        t1 = tmp;
        sign = 1;
      }
      if (t0 > lo) {
        lo = t0;
        normal = [0, 0, 0];
        normal[a] = sign;
      }
      if (t1 < hi) hi = t1;
      if (lo > hi) ok = false;
    }
    if (!ok) continue;
    if (!best || lo < best.t) best = { t: lo, normal };
  }
  return best;
}

/**
 * Zustand beim Setzen eines Formblocks: Richtung aus dem Blick, „oben“ für Halbstufe, Treppe und Falltür aus der
 * Trefferstelle (Unterseite eines Blocks oder obere Hälfte einer Seitenfläche). Ohne Treffer unten.
 */
export function placementMeta(
  shape: VoxelShape,
  yaw: number,
  hit?: { normal: readonly [number, number, number]; point: readonly [number, number, number] } | null,
): number {
  const facing = facingFromYaw(yaw);
  let top = false;
  if (hit) {
    if (hit.normal[1] < 0) top = true;
    else if (hit.normal[1] === 0) {
      const frac = hit.point[1] - Math.floor(hit.point[1]);
      top = frac >= 0.5;
    }
  }
  switch (shape) {
    case 'slab':
      return top ? META_TOP : 0;
    case 'stairs':
    case 'trapdoor':
      return makeMeta(facing, top);
    case 'door':
    case 'gate':
      return makeMeta(facing);
    default:
      return 0;
  }
}
