import type { Vec3, WorldInput } from '../light/types';
import { BLOCK_WATER, getVoxelBlockDef } from './chunks';
import { fluidCurrentAt, pointInFluid } from './wasser';
import { neighborQueryAt, rayHitsShape, shapeBoxes, shapeOf, voxelAabbCollides, voxelCollisionBoxesIn } from './shapes';

/*
 * Schnelle Voxel-AABB-Sweep-Physik + DDA-Voxel-Raycast (#1611, W8 #1620).
 * Ersetzt Rapier-TriMesh für veränderliche Blockwelten, deterministisch und frei von `three` (`./light`).
 */

/**
 * Blockabfrage `(x, y, z) => Kennung`. Optional `meta` für den Zustand der Formblöcke (#1843: Tür offen, Treppe gedreht);
 * ohne `meta` gilt Zustand 0. `VoxelWorldGrid.blockQuery()` liefert beides.
 */
export type VoxelBlockQuery = ((wx: number, wy: number, wz: number) => number) & {
  meta?: (wx: number, wy: number, wz: number) => number;
  /**
   * Abgeleitetes Fließwasser (3.B, #1848): Byte aus `ChunkFluidField` (Bits 0–3 Stufe, Bit 4 fällt) für eine Luftzelle;
   * fehlt = kein Fließwasser (Schalter aus).
   */
  fluid?: (wx: number, wy: number, wz: number) => number;
};

export interface VoxelRaycastHit {
  blockPos: readonly [number, number, number];
  normal: readonly [number, number, number];
  placePos: readonly [number, number, number];
  blockId: number;
  distance: number;
  /** Trefferstelle in Weltkoordinaten (Halbstufe oben/unten nach Trefferhöhe, #1843). */
  point: readonly [number, number, number];
}

export interface VoxelCharacterState {
  pos: Vec3;
  vel: Vec3;
  grounded: boolean;
  inWater: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  /** Höhe, von der der laufende Sprung ausging; `null`/fehlt: nicht gesprungen (keine Kante greifen). */
  jumpFromY?: number | null;
  /** Zustand der erweiterten Bewegung (`stepVoxelMotion`: Hecht, Wand, Kante, Leiter, Stolpern); fehlt in älteren Ständen. */
  motion?: import('@brett-und-blatt/physik3d/character').CharacterMotionState;
}

export interface VoxelCharacterConfig {
  radius?: number;
  height?: number;
  walkSpeed?: number;
  sprintSpeed?: number;
  swimSpeed?: number;
  jumpSpeed?: number;
  swimUpSpeed?: number;
  gravity?: number;
  waterGravity?: number;
  coyoteTime?: number;
  jumpBufferTime?: number;
}

const EPS = 1e-4;

export function createVoxelCharacterState(pos: Vec3): VoxelCharacterState {
  return {
    pos: [pos[0], pos[1], pos[2]],
    vel: [0, 0, 0],
    grounded: false,
    inWater: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
  };
}

/**
 * 3D-DDA-Raycast (Amanatides-Woo) durch ein Einheitsvoxelraster (`1 m`).
 * Gibt getroffene Blockkoordinaten, Außennormale und Nachbarfeld zum Platzieren zurück.
 */
export function raycastVoxel(
  origin: Vec3,
  direction: Vec3,
  maxDistance: number,
  getBlock: VoxelBlockQuery,
  includeLiquid = false,
): VoxelRaycastHit | null {
  const len = Math.hypot(direction[0], direction[1], direction[2]);
  if (!Number.isFinite(len) || len < 1e-6 || maxDistance <= 0) return null;
  const dx = direction[0] / len;
  const dy = direction[1] / len;
  const dz = direction[2] / len;

  let vx = Math.floor(origin[0]);
  let vy = Math.floor(origin[1]);
  let vz = Math.floor(origin[2]);

  const isTargetBlock = (id: number): boolean => {
    const def = getVoxelBlockDef(id);
    return def.solid || (includeLiquid && def.liquid);
  };
  const at = (t: number): [number, number, number] => [origin[0] + dx * t, origin[1] + dy * t, origin[2] + dz * t];
  /** Formblöcke (#1843) trifft der Strahl nur auf ihren Teilquadern; `null` = durch die Zelle hindurch. */
  const shapeHit = (id: number, bx: number, by: number, bz: number, enterNormal: readonly [number, number, number]): VoxelRaycastHit | null => {
    const shape = shapeOf(id);
    const meta = getBlock.meta ? getBlock.meta(bx, by, bz) : 0;
    const boxes = shapeBoxes(shape, meta, neighborQueryAt(getBlock, bx, by, bz));
    // Ab 0 suchen: die Quader liegen ganz in dieser Zelle, ihr erster Schnitt ist der Treffer (die Eintrittszeit der Zelle ist
    // beim Start auf einer Zellgrenze um einen Schritt zu groß, siehe `tMax… === 0` unten).
    const r = rayHitsShape(origin, [dx, dy, dz], boxes, bx, by, bz, 0, maxDistance);
    if (!r || r.t > maxDistance) return null;
    const n = r.normal[0] === 0 && r.normal[1] === 0 && r.normal[2] === 0 ? enterNormal : r.normal;
    // Liegt die getroffene Seite innen (Oberseite einer unteren Halbstufe), wird in der Zelle davor gesetzt bzw. darüber.
    return {
      blockPos: [bx, by, bz],
      normal: [n[0], n[1], n[2]],
      placePos: [bx + n[0], by + n[1], bz + n[2]],
      blockId: id,
      distance: r.t,
      point: at(r.t),
    };
  };

  const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

  const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : Number.POSITIVE_INFINITY;
  const tDeltaY = stepY !== 0 ? Math.abs(1 / dy) : Number.POSITIVE_INFINITY;
  const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dz) : Number.POSITIVE_INFINITY;

  let tMaxX =
    stepX > 0
      ? (vx + 1 - origin[0]) * tDeltaX
      : stepX < 0
        ? (origin[0] - vx) * tDeltaX
        : Number.POSITIVE_INFINITY;
  let tMaxY =
    stepY > 0
      ? (vy + 1 - origin[1]) * tDeltaY
      : stepY < 0
        ? (origin[1] - vy) * tDeltaY
        : Number.POSITIVE_INFINITY;
  let tMaxZ =
    stepZ > 0
      ? (vz + 1 - origin[2]) * tDeltaZ
      : stepZ < 0
        ? (origin[2] - vz) * tDeltaZ
        : Number.POSITIVE_INFINITY;

  if (tMaxX === 0) tMaxX = tDeltaX;
  if (tMaxY === 0) tMaxY = tDeltaY;
  if (tMaxZ === 0) tMaxZ = tDeltaZ;

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let dist = 0;

  // Falls Ursprung knapp innerhalb eines festen Blocks startet, sofortiger Treffer mit Gegenrichtung
  const startId = getBlock(vx, vy, vz);
  if (isTargetBlock(startId)) {
    if (shapeOf(startId) === 'cube') {
      return {
        blockPos: [vx, vy, vz],
        normal: [0, 1, 0],
        placePos: [vx, vy + 1, vz],
        blockId: startId,
        distance: 0,
        point: [origin[0], origin[1], origin[2]],
      };
    }
    const hit = shapeHit(startId, vx, vy, vz, [0, 1, 0]);
    if (hit) return hit;
  }

  for (let iter = 0; iter < 128; iter += 1) {
    if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
      dist = tMaxX;
      if (dist > maxDistance) return null;
      vx += stepX;
      tMaxX += tDeltaX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tMaxY <= tMaxZ) {
      dist = tMaxY;
      if (dist > maxDistance) return null;
      vy += stepY;
      tMaxY += tDeltaY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      dist = tMaxZ;
      if (dist > maxDistance) return null;
      vz += stepZ;
      tMaxZ += tDeltaZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }

    const blockId = getBlock(vx, vy, vz);
    if (isTargetBlock(blockId)) {
      if (shapeOf(blockId) !== 'cube') {
        const hit = shapeHit(blockId, vx, vy, vz, [nx, ny, nz]);
        if (hit) return hit;
        continue;
      }
      return {
        blockPos: [vx, vy, vz],
        normal: [nx, ny, nz],
        placePos: [vx + nx, vy + ny, vz + nz],
        blockId,
        distance: dist,
        point: at(dist),
      };
    }
  }

  return null;
}

function aabbCollidesVoxel(
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  getBlock: VoxelBlockQuery,
): boolean {
  // Ganze Würfel wie bisher, Formblöcke (#1843) über ihre Teilquader.
  return voxelAabbCollides([x - radius, y, z - radius, x + radius, y + height, z + radius], getBlock);
}

/**
 * Wohin ein Körper beim Anstoßen bündig rückt (#1843): an die Ober-/Unterkante bzw. Seitenfläche der berührten Hüllen.
 * Für ganze Würfel gleich dem bisherigen Runden auf Blockgrenzen. `axis` 0 = X, 1 = Y, 2 = Z; `dir` die Bewegungsrichtung.
 */
export function voxelContactPlane(
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  axis: 0 | 1 | 2,
  dir: number,
  getBlock: VoxelBlockQuery,
): number | null {
  const boxes = voxelCollisionBoxesIn([x - radius, y, z - radius, x + radius, y + height, z + radius], getBlock);
  if (boxes.length === 0) return null;
  let plane = dir > 0 ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
  for (const b of boxes) {
    plane = dir > 0 ? Math.min(plane, b[axis]!) : Math.max(plane, b[axis + 3]!);
  }
  return plane;
}

/** Prüft, ob ein neuer Block bei `(bx, by, bz)` die Spielfigur verdrängen würde. */
export function wouldBlockOverlapPlayer(
  bx: number,
  by: number,
  bz: number,
  playerPos: Vec3,
  radius = 0.3,
  height = 1.65,
): boolean {
  const px0 = playerPos[0] - radius + EPS;
  const px1 = playerPos[0] + radius - EPS;
  const py0 = playerPos[1] + EPS;
  const py1 = playerPos[1] + height - EPS;
  const pz0 = playerPos[2] - radius + EPS;
  const pz1 = playerPos[2] + radius - EPS;
  return px1 > bx && px0 < bx + 1 && py1 > by && py0 < by + 1 && pz1 > bz && pz0 < bz + 1;
}

/** Im Wasser: Füße oder Hüfte in einer Quelle oder unter der Oberfläche von Fließwasser (#1848). */
export function isBodyInWater(x: number, y: number, z: number, getBlock: VoxelBlockQuery): boolean {
  const bx = Math.floor(x);
  const bz = Math.floor(z);
  const feet = getBlock(bx, Math.floor(y + 0.15), bz);
  const waist = getBlock(bx, Math.floor(y + 0.9), bz);
  if (feet === BLOCK_WATER || waist === BLOCK_WATER) return true;
  if (!getBlock.fluid) return false;
  return pointInFluid(getBlock, x, y + 0.15, z) || pointInFluid(getBlock, x, y + 0.9, z);
}

/** Deterministischer AABB-Sweep-Schritt mit Laufen, Springen, Coyote-Time und Schwimmen. */
export function stepVoxelCharacter(
  prev: VoxelCharacterState,
  input: Pick<WorldInput, 'move' | 'sprintHeld' | 'jumpPressed' | 'jumpHeld'>,
  cameraYaw: number,
  dt: number,
  getBlock: VoxelBlockQuery,
  config: VoxelCharacterConfig = {},
): VoxelCharacterState {
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0;
  if (safeDt === 0) return prev;

  const radius = config.radius ?? 0.3;
  const height = config.height ?? 1.65;
  const walkSpeed = config.walkSpeed ?? 5.2;
  const sprintSpeed = config.sprintSpeed ?? 7.6;
  const swimSpeed = config.swimSpeed ?? 3.6;
  const jumpSpeed = config.jumpSpeed ?? 8.2;
  const swimUpSpeed = config.swimUpSpeed ?? 4.2;
  const gravity = config.gravity ?? 21;
  const waterGravity = config.waterGravity ?? 6.5;
  const coyoteMax = config.coyoteTime ?? 0.12;
  const jumpBufMax = config.jumpBufferTime ?? 0.12;

  const inWater = isBodyInWater(prev.pos[0], prev.pos[1], prev.pos[2], getBlock);

  // Horizontalbewegung aus Blickwinkel (Kamera-vorwärts = (-sin(yaw), -cos(yaw)), rechts = (cos(yaw), -sin(yaw)))
  const rawX = Number.isFinite(input.move[0]) ? Math.max(-1, Math.min(1, input.move[0])) : 0;
  const rawZ = Number.isFinite(input.move[1]) ? Math.max(-1, Math.min(1, input.move[1])) : 0;
  const mag = Math.hypot(rawX, rawZ);
  const mx = mag > 1 ? rawX / mag : rawX;
  const mz = mag > 1 ? rawZ / mag : rawZ;

  const cosY = Math.cos(cameraYaw);
  const sinY = Math.sin(cameraYaw);
  // input.move[1] > 0 bedeutet vorwärts (entspricht Kamera-Vorwärts)
  const dirX = cosY * mx - sinY * mz;
  const dirZ = -sinY * mx - cosY * mz;
  const speed = inWater ? swimSpeed : input.sprintHeld ? sprintSpeed : walkSpeed;

  // Strömung im Fließwasser (#1848): schiebt leicht waagerecht mit, nie nach unten.
  const current = inWater ? fluidCurrentAt(getBlock, prev.pos[0], prev.pos[1] + 0.15, prev.pos[2]) : ([0, 0] as const);
  const targetVx = dirX * speed + current[0];
  const targetVz = dirZ * speed + current[1];
  const accel = prev.grounded ? 18 : inWater ? 8 : 10;
  const blend = Math.min(1, accel * safeDt);
  let vx = prev.vel[0] + (targetVx - prev.vel[0]) * blend;
  let vz = prev.vel[2] + (targetVz - prev.vel[2]) * blend;
  let vy = prev.vel[1];

  let coyoteTimer = prev.grounded ? coyoteMax : Math.max(0, prev.coyoteTimer - safeDt);
  let jumpBufferTimer = input.jumpPressed ? jumpBufMax : Math.max(0, prev.jumpBufferTimer - safeDt);

  if (inWater) {
    if (input.jumpHeld || input.jumpPressed) {
      vy += (swimUpSpeed - vy) * Math.min(1, 10 * safeDt);
    } else {
      vy -= waterGravity * safeDt;
      if (vy < -3.2) vy = -3.2;
    }
    jumpBufferTimer = 0;
  } else {
    if (jumpBufferTimer > 0 && coyoteTimer > 0) {
      vy = jumpSpeed;
      coyoteTimer = 0;
      jumpBufferTimer = 0;
    }
    vy = Math.max(-28, vy - gravity * safeDt);
  }

  let px = prev.pos[0];
  let py = prev.pos[1];
  let pz = prev.pos[2];
  let grounded = false;

  // 1. Vertikaler Sweep
  const nextY = py + vy * safeDt;
  if (!aabbCollidesVoxel(px, nextY, pz, radius, height, getBlock)) {
    py = nextY;
  } else {
    if (vy < 0) {
      grounded = true;
      // Exakt auf die Oberkante der berührten Hülle aufsetzen (ganzer Block oder Halbstufe)
      py = voxelContactPlane(px, nextY, pz, radius, height, 1, -1, getBlock) ?? Math.floor(nextY + EPS) + 1;
      if (aabbCollidesVoxel(px, py, pz, radius, height, getBlock)) {
        py = prev.pos[1];
      }
    } else if (vy > 0) {
      py = (voxelContactPlane(px, nextY, pz, radius, height, 1, 1, getBlock) ?? Math.floor(nextY + height - EPS)) - height;
      if (aabbCollidesVoxel(px, py, pz, radius, height, getBlock)) {
        py = prev.pos[1];
      }
    }
    vy = 0;
  }

  // 2. X-Sweep
  const nextX = px + vx * safeDt;
  if (!aabbCollidesVoxel(nextX, py, pz, radius, height, getBlock)) {
    px = nextX;
  } else {
    const plane = voxelContactPlane(nextX, py, pz, radius, height, 0, vx, getBlock);
    if (vx > 0) {
      px = (plane ?? Math.floor(nextX + radius - EPS)) - radius;
    } else if (vx < 0) {
      px = (plane ?? Math.floor(nextX - radius + EPS) + 1) + radius;
    }
    if (aabbCollidesVoxel(px, py, pz, radius, height, getBlock)) {
      px = prev.pos[0];
    }
    vx = 0;
  }

  // 3. Z-Sweep
  const nextZ = pz + vz * safeDt;
  if (!aabbCollidesVoxel(px, py, nextZ, radius, height, getBlock)) {
    pz = nextZ;
  } else {
    const plane = voxelContactPlane(px, py, nextZ, radius, height, 2, vz, getBlock);
    if (vz > 0) {
      pz = (plane ?? Math.floor(nextZ + radius - EPS)) - radius;
    } else if (vz < 0) {
      pz = (plane ?? Math.floor(nextZ - radius + EPS) + 1) + radius;
    }
    if (aabbCollidesVoxel(px, py, pz, radius, height, getBlock)) {
      pz = prev.pos[2];
    }
    vz = 0;
  }

  return {
    pos: [px, py, pz],
    vel: [vx, vy, vz],
    grounded,
    inWater,
    coyoteTimer,
    jumpBufferTimer,
  };
}
