/*
 * Die Pferde der anderen. Ob jemand reitet, steht in der Pose (`PFERD_FLAGS`); Fell und Sattel kommen als kleines
 * Ereignis mit zwei Nummern aus den festen Listen. Reine Rechnung ohne three, React und DOM.
 */
import { WORLD_POSE_FLAG_CHEER, WORLD_POSE_FLAG_RIDE, WORLD_POSE_FLAG_SIT } from '@brett-und-blatt/welt3d/light';
import { FELLE, SAETTEL } from './akte';
import { gangBei, neuesPferd, TAKT, type Pferd } from './reiten';

/**
 * „Sitzt auf dem Pferd“: Sitzen und Jubeln zugleich (das Flag-Feld ist voll, und zu Pferd jubelt niemand). Absichtlich
 * ohne das Reit-Bit, das in der Stadt Greif heißt: Ältere Fassungen zeigen so nur eine sitzende Figur.
 */
export const PFERD_FLAGS = WORLD_POSE_FLAG_SIT | WORLD_POSE_FLAG_CHEER;

export const istPferdPose = (flags: number): boolean => (flags & (PFERD_FLAGS | WORLD_POSE_FLAG_RIDE)) === PFERD_FLAGS;

export type PferdEreignisAussehen = { type: 'pferd'; by: string; f: number; s: number };

const nummer = (n: unknown, anzahl: number): boolean => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < anzahl;

export function istPferdAussehen(ev: unknown): ev is PferdEreignisAussehen {
  const e = ev as Partial<PferdEreignisAussehen> | null;
  return !!e && e.type === 'pferd' && typeof e.by === 'string' && nummer(e.f, FELLE.length) && nummer(e.s, SAETTEL.length);
}

/** So weit vor und hinter der Mitte wird die Neigung am Hang gemessen (m). */
const HANG = 0.8;

/** Führt das Pferd einer fremden Figur nach: Lage aus der Pose, Schritt und Neigung werden hier gerechnet. */
export function fremdesPferd(
  vorher: Pferd | undefined,
  pose: { pos: readonly [number, number, number]; vel: readonly [number, number, number]; yaw: number; grounded: boolean },
  boden: (x: number, z: number) => number,
  dt: number,
): Pferd {
  const [x, y, z] = pose.pos;
  const p = vorher ?? neuesPferd(x, y, z, pose.yaw);
  const schritt = Math.min(Math.max(dt, 0), 0.1);
  Object.assign(p, { x, y, z, yaw: pose.yaw, v: Math.hypot(pose.vel[0], pose.vel[2]), vy: pose.vel[1], luft: !pose.grounded });
  if (!p.luft) p.takt = (p.takt + schritt * TAKT[gangBei(p.v)]) % 1;
  const [vx, vz] = [Math.sin(p.yaw) * HANG, Math.cos(p.yaw) * HANG];
  const hang = p.luft ? Math.atan2(p.vy, p.v || 1) : Math.atan2(boden(x + vx, z + vz) - boden(x - vx, z - vz), 2 * HANG);
  p.neigung += (Math.max(-0.6, Math.min(0.6, hang)) - p.neigung) * (1 - Math.exp(-schritt * 8));
  return p;
}
