import type { Vec3, WorldBounds, WorldNetChannelMode } from '@brett-und-blatt/welt3d/light';
import { ISLAND_GRID_SIZE, isBuildingTypeId, normalizeRot, type VillageRot } from './catalog';
import {
  cloneVillage,
  createStarterVillage,
  hasBuildPermission,
  moveBuilding,
  placeBuilding,
  removeBuilding,
  rotateBuilding,
  type BuildMode,
  type PlacedBuilding,
  type VillageDocument,
} from './village';

/*
 * Reines Multiplayer-, Plausibilitäts- und Snapshot-Modell für „Brezelbach 3D“ (#1619).
 * Frei von `three`, React, Rapier und DOM.
 */

export const BREZEL3D_WORLD_BOUNDS: WorldBounds = {
  minX: -24,
  maxX: 24,
  minY: -10,
  maxY: 32,
  minZ: -24,
  // Der Erlebnisstreifen südlich der Insel reicht bis z = 35 (`ERLEBNIS_ZONE`).
  maxZ: 40,
};

export type Brezel3dNetEvent =
  | { type: 'place'; item: PlacedBuilding; by: string; requiresBuildRight?: true }
  | { type: 'move'; id: string; gx: number; gz: number; rot: VillageRot; by: string; requiresBuildRight?: true }
  | { type: 'rotate'; id: string; rot: VillageRot; by: string; requiresBuildRight?: true }
  | { type: 'remove'; id: string; by: string; requiresBuildRight?: true }
  | { type: 'setRights'; allowGuestsBuild: boolean; by: string }
  | { type: 'reset'; mode?: BuildMode; by: string }
  /** Dorfgäste (#2110): Posen aus der Raumleitung, `[id, x, z, yaw, moving]` in Inselkoordinaten. */
  | { type: 'guests'; by: string; poses: GuestPoseTuple[] };

export type GuestPoseTuple = [id: string, x: number, z: number, yaw: number, moving: 0 | 1];

const isGuestPose = (v: unknown): v is GuestPoseTuple =>
  Array.isArray(v) &&
  v.length === 5 &&
  typeof v[0] === 'string' &&
  v[0].length > 0 &&
  v[0].length <= 16 &&
  [v[1], v[2], v[3]].every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 100) &&
  (v[4] === 0 || v[4] === 1);

export interface Brezel3dNetSnapshot {
  rev: number;
  mode: BuildMode;
  stars: number;
  allowGuestsBuild: boolean;
  items: PlacedBuilding[];
}

export interface Brezel3dRemoteDiagnostics {
  pos: Vec3;
  clip: string;
  action: string | null;
  grounded: boolean;
  hasPet: boolean;
  mode: WorldNetChannelMode;
}

export interface Brezel3dNetDiagnostics {
  localMemberId: string;
  hostMemberId: string | null;
  isHost: boolean;
  peers: readonly string[];
  mode: WorldNetChannelMode;
  fallbackForced: boolean;
  relayOnly: boolean;
  allowGuestsBuild: boolean;
  itemCount: number;
  rev: number;
  remotePlayers: Readonly<Record<string, Brezel3dRemoteDiagnostics>>;
}

const isActorId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 48;
const isGridCoord = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < ISLAND_GRID_SIZE;
const isValidRot = (v: unknown): v is VillageRot =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 3;

export function snapshotFromVillage(doc: VillageDocument): Brezel3dNetSnapshot {
  return {
    rev: Math.max(1, Math.trunc(doc.rev)),
    mode: doc.mode,
    stars: Math.max(0, Math.trunc(doc.stars)),
    allowGuestsBuild: doc.allowGuestsBuild,
    items: doc.items.map((i) => ({ ...i })),
  };
}

export function isValidBrezel3dEvent(
  event: unknown,
  senderId: string,
  hostMemberId: string | null,
  allowGuestsBuild: boolean,
): event is Brezel3dNetEvent {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return false;
  const ev = event as Record<string, unknown>;
  if (!isActorId(ev.by) || ev.by !== senderId) return false;

  if (ev.type === 'setRights') {
    if (hostMemberId !== null && senderId !== hostMemberId) return false;
    return typeof ev.allowGuestsBuild === 'boolean';
  }
  if (ev.type === 'guests') {
    // Nur die Raumleitung bestimmt, wo die Gäste stehen.
    if (hostMemberId === null || senderId !== hostMemberId) return false;
    return Array.isArray(ev.poses) && ev.poses.length <= 6 && ev.poses.every(isGuestPose);
  }
  if (ev.type === 'reset') {
    if (hostMemberId !== null && senderId !== hostMemberId) return false;
    return ev.mode === undefined || ev.mode === 'kreativ' || ev.mode === 'baukasse';
  }

  // Alle Bau-Aktionen unterliegen dem Host-/Gäste-Baurecht.
  if (!hasBuildPermission({ allowGuestsBuild }, senderId, hostMemberId)) {
    return false;
  }

  if (ev.type === 'place') {
    if (!ev.item || typeof ev.item !== 'object' || Array.isArray(ev.item)) return false;
    const item = ev.item as Record<string, unknown>;
    return (
      typeof item.id === 'string' &&
      item.id.length > 0 &&
      item.id.length <= 36 &&
      typeof item.typeId === 'string' &&
      isBuildingTypeId(item.typeId) &&
      isGridCoord(item.gx) &&
      isGridCoord(item.gz) &&
      isValidRot(item.rot)
    );
  }
  if (ev.type === 'move') {
    return (
      typeof ev.id === 'string' &&
      ev.id.length > 0 &&
      ev.id.length <= 36 &&
      isGridCoord(ev.gx) &&
      isGridCoord(ev.gz) &&
      isValidRot(ev.rot)
    );
  }
  if (ev.type === 'rotate') {
    return typeof ev.id === 'string' && ev.id.length > 0 && ev.id.length <= 36 && isValidRot(ev.rot);
  }
  if (ev.type === 'remove') {
    return typeof ev.id === 'string' && ev.id.length > 0 && ev.id.length <= 36;
  }
  return false;
}

export function isValidBrezel3dSnapshot(snapshot: unknown): snapshot is Brezel3dNetSnapshot {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return false;
  const s = snapshot as Record<string, unknown>;
  if (typeof s.rev !== 'number' || !Number.isInteger(s.rev) || s.rev < 1) return false;
  if (s.mode !== 'kreativ' && s.mode !== 'baukasse') return false;
  if (typeof s.stars !== 'number' || !Number.isInteger(s.stars) || s.stars < 0) return false;
  if (typeof s.allowGuestsBuild !== 'boolean') return false;
  if (!Array.isArray(s.items) || s.items.length > 120) return false;
  for (const raw of s.items) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
    const it = raw as Record<string, unknown>;
    if (
      typeof it.id !== 'string' ||
      !it.id ||
      typeof it.typeId !== 'string' ||
      !isBuildingTypeId(it.typeId) ||
      !isGridCoord(it.gx) ||
      !isGridCoord(it.gz) ||
      !isValidRot(it.rot)
    ) {
      return false;
    }
  }
  return true;
}

/** Wendet ein bestätigtes Bau- oder Rechte-Event idempotent auf `doc` an. */
export function applyBrezel3dEvent(
  doc: VillageDocument,
  event: Brezel3dNetEvent,
  senderId: string,
  hostMemberId: string | null,
): VillageDocument | null {
  if (!isValidBrezel3dEvent(event, senderId, hostMemberId, doc.allowGuestsBuild)) {
    return null;
  }

  if (event.type === 'guests') return null;

  if (event.type === 'setRights') {
    if (doc.allowGuestsBuild === event.allowGuestsBuild) return null;
    return { ...doc, allowGuestsBuild: event.allowGuestsBuild, rev: doc.rev + 1 };
  }

  if (event.type === 'reset') {
    const fresh = createStarterVillage(event.mode ?? doc.mode);
    fresh.allowGuestsBuild = doc.allowGuestsBuild;
    fresh.rev = doc.rev + 1;
    return fresh;
  }

  if (event.type === 'place') {
    if (doc.items.some((i) => i.id === event.item.id)) return null;
    const res = placeBuilding(doc, {
      id: event.item.id,
      typeId: event.item.typeId,
      gx: event.item.gx,
      gz: event.item.gz,
      rot: normalizeRot(event.item.rot),
      actorId: senderId,
      hostId: hostMemberId,
      bypassCost: true,
    });
    return res.ok ? res.doc : null;
  }

  if (event.type === 'move') {
    const res = moveBuilding(doc, event.id, event.gx, event.gz, event.rot, senderId, hostMemberId);
    return res.ok ? res.doc : null;
  }

  if (event.type === 'rotate') {
    const res = rotateBuilding(doc, event.id, event.rot, senderId, hostMemberId);
    return res.ok ? res.doc : null;
  }

  if (event.type === 'remove') {
    const res = removeBuilding(doc, event.id, senderId, hostMemberId, undefined, true);
    return res.ok ? res.doc : null;
  }

  return null;
}

/** Übernimmt einen Host-Snapshot beim Beitritt oder bei Revisionserhöhung. */
export function mergeBrezel3dSnapshot(
  current: VillageDocument,
  snapshot: Brezel3dNetSnapshot,
): VillageDocument | null {
  if (snapshot.rev <= current.rev && JSON.stringify(current.items) === JSON.stringify(snapshot.items)) {
    return null;
  }
  const next = cloneVillage(current);
  next.rev = Math.max(current.rev, snapshot.rev);
  next.mode = snapshot.mode;
  next.stars = snapshot.stars;
  next.allowGuestsBuild = snapshot.allowGuestsBuild;
  next.items = snapshot.items.map((i) => ({ ...i }));
  return next;
}
