import { raycastVoxel, type Vec3, type VoxelBlockQuery } from '@brett-und-blatt/welt3d/light';

/*
 * Zielen in VR: Die Welt zielt am Bildschirm mit Blickwinkeln (Gieren, Nicken) von den Augen der Figur aus. In der Brille
 * zeigt man mit der rechten Hand; hier wird aus dem Handstrahl (in Gitterkoordinaten) das Winkelpaar, mit dem der Strahl
 * aus den Augen denselben Block trifft. So bleiben Reichweite, Abbauen, Setzen und Benutzen dieselben Regeln wie sonst.
 */

/** Augenhöhe über den Füßen, wie beim Zielen am Bildschirm (`computeTargetBlockForPlayer`). */
export const EYE_HEIGHT = 1.5;
/** So weit (Blöcke) sucht der Handstrahl; im Tischmodell ist die Hand weit von der Figur entfernt. */
export const HAND_RAY_REACH = 96;

export interface AimAngles {
  yaw: number;
  pitch: number;
}

/** Winkelpaar zu einer Richtung (Umkehrung von `lookDirectionFromYawPitch`). */
export function anglesOfDirection(dir: readonly [number, number, number]): AimAngles | null {
  const len = Math.hypot(dir[0], dir[1], dir[2]);
  if (!(len > 1e-6)) return null;
  return { yaw: Math.atan2(-dir[0], -dir[2]), pitch: Math.asin(Math.max(-1, Math.min(1, dir[1] / len))) };
}

/** Winkel aus den Augen auf den Punkt, den die Hand trifft; ohne getroffenen Block gilt die Richtung der Hand. */
export function aimFromHand(origin: Vec3, dir: Vec3, feet: Vec3, query: VoxelBlockQuery): AimAngles | null {
  const len = Math.hypot(dir[0], dir[1], dir[2]);
  if (!(len > 1e-6)) return null;
  const hit = raycastVoxel(origin, dir, HAND_RAY_REACH, query, false);
  if (!hit) return anglesOfDirection(dir);
  // Ein Stück in den Block hinein, damit der Strahl aus den Augen ihn sicher erreicht.
  const t = (hit.distance + 0.02) / len;
  return anglesOfDirection([origin[0] + dir[0] * t - feet[0], origin[1] + dir[1] * t - (feet[1] + EYE_HEIGHT), origin[2] + dir[2] * t - feet[2]]);
}
