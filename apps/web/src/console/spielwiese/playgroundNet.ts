/*
 * Reines Netzwerk-Zustandsmodell für die Multiplayer-Spielwiese `#/spielwiese/<code>` (#1611, W4 #1616).
 * Frei von three.js, React und DOM, damit Validierung, Snapshot-Abgleich und Code-Erkennung
 * direkt in Vitest geprüft werden können.
 */
import { parseRoomCode } from '@brett-und-blatt/online';
import type { Vec3, WorldBounds, WorldNetChannelMode } from '@brett-und-blatt/welt3d/light';
import { PLAYGROUND_STARS } from './playgroundCourse';

export type PlaygroundWorldEvent =
  | { type: 'star'; starId: string; by: string }
  | { type: 'goal'; by: string }
  | { type: 'reset'; by: string };

export interface PlaygroundWorldSnapshot {
  collected: string[];
  goalBy: string | null;
  rev: number;
}

export interface PlaygroundRemoteDiagnostics {
  pos: Vec3;
  clip: string;
  action: string | null;
  grounded: boolean;
  hasPet: boolean;
  mode: WorldNetChannelMode;
}

export interface PlaygroundNetDiagnostics {
  localMemberId: string;
  hostMemberId: string | null;
  isHost: boolean;
  peers: readonly string[];
  mode: WorldNetChannelMode;
  fallbackForced: boolean;
  relayOnly: boolean;
  collectedStars: readonly string[];
  goalReached: boolean;
  remotePlayers: Readonly<Record<string, PlaygroundRemoteDiagnostics>>;
}

export const PLAYGROUND_WORLD_BOUNDS: WorldBounds = {
  minX: -48,
  maxX: 48,
  minY: -12,
  maxY: 36,
  minZ: -48,
  maxZ: 48,
};

const KNOWN_STAR_IDS = new Set(PLAYGROUND_STARS.map((s) => s.id));
const isValidActorId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 40;

export function isValidPlaygroundEvent(event: unknown): event is PlaygroundWorldEvent {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return false;
  const ev = event as Record<string, unknown>;
  if (!isValidActorId(ev.by)) return false;
  if (ev.type === 'star') return typeof ev.starId === 'string' && KNOWN_STAR_IDS.has(ev.starId);
  return ev.type === 'goal' || ev.type === 'reset';
}

export function isValidPlaygroundSnapshot(snapshot: unknown): snapshot is PlaygroundWorldSnapshot {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return false;
  const snap = snapshot as Record<string, unknown>;
  if (!Array.isArray(snap.collected) || snap.collected.length > KNOWN_STAR_IDS.size) return false;
  for (const id of snap.collected) {
    if (typeof id !== 'string' || !KNOWN_STAR_IDS.has(id)) return false;
  }
  if (snap.goalBy !== null && !isValidActorId(snap.goalBy)) return false;
  return typeof snap.rev === 'number' && Number.isInteger(snap.rev) && snap.rev >= 0;
}

export interface PlaygroundSharedProgress {
  collected: Set<string>;
  goalBy: string | null;
}

/** Wendet ein gültiges Welt-Ereignis idempotent auf den gemeinsamen Fortschritt an; meldet ob sich etwas änderte. */
export function applyPlaygroundEvent(progress: PlaygroundSharedProgress, event: PlaygroundWorldEvent): boolean {
  if (event.type === 'star') {
    if (progress.collected.has(event.starId)) return false;
    progress.collected.add(event.starId);
    return true;
  }
  if (event.type === 'goal') {
    if (progress.goalBy === event.by) return false;
    if (progress.goalBy !== null) return false;
    progress.goalBy = event.by;
    return true;
  }
  const changed = progress.collected.size > 0 || progress.goalBy !== null;
  progress.collected.clear();
  progress.goalBy = null;
  return changed;
}

/** Übernimmt den Host-Snapshot bei Beitritt oder Host-Wechsel. */
export function mergePlaygroundSnapshot(
  progress: PlaygroundSharedProgress,
  snapshot: PlaygroundWorldSnapshot,
): boolean {
  const nextCollected = new Set(snapshot.collected.filter((id) => KNOWN_STAR_IDS.has(id)));
  const sameSize = nextCollected.size === progress.collected.size;
  const sameStars = sameSize && [...nextCollected].every((id) => progress.collected.has(id));
  const sameGoal = progress.goalBy === snapshot.goalBy;
  progress.collected.clear();
  for (const id of nextCollected) progress.collected.add(id);
  progress.goalBy = snapshot.goalBy;
  return !(sameStars && sameGoal);
}

/** Extrahiert einen Raumcode aus direkter Emoji-Eingabe oder einem `#/spielwiese/<code>`-Link. */
export function parsePlaygroundRoomInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const direct = parseRoomCode(trimmed);
  if (direct) return direct;
  try {
    const hash = trimmed.includes('#') ? trimmed.slice(trimmed.indexOf('#') + 1) : trimmed;
    const cleanPath = hash.split('?')[0] ?? '';
    const segments = cleanPath.split('/').filter(Boolean);
    const tail = segments[segments.length - 1];
    if (!tail) return null;
    return parseRoomCode(decodeURIComponent(tail));
  } catch {
    return null;
  }
}
