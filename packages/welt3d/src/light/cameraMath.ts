/*
 * Reine Kamera-Mathematik für die fünf Welt-Ansichten (#1611, W1 #1613):
 * `third`, `first`, `side25d`, `topdown`, `vrDiorama`. Frei von three.js, React und DOM.
 */
import type { Vec3, WorldCameraMode } from './types';

export interface WorldCameraTarget {
  pos: Vec3;
  vel?: Vec3;
  yaw: number;
  pitch: number;
}

export interface WorldCameraConfig {
  reducedMotion?: boolean;
  damping?: number;
  thirdDistance?: number;
  thirdHeight?: number;
  thirdMinDistance?: number;
  thirdCollisionMargin?: number;
  thirdFov?: number;
  firstEyeHeight?: number;
  firstFov?: number;
  sideDistance?: number;
  sideHeightOffset?: number;
  sideElevation?: number;
  sideLookAhead?: number;
  sideVerticalDeadzone?: number;
  sideFov?: number;
  topdownDistance?: number;
  topdownPitch?: number;
  topdownYaw?: number;
  topdownZoom?: number;
  topdownFov?: number;
  dioramaCenter?: Vec3;
  dioramaDistance?: number;
  dioramaFov?: number;
}

export interface WorldCameraRigState {
  position: Vec3;
  lookAt: Vec3;
  fov: number;
  currentDistance: number;
  initialized: boolean;
}

export interface DioramaTransform {
  position: Vec3;
  scale: number;
}

const DEFAULT_DAMPING = 10;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));
const finite = (n: number | undefined, fallback = 0): number => (typeof n === 'number' && Number.isFinite(n) ? n : fallback);

function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function createCameraRigState(): WorldCameraRigState {
  return {
    position: [0, 3, 6],
    lookAt: [0, 1, 0],
    fov: 55,
    currentDistance: 4.8,
    initialized: false,
  };
}

/** Berechnet einen geglätteten Schritt für einen der fünf Kameramodi. */
export function stepCameraRig(
  prev: WorldCameraRigState,
  mode: WorldCameraMode,
  target: WorldCameraTarget,
  dt: number,
  config: WorldCameraConfig = {},
  obstacleDistance?: number | null,
): WorldCameraRigState {
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
  const damping = Math.max(1, finite(config.damping, DEFAULT_DAMPING));
  const smooth = prev.initialized ? 1 - Math.exp(-damping * safeDt) : 1;
  const reduced = Boolean(config.reducedMotion);

  const px = finite(target.pos[0]);
  const py = finite(target.pos[1]);
  const pz = finite(target.pos[2]);
  const yaw = finite(target.yaw);
  const pitch = finite(target.pitch);

  switch (mode) {
    case 'first': {
      const eyeY = py + finite(config.firstEyeHeight, 1.55);
      const lookPitch = clamp(pitch, -1.35, 1.35);
      const cosP = Math.cos(lookPitch);
      const fx = -Math.sin(yaw) * cosP;
      const fy = Math.sin(lookPitch);
      const fz = -Math.cos(yaw) * cosP;
      return {
        position: [px, eyeY, pz],
        lookAt: [px + fx * 10, eyeY + fy * 10, pz + fz * 10],
        fov: clamp(finite(config.firstFov, 70), 40, 100),
        currentDistance: 0,
        initialized: true,
      };
    }

    case 'third': {
      const minDist = Math.max(0.5, finite(config.thirdMinDistance, 1.1));
      const desired = clamp(finite(config.thirdDistance, 4.8), minDist, 24);
      const margin = Math.max(0.05, finite(config.thirdCollisionMargin, 0.35));
      const hasHit = typeof obstacleDistance === 'number' && Number.isFinite(obstacleDistance) && obstacleDistance >= 0;
      const targetDist = hasHit ? Math.min(desired, Math.max(minDist, obstacleDistance - margin)) : desired;
      // Bei Hindernis sofort heranziehen, damit die Kamera kein Bild durch Wände schneidet; danach weich herausgleiten.
      const distAlpha = !prev.initialized || targetDist < prev.currentDistance ? 1 : smooth;
      const currentDistance = lerp(prev.currentDistance, targetDist, distAlpha);

      const focusDesired: Vec3 = [px, py + finite(config.thirdHeight, 1.45), pz];
      const lookAt = prev.initialized ? lerpVec3(prev.lookAt, focusDesired, reduced ? 1 : Math.min(1, smooth * 1.4)) : focusDesired;

      const camPitch = clamp(pitch - 0.18, -1.15, 0.45);
      const cosP = Math.cos(camPitch);
      const fx = -Math.sin(yaw) * cosP;
      const fy = Math.sin(camPitch);
      const fz = -Math.cos(yaw) * cosP;
      const desiredPos: Vec3 = [
        lookAt[0] - fx * currentDistance,
        Math.max(py + 0.25, lookAt[1] - fy * currentDistance),
        lookAt[2] - fz * currentDistance,
      ];
      return {
        position: prev.initialized ? lerpVec3(prev.position, desiredPos, reduced ? 1 : smooth) : desiredPos,
        lookAt,
        fov: clamp(finite(config.thirdFov, 55), 35, 90),
        currentDistance,
        initialized: true,
      };
    }

    case 'side25d': {
      const deadY = Math.max(0, finite(config.sideVerticalDeadzone, 0.6));
      const heightOff = finite(config.sideHeightOffset, 1.0);
      const targetFocusY = py + heightOff;
      let focusY = targetFocusY;
      if (prev.initialized) {
        const diffY = targetFocusY - prev.lookAt[1];
        if (Math.abs(diffY) <= deadY) focusY = prev.lookAt[1];
        else focusY = targetFocusY - Math.sign(diffY) * deadY;
      }
      const vx = finite(target.vel?.[0]);
      const lookAhead = reduced ? 0 : clamp(vx * finite(config.sideLookAhead, 0.45), -2.5, 2.5);
      const focusDesired: Vec3 = [px + lookAhead, focusY, pz];
      const lookAt = prev.initialized ? lerpVec3(prev.lookAt, focusDesired, reduced ? Math.min(1, smooth * 1.5) : smooth) : focusDesired;
      const dist = Math.max(4, finite(config.sideDistance, 11));
      const elev = finite(config.sideElevation, 1.2);
      const desiredPos: Vec3 = [lookAt[0], lookAt[1] + elev, pz + dist];
      return {
        position: prev.initialized ? lerpVec3(prev.position, desiredPos, reduced ? Math.min(1, smooth * 1.5) : smooth) : desiredPos,
        lookAt,
        fov: clamp(finite(config.sideFov, 42), 25, 75),
        currentDistance: dist,
        initialized: true,
      };
    }

    case 'topdown': {
      const zoom = clamp(finite(config.topdownZoom, 1), 0.5, 2.2);
      const dist = Math.max(3, finite(config.topdownDistance, 14) / zoom);
      const topPitch = clamp(finite(config.topdownPitch, -0.92), -1.45, -0.35);
      const topYaw = finite(config.topdownYaw, 0);
      const focusDesired: Vec3 = [px, py + 0.3, pz];
      const lookAt = prev.initialized ? lerpVec3(prev.lookAt, focusDesired, reduced ? 1 : smooth) : focusDesired;
      const cosP = Math.cos(topPitch);
      const fx = -Math.sin(topYaw) * cosP;
      const fy = Math.sin(topPitch);
      const fz = -Math.cos(topYaw) * cosP;
      const desiredPos: Vec3 = [lookAt[0] - fx * dist, lookAt[1] - fy * dist, lookAt[2] - fz * dist];
      return {
        position: prev.initialized ? lerpVec3(prev.position, desiredPos, reduced ? 1 : smooth) : desiredPos,
        lookAt,
        fov: clamp(finite(config.topdownFov, 45), 25, 75),
        currentDistance: dist,
        initialized: true,
      };
    }

    case 'vrDiorama': {
      // Ruhige Tisch-Übersichtskamera: folgt keinen Spieler-Sprüngen (Motion-Sickness-Schutz).
      const center = config.dioramaCenter ?? [0, 0.5, 0];
      const cx = finite(center[0]);
      const cy = finite(center[1]);
      const cz = finite(center[2]);
      const dist = Math.max(2, finite(config.dioramaDistance, 12));
      const pitchD = -0.68;
      const cosP = Math.cos(pitchD);
      const desiredPos: Vec3 = [cx, cy - Math.sin(pitchD) * dist, cz + cosP * dist];
      const desiredLook: Vec3 = [cx, cy, cz];
      return {
        position: prev.initialized ? lerpVec3(prev.position, desiredPos, smooth * 0.5) : desiredPos,
        lookAt: prev.initialized ? lerpVec3(prev.lookAt, desiredLook, smooth * 0.5) : desiredLook,
        fov: clamp(finite(config.dioramaFov, 45), 25, 75),
        currentDistance: dist,
        initialized: true,
      };
    }
  }
}

/** Skaliert und zentriert eine Welt so auf Tischhöhe, dass sie in VR wie ein Spieltisch-Diorama wirkt. */
export function computeDioramaTransform(
  worldCenter: Vec3,
  worldSpan: number,
  tableCenter: Vec3 = [0, 0.85, -0.75],
  tableWidth = 1.2,
): DioramaTransform {
  const safeSpan = Number.isFinite(worldSpan) && worldSpan > 0.5 ? worldSpan : 0.5;
  const safeWidth = Number.isFinite(tableWidth) && tableWidth > 0.1 ? tableWidth : 1.2;
  const scale = safeWidth / safeSpan;
  const wx = finite(worldCenter[0]);
  const wy = finite(worldCenter[1]);
  const wz = finite(worldCenter[2]);
  const tx = finite(tableCenter[0]);
  const ty = finite(tableCenter[1], 0.85);
  const tz = finite(tableCenter[2], -0.75);
  return {
    scale,
    position: [tx - wx * scale, ty - wy * scale, tz - wz * scale],
  };
}
