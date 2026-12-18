import type { Vec3, WorldInput } from '../light/types';
import { BLOCK_WATER, getVoxelBlockDef } from './chunks';

/*
 * Schnelle Voxel-AABB-Sweep-Physik + DDA-Voxel-Raycast (#1611, W8 #1620).
 * Ersetzt Rapier-TriMesh für veränderliche Blockwelten, deterministisch und frei von `three` (`./light`).
 */

export type VoxelBlockQuery = (wx: number, wy: number, wz: number) => number;

export interface VoxelRaycastHit {
  blockPos: readonly [number, number, number];
  normal: readonly [number, number, number];
  placePos: readonly [number, number, number];
  blockId: number;
  distance: number;
}

export interface VoxelCharacterState {
  pos: Vec3;
  vel: Vec3;
  grounded: boolean;
  inWater: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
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
    return {
      blockPos: [vx, vy, vz],
      normal: [0, 1, 0],
      placePos: [vx, vy + 1, vz],
      blockId: startId,
      distance: 0,
    };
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
      return {
        blockPos: [vx, vy, vz],
        normal: [nx, ny, nz],
        placePos: [vx + nx, vy + ny, vz + nz],
        blockId,
        distance: dist,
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
  const minX = Math.floor(x - radius + EPS);
  const maxX = Math.floor(x + radius - EPS);
  const minY = Math.floor(y + EPS);
  const maxY = Math.floor(y + height - EPS);
  const minZ = Math.floor(z - radius + EPS);
  const maxZ = Math.floor(z + radius - EPS);

  for (let bz = minZ; bz <= maxZ; bz += 1) {
    for (let by = minY; by <= maxY; by += 1) {
      for (let bx = minX; bx <= maxX; bx += 1) {
        if (getVoxelBlockDef(getBlock(bx, by, bz)).solid) {
          return true;
        }
      }
    }
  }
  return false;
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

function isBodyInWater(x: number, y: number, z: number, getBlock: VoxelBlockQuery): boolean {
  const bx = Math.floor(x);
  const bz = Math.floor(z);
  const feet = getBlock(bx, Math.floor(y + 0.15), bz);
  const waist = getBlock(bx, Math.floor(y + 0.9), bz);
  return feet === BLOCK_WATER || waist === BLOCK_WATER;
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

  const targetVx = dirX * speed;
  const targetVz = dirZ * speed;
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
      // Exakt auf Blockoberkante aufsetzen
      py = Math.floor(nextY + EPS) + 1;
      if (aabbCollidesVoxel(px, py, pz, radius, height, getBlock)) {
        py = prev.pos[1];
      }
    } else if (vy > 0) {
      const hitBy = Math.floor(nextY + height - EPS);
      py = hitBy - height;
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
    if (vx > 0) {
      px = Math.floor(nextX + radius - EPS) - radius;
    } else if (vx < 0) {
      px = Math.floor(nextX - radius + EPS) + 1 + radius;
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
    if (vz > 0) {
      pz = Math.floor(nextZ + radius - EPS) - radius;
    } else if (vz < 0) {
      pz = Math.floor(nextZ - radius + EPS) + 1 + radius;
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
