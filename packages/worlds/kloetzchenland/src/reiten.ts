import { WORLD_POSE_FLAG_RIDE, WORLD_POSE_FLAG_SIT } from '@brett-und-blatt/welt3d/light';
import { animalKindName, tamedName, type TameState, type TierPos } from './zaehmen';

/*
 * Reiten für Klötzchenland (Welten-Ausbau 3.G): reine Regeln ohne three, React und DOM. Reiten kann nur, wem ein zahmes
 * Tier gehört, und nur dieses Tier (Besitzer, kein Fremder, kein wildes Tier). Es gibt keine neuen Figuren und Clips: die
 * Reiterin sitzt (Clip und Flag `sitzen`) und das Tier läuft unter ihr her. Gewaltfrei: Tiere werden nie gezwungen,
 * verletzt oder eingesperrt; Absteigen geht jederzeit, auch wenn das Tier freigelassen wird.
 *
 * Reiten ist rein lokal: Der Stand `TameState` (und damit der Raumstand und der Server) ändert sich nicht. Die anderen sehen
 * den Ritt an der Pose: `WORLD_POSE_FLAG_RIDE` zusammen mit `WORLD_POSE_FLAG_SIT` (Reiter sitzt) im Posenpaket; das Tier
 * zeigt ihnen schon die Lage-Meldung `tierlage` des Besitzers, die jetzt unter dem Reiter liegt. Das Tempo bleibt unter
 * den Plausibilitätsgrenzen des Servers (`DEFAULT_WORLD_MOVEMENT_LIMITS` in `@brett-und-blatt/online`, PR 1928).
 */

/** Wie ein Reittier sich anfühlt. Die Werte ersetzen Gehen, Rennen und Springen der Figur (`VOXEL_MOTION_CONFIG`: 5,2 | 7,6 | 8,8). */
export interface ReitProfil {
  /** Gehtempo in Blöcken je Sekunde. */
  walkSpeed: number;
  /** Renntempo (Sprinttaste). */
  sprintSpeed: number;
  /** Absprunggeschwindigkeit (Schwerkraft 24: 8,8 ergeben 1,6 Blöcke Sprunghöhe, 9,8 gut 2). */
  jumpSpeed: number;
  /** Höhe der Sitzfläche über den Füßen des Tiers in Blöcken (Rücken). */
  seatHeight: number;
}

/** Nur die Tiere, die groß genug zum Reiten sind; Hase, Ente, Hahn, Taube und Eichhörnchen sind zu klein, der Fuchs zu scheu. */
export const REITPROFILE: Readonly<Record<string, ReitProfil>> = {
  kuh: { walkSpeed: 4.6, sprintSpeed: 7.4, jumpSpeed: 8.4, seatHeight: 0.75 },
  schaf: { walkSpeed: 5.0, sprintSpeed: 7.8, jumpSpeed: 8.8, seatHeight: 0.6 },
  schwein: { walkSpeed: 5.4, sprintSpeed: 8.4, jumpSpeed: 8.8, seatHeight: 0.55 },
  ziege: { walkSpeed: 5.8, sprintSpeed: 9.0, jumpSpeed: 9.8, seatHeight: 0.6 },
};

/** Auf so viele Blöcke Nähe (Mitte zu Mitte) steigt man auf. */
export const MOUNT_REACH = 2.6;
/** Beim Absteigen steht man so weit neben dem Tier (Blöcke). */
export const DISMOUNT_DISTANCE = 1.2;

export function canRideKind(kind: string): boolean {
  return Object.prototype.hasOwnProperty.call(REITPROFILE, kind);
}

export function reitProfil(kind: string): ReitProfil | null {
  return canRideKind(kind) ? REITPROFILE[kind]! : null;
}

/** Wer wo reitet: höchstens ein Tier je Person; `null` = zu Fuß. Nur lokal, nie im Raumstand. */
export type Riding = { animal: string; kind: string } | null;

export type MountResult = { ok: true; riding: { animal: string; kind: string } } | { ok: false; reason: string };

const dist = (a: TierPos, b: TierPos): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export const RIDE_NOT_YOURS = 'Reiten darfst du nur auf deinem eigenen Tierfreund.';
export const RIDE_NOT_TAME = 'Dieses Tier ist noch nicht zahm. Füttere es erst.';
export const RIDE_TOO_SMALL = 'Dieses Tier ist zu klein zum Reiten.';
export const RIDE_TOO_FAR = 'Geh näher an dein Tier heran.';
export const RIDE_ALREADY = 'Du sitzt schon auf einem Tier.';

/** Darf `player` jetzt auf dem Tier `animalId` aufsteigen? `animalAt` ist die Lage des Tiers, `riderAt` die der Figur. */
export function tryMount(state: TameState | undefined, riding: Riding, animalId: string, player: string, riderAt: TierPos, animalAt: TierPos): MountResult {
  if (riding) return { ok: false, reason: RIDE_ALREADY };
  const t = state?.tamed[animalId];
  if (!t) return { ok: false, reason: RIDE_NOT_TAME };
  if (t.owner !== player) return { ok: false, reason: RIDE_NOT_YOURS };
  if (!canRideKind(t.kind)) return { ok: false, reason: RIDE_TOO_SMALL };
  if (dist(riderAt, animalAt) > MOUNT_REACH) return { ok: false, reason: RIDE_TOO_FAR };
  return { ok: true, riding: { animal: animalId, kind: t.kind } };
}

/**
 * Sitzt `player` noch zu Recht? Nein, wenn das Tier freigelassen wurde oder nicht mehr ihm gehört (Raumstand geändert):
 * dann steigt die Figur still ab. Gilt auch für Nachzügler mit altem Stand.
 */
export function stillRiding(state: TameState | undefined, riding: Riding, player: string): boolean {
  if (!riding) return false;
  const t = state?.tamed[riding.animal];
  return !!t && t.owner === player && canRideKind(t.kind);
}

/** Lage der Figur auf dem Rücken des Tiers (Füße der Figur). */
export function riderPosition(kind: string, animalAt: TierPos): TierPos {
  const p = reitProfil(kind);
  return [animalAt[0], animalAt[1] + (p ? p.seatHeight : 0), animalAt[2]];
}

/** Lage des Tiers unter der Figur, die sich bewegt hat (Umkehrung von `riderPosition`; das Tier folgt dem Reiter). */
export function animalUnderRider(kind: string, riderAt: TierPos): TierPos {
  const p = reitProfil(kind);
  return [riderAt[0], Math.max(0, riderAt[1] - (p ? p.seatHeight : 0)), riderAt[2]];
}

/** Absteigen: Platz der Figur neben dem Tier (seitlich zur Blickrichtung `yaw`, wie `DISMOUNT_DISTANCE`) auf gleicher Höhe wie das Tier. */
export function dismountPosition(animalAt: TierPos, yaw: number): TierPos {
  return [animalAt[0] + Math.cos(yaw) * DISMOUNT_DISTANCE, animalAt[1], animalAt[2] - Math.sin(yaw) * DISMOUNT_DISTANCE];
}

/** Bewegungswerte für `stepVoxelMotion` (`VoxelMotionOptions.config`) auf dem Tier; zu Fuß (`null`) bleibt alles wie sonst. */
export function rideMotionConfig(riding: Riding): { walkSpeed: number; sprintSpeed: number; jumpSpeed: number } | null {
  const p = riding ? reitProfil(riding.kind) : null;
  return p ? { walkSpeed: p.walkSpeed, sprintSpeed: p.sprintSpeed, jumpSpeed: p.jumpSpeed } : null;
}

/** Größtes Tempo, das ein Ritt braucht, für die Plausibilitätsgrenzen (waagerecht, aufwärts); immer unter `DEFAULT_WORLD_MOVEMENT_LIMITS`. */
export function rideSpeedLimits(kind: string): { horizontal: number; up: number } | null {
  const p = reitProfil(kind);
  return p ? { horizontal: p.sprintSpeed, up: p.jumpSpeed } : null;
}

/** Pose-Bits des Reiters: sitzt und reitet. Ohne Ritt 0. */
export function ridePoseFlags(riding: Riding): number {
  return riding ? WORLD_POSE_FLAG_SIT | WORLD_POSE_FLAG_RIDE : 0;
}

/** Sitzt eine Fernfigur auf einem Tier? (Pose-Bit) */
export function isRidingFlags(flags: number): boolean {
  return (flags & WORLD_POSE_FLAG_RIDE) !== 0;
}

/** Freundlicher Text zum Auf- und Absteigen (nie Drucksprache). */
export function rideText(kind: 'auf' | 'ab', animal: { kind: string; name?: number }): string {
  const name = animal.name !== undefined ? tamedName({ name: animal.name }) : animalKindName(animal.kind);
  return kind === 'auf' ? `Du sitzt auf ${name}. Los geht der Ausflug!` : `Du bist von ${name} abgestiegen.`;
}
