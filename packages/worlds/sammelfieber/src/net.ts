import { parseRoomCode } from '@brett-und-blatt/online';
import type { WorldBounds } from '@brett-und-blatt/welt3d/light';
import { ARENA_HALF, ITEM_COUNT, ROUND_DURATION_MS } from './field';
import { starsFor, type SammelEvent, type SammelState } from './world';

/*
 * Reines Netzwerkmodell für den Online-Modus von „Sammelfieber“ (#1690): Plausibilitätsgrenzen,
 * Prüfung von Ereignissen und Host-Snapshot. Frei von `three`, React und DOM.
 */

export const SAMMEL_WORLD_BOUNDS: WorldBounds = {
  minX: -ARENA_HALF - 3,
  maxX: ARENA_HALF + 3,
  minY: -4,
  maxY: 12,
  minZ: -ARENA_HALF - 3,
  maxZ: ARENA_HALF + 3,
};

export interface SammelNetSnapshot {
  rev: number;
  elapsedMs: number;
  teamScore: number;
  /** `[Kennung, lebt (0/1), Wartezeit bis zum Nachwachsen in ms]` je Sammelstück. */
  items: [string, number, number][];
}

const isActorId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 48;

export function isValidSammelEvent(event: unknown): event is SammelEvent {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return false;
  const ev = event as Record<string, unknown>;
  if (!isActorId(ev.by)) return false;
  switch (ev.type) {
    case 'pickup':
      return typeof ev.itemId === 'string' && /^i\d{1,3}$/.test(ev.itemId) && Number(ev.itemId.slice(1)) < ITEM_COUNT;
    case 'deliver':
      return (
        typeof ev.count === 'number' &&
        Number.isInteger(ev.count) &&
        ev.count >= 1 &&
        ev.count <= 4 &&
        typeof ev.value === 'number' &&
        Number.isInteger(ev.value) &&
        ev.value >= ev.count &&
        ev.value <= ev.count * 3
      );
    case 'finish':
      return typeof ev.teamScore === 'number' && Number.isFinite(ev.teamScore) && ev.teamScore >= 0 && ev.teamScore <= 1000 && typeof ev.stars === 'number';
    case 'reset':
      return true;
    default:
      return false;
  }
}

export function snapshotFromState(state: SammelState, rev: number): SammelNetSnapshot {
  return {
    rev: Math.max(0, Math.trunc(rev)),
    elapsedMs: Math.round(state.elapsedMs),
    teamScore: state.teamScore,
    items: state.items.map((i) => [i.id, i.alive ? 1 : 0, i.alive ? 0 : Math.max(0, Math.round(i.respawnAtMs - state.elapsedMs))]),
  };
}

export function isValidSammelSnapshot(snapshot: unknown): snapshot is SammelNetSnapshot {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return false;
  const s = snapshot as Record<string, unknown>;
  if (typeof s.rev !== 'number' || !Number.isInteger(s.rev) || s.rev < 0) return false;
  if (typeof s.elapsedMs !== 'number' || !Number.isFinite(s.elapsedMs) || s.elapsedMs < 0 || s.elapsedMs > ROUND_DURATION_MS) return false;
  if (typeof s.teamScore !== 'number' || !Number.isInteger(s.teamScore) || s.teamScore < 0 || s.teamScore > 1000) return false;
  if (!Array.isArray(s.items) || s.items.length > ITEM_COUNT) return false;
  for (const entry of s.items) {
    if (!Array.isArray(entry) || entry.length !== 3) return false;
    if (typeof entry[0] !== 'string' || !/^i\d{1,3}$/.test(entry[0])) return false;
    if (entry[1] !== 0 && entry[1] !== 1) return false;
    if (typeof entry[2] !== 'number' || !Number.isFinite(entry[2]) || entry[2] < 0 || entry[2] > 60_000) return false;
  }
  return true;
}

/** Übernimmt den Host-Stand (Uhr, Vorrat, Sammelstücke) beim Beitritt; Figuren bleiben unverändert. */
export function mergeSammelSnapshot(state: SammelState, snapshot: SammelNetSnapshot): SammelState {
  const done = snapshot.elapsedMs >= ROUND_DURATION_MS;
  return {
    ...state,
    elapsedMs: snapshot.elapsedMs,
    teamScore: snapshot.teamScore,
    stars: starsFor(snapshot.teamScore),
    phase: done ? 'done' : 'play',
    items: state.items.map((it) => {
      const row = snapshot.items.find((r) => r[0] === it.id);
      if (!row) return { ...it };
      return { id: it.id, alive: row[1] === 1, respawnAtMs: snapshot.elapsedMs + row[2] };
    }),
    players: state.players.map((p) => ({ ...p, carry: [...p.carry] })),
  };
}

/** Extrahiert einen 4-Zeichen-Raumcode aus direkter Eingabe oder einem `#/welt/.../<code>`-Link. */
export function parseWorldRoomInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const direct = parseRoomCode(trimmed);
  if (direct) return direct;
  try {
    const hash = trimmed.includes('#') ? trimmed.slice(trimmed.indexOf('#') + 1) : trimmed;
    const segments = (hash.split('?')[0] ?? '').split('/').filter(Boolean);
    const tail = segments[segments.length - 1];
    return tail ? parseRoomCode(decodeURIComponent(tail)) : null;
  } catch {
    return null;
  }
}
