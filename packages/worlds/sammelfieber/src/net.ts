import { parseRoomCode } from '@brett-und-blatt/online';
import { isPushPayload, type WorldBounds, type WorldPushPayload } from '@brett-und-blatt/welt3d/light';
import { ARENA_HALF, ITEM_COUNT, ROUND_DURATION_MS } from './field';
import { isBotId, orderCode, starScore, starsFor, type BotSeed, type SammelBotWire, type SammelEvent, type SammelState } from './world';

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

/** Alles, was über das Welt-Ereignis-Netz läuft: Sammelfieber-Ereignisse und Stöße (Format `WorldPushPayload`). */
export type SammelWireEvent = SammelEvent | WorldPushPayload;

export interface SammelNetSnapshot {
  rev: number;
  elapsedMs: number;
  teamScore: number;
  /** Bot-Anteil am Vorrat (fehlt bei älteren Hosts: 0). */
  botScore?: number;
  /**
   * `[Kennung, lebt (0/1), Wartezeit bis zum Nachwachsen in ms]` je Sammelstück; ein fallen gelassenes Stück trägt
   * zusätzlich `x, z, y` (Fundort und Standhöhe).
   */
  items: ([string, number, number] | [string, number, number, number, number, number])[];
}

const inBounds = (x: unknown, z: unknown): boolean =>
  typeof x === 'number' && typeof z === 'number' && Number.isFinite(x) && Number.isFinite(z) && Math.abs(x) <= ARENA_HALF + 1 && Math.abs(z) <= ARENA_HALF + 1;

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
    case 'drop':
      return (
        typeof ev.itemId === 'string' &&
        /^i\d{1,3}$/.test(ev.itemId) &&
        Number(ev.itemId.slice(1)) < ITEM_COUNT &&
        inBounds(ev.x, ev.z) &&
        typeof ev.y === 'number' &&
        Number.isFinite(ev.y) &&
        ev.y >= 0 &&
        ev.y <= 6
      );
    case 'bots':
      return Array.isArray(ev.list) && ev.list.length <= 7 && ev.list.every(isValidBotWire);
    case 'command':
      return (
        Array.isArray(ev.bots) &&
        ev.bots.length >= 1 &&
        ev.bots.length <= 7 &&
        ev.bots.every((id) => typeof id === 'string' && isBotId(id)) &&
        new Set(ev.bots).size === ev.bots.length &&
        (ev.order === 'auto' || ev.order === 'sammeln' || ev.order === 'korb') &&
        (ev.at === undefined || (Array.isArray(ev.at) && ev.at.length === 2 && inBounds(ev.at[0], ev.at[1])))
      );
    default:
      return false;
  }
}

export function snapshotFromState(state: SammelState, rev: number): SammelNetSnapshot {
  return {
    rev: Math.max(0, Math.trunc(rev)),
    elapsedMs: Math.round(state.elapsedMs),
    teamScore: state.teamScore,
    botScore: state.botScore,
    items: state.items.map((i) =>
      i.at
        ? ([i.id, i.alive ? 1 : 0, 0, i.at[0], i.at[1], i.y ?? 0] as [string, number, number, number, number, number])
        : ([i.id, i.alive ? 1 : 0, i.alive ? 0 : Math.max(0, Math.round(i.respawnAtMs - state.elapsedMs))] as [string, number, number]),
    ),
  };
}

export function isValidSammelSnapshot(snapshot: unknown): snapshot is SammelNetSnapshot {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return false;
  const s = snapshot as Record<string, unknown>;
  if (typeof s.rev !== 'number' || !Number.isInteger(s.rev) || s.rev < 0) return false;
  if (typeof s.elapsedMs !== 'number' || !Number.isFinite(s.elapsedMs) || s.elapsedMs < 0 || s.elapsedMs > ROUND_DURATION_MS) return false;
  if (typeof s.teamScore !== 'number' || !Number.isInteger(s.teamScore) || s.teamScore < 0 || s.teamScore > 1000) return false;
  if (s.botScore !== undefined && (typeof s.botScore !== 'number' || !Number.isInteger(s.botScore) || s.botScore < 0 || s.botScore > s.teamScore)) return false;
  if (!Array.isArray(s.items) || s.items.length > ITEM_COUNT) return false;
  for (const entry of s.items) {
    if (!Array.isArray(entry) || (entry.length !== 3 && entry.length !== 6)) return false;
    if (typeof entry[0] !== 'string' || !/^i\d{1,3}$/.test(entry[0])) return false;
    if (entry[1] !== 0 && entry[1] !== 1) return false;
    if (typeof entry[2] !== 'number' || !Number.isFinite(entry[2]) || entry[2] < 0 || entry[2] > 60_000) return false;
    if (entry.length === 6) {
      if (!inBounds(entry[3], entry[4])) return false;
      if (typeof entry[5] !== 'number' || !Number.isFinite(entry[5]) || entry[5] < 0 || entry[5] > 6) return false;
    }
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
    botScore: snapshot.botScore ?? 0,
    stars: starsFor(starScore(snapshot.teamScore, snapshot.botScore ?? 0)),
    phase: done ? 'done' : 'play',
    items: state.items.map((it) => {
      const row = snapshot.items.find((r) => r[0] === it.id);
      if (!row) return { ...it };
      if (row.length === 6) return { id: it.id, alive: row[1] === 1, respawnAtMs: 0, at: [row[3], row[4]], y: row[5], pickAtMs: 0 };
      return { id: it.id, alive: row[1] === 1, respawnAtMs: snapshot.elapsedMs + row[2] };
    }),
    players: state.players.map((p) => ({ ...p, carry: [...p.carry] })),
  };
}

/** `true` für einen Stoß-Inhalt (Form `WorldPushPayload`); die Form prüft der Transport strenger. */
export function isSammelPushWire(event: unknown): event is WorldPushPayload {
  return isPushPayload(event);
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


// ---------------------------------------------------------------------------
// Bots im Online-Raum (#1713): der Host simuliert sie und schickt ihre Posen als Ereignis `bots`.

/** So oft (ms) der Host die Bot-Posen schickt; der Raum lässt höchstens 10 Ereignisse/s durch, der Rest bleibt für Treffer. */
export const BOT_SEND_INTERVAL_MS = 250;
/** Längste Zeit (ms), die ein Gast eine Bot-Pose mit der letzten Geschwindigkeit fortschreibt. */
export const BOT_EXTRAPOLATE_MAX_MS = 600;

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function isValidBotWire(entry: unknown): entry is SammelBotWire {
  if (!Array.isArray(entry) || (entry.length !== 7 && entry.length !== 8) || !entry.every(finite)) return false;
  const [idx, x, z, yaw, vx, vz, carry, order = 0] = entry as number[];
  return (
    (order === 0 || order === 1 || order === 2) &&
    Number.isInteger(idx!) &&
    idx! >= 0 &&
    idx! <= 6 &&
    Math.abs(x!) <= SAMMEL_WORLD_BOUNDS.maxX &&
    Math.abs(z!) <= SAMMEL_WORLD_BOUNDS.maxZ &&
    Math.abs(yaw!) <= 7 &&
    Math.abs(vx!) <= 12 &&
    Math.abs(vz!) <= 12 &&
    Number.isInteger(carry!) &&
    carry! >= 0 &&
    carry! <= 4
  );
}

const r2 = (n: number): number => {
  const v = Math.round(n * 100) / 100;
  return v === 0 ? 0 : v;
};

/** Posen aller Bots im Stand für die Leitung. */
export function botsToWire(state: SammelState): SammelBotWire[] {
  const out: SammelBotWire[] = [];
  for (const p of state.players) {
    if (!p.bot || !isBotId(p.id)) continue;
    out.push([Number(p.id.slice(1)), r2(p.pos[0]), r2(p.pos[2]), r2(p.yaw), r2(p.vel[0]), r2(p.vel[2]), p.carry.length, orderCode(p.order)]);
  }
  return out;
}

/** Zuletzt gesehener Stand eines Bots auf einem Gast; `shown*` ist die geglättete Anzeige. */
export interface BotGhost {
  id: string;
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  carry: number;
  /** Auftrag nach Meldung des Hosts (0 frei, 1 sammeln am Punkt, 2 zum Korb). */
  order: number;
  atMs: number;
  shownX: number;
  shownZ: number;
}

/** Übernimmt eine Bot-Meldung des Hosts; nicht mehr genannte Bots verschwinden. */
export function applyBotWire(ghosts: Map<string, BotGhost>, list: readonly SammelBotWire[], nowMs: number): void {
  const seen = new Set<string>();
  for (const [idx, x, z, yaw, vx, vz, carry, order = 0] of list) {
    const id = `b${idx}`;
    seen.add(id);
    const old = ghosts.get(id);
    ghosts.set(id, { id, x, z, yaw, vx, vz, carry, order, atMs: nowMs, shownX: old?.shownX ?? x, shownZ: old?.shownZ ?? z });
  }
  for (const id of [...ghosts.keys()]) if (!seen.has(id)) ghosts.delete(id);
}

/** Anzeige-Stellung eines Bot-Geists: fortgeschrieben mit der letzten Geschwindigkeit und sanft nachgezogen. */
export function stepBotGhost(ghost: BotGhost, nowMs: number, dtSec: number): { x: number; z: number } {
  const ahead = Math.max(0, Math.min(BOT_EXTRAPOLATE_MAX_MS, nowMs - ghost.atMs)) / 1000;
  const tx = ghost.x + ghost.vx * ahead;
  const tz = ghost.z + ghost.vz * ahead;
  const k = Math.min(1, Math.max(0, dtSec) * 12);
  ghost.shownX += (tx - ghost.shownX) * k;
  ghost.shownZ += (tz - ghost.shownZ) * k;
  return { x: ghost.shownX, z: ghost.shownZ };
}

/** Bots, die ein neuer Host von den Geistern übernimmt (an der zuletzt gesehenen Stelle). */
export function ghostsToSeeds(ghosts: ReadonlyMap<string, BotGhost>): BotSeed[] {
  return [...ghosts.values()]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((g) => ({ id: g.id, pos: [g.shownX, g.shownZ] as const, yaw: g.yaw, vel: [g.vx, g.vz] as const }));
}

/**
 * Wer darf was schicken? Bot-Ereignisse, Bot-Posen, Rundenende und Neustart nur der Host;
 * Menschen melden nur Abholen, Abliefern und Aufträge an Bots unter ihrer eigenen Kennung.
 */
export function isAcceptableSammelEvent(from: string, event: unknown, hostMemberId: string | null): event is SammelWireEvent {
  // Stöße prüfen Raum und Opfer-Transport (Wächter); hier genügt die Form.
  if (isSammelPushWire(event)) return true;
  if (!isValidSammelEvent(event)) return false;
  const fromHost = hostMemberId !== null && from === hostMemberId;
  switch (event.type) {
    case 'bots':
    case 'finish':
    case 'reset':
      return fromHost;
    // Aufträge an Bots darf jeder Mensch geben, aber nur unter seiner eigenen Kennung (H5 #1808).
    case 'command':
      return event.by === from;
    case 'pickup':
    case 'deliver':
    case 'drop':
      return isBotId(event.by) ? fromHost : event.by === from;
    default:
      return false;
  }
}
