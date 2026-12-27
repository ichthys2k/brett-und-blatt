/*
 * Plausibilität eigener Posen in Welt-Räumen (#1764, M5), rein und ohne Browser, Server oder Physik.
 *
 * Client-Autorität: Jede Figur rechnet ihre Bewegung selbst. Der Raum (WebSocket-Weg) und jeder Empfänger prüfen
 * nur, ob zwei aufeinanderfolgende Posen zusammen passen: Höchsttempo (waagerecht, aufwärts, abwärts) und
 * Teleportsprünge. Erlaubte Sprünge (Wiedereinstieg am Checkpoint, Neustart) tragen das Flag `teleport` im Posenpaket,
 * höchstens alle `teleportMinIntervalMs` (Wiederholungen des Flags prüft das Höchsttempo). Ein Verstoß verwirft die Pose und nennt die letzte gültige Lage, auf die die
 * Figur zurückgesetzt werden soll. Kein Strafsystem, keine Sperre: die nächste glaubwürdige Pose gilt wieder.
 */

/** Bit im Flag-Feld des Posenpakets (`[seat, x, y, z, yaw, vx, vy, vz, clip, flags, seq]`, Index 9): erlaubter Sprung. */
export const WORLD_POSE_FLAG_TELEPORT = 1 << 5;

/**
 * Bit im Flag-Feld: Die Figur sitzt auf einem Tier (`WORLD_POSE_FLAG_RIDE` in `welt3d`, dort schon für das Reiten belegt;
 * das Feld ist mit acht Bit voll). In der Stadt heißt das nahe einer Flugbahn: Sie fliegt auf dem Greif (#2409).
 */
export const WORLD_POSE_FLAG_FLIGHT = 1 << 7;
/** Höchstes waagerechtes Tempo (m/s) im Flug (der Greif fliegt mit 30). */
export const WORLD_FLIGHT_MAX_SPEED = 34;
/**
 * Flug- und Sprint-Bit zusammen: der selbst geflogene Drache (Mutschelbach). Er fliegt überall in der Stadt, nicht nur
 * entlang der Flugbahnen, und darf im Sturzflug schneller und steiler sein als alles andere.
 */
export const WORLD_POSE_FLAG_DRAGON = WORLD_POSE_FLAG_FLIGHT | (1 << 1);
/** Höchstes Tempo (m/s) mit dem Drachen (er fliegt bis 65, steigt kurz auch mit Aufwind). */
export const WORLD_DRAGON_MAX_SPEED = 72;
/** So weit (waagerecht, Meter) darf eine Flugpose neben den Stützpunkten der Bahn liegen. */
export const WORLD_FLIGHT_CORRIDOR = 45;

export type WorldFlightPaths = readonly (readonly (readonly [number, number])[])[];

/** Liegt `pos` nahe einer bekannten Flugbahn? */
export function nearFlightPath(pos: readonly [number, number, number], paths: WorldFlightPaths): boolean {
  const [x, , z] = pos;
  return paths.some((path) =>
    path.some(([bx, bz], i) => {
      if (i === 0) return false;
      const [ax, az] = path[i - 1]!;
      const [dx, dz] = [bx - ax, bz - az];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(x - ax - t * dx, z - az - t * dz) <= WORLD_FLIGHT_CORRIDOR;
    }),
  );
}

export interface WorldMovementLimits {
  /** Größtes waagerechtes Tempo (m/s) der Figur selbst: Hecht, Sprint, Wandsprung, Förderband, Stoß. */
  maxHorizontalSpeed: number;
  /** Größtes Steigtempo (m/s): Sprungfeder, Trampolin, Wandsprung. */
  maxUpSpeed: number;
  /** Größtes Falltempo (m/s). */
  maxDownSpeed: number;
  /** Jitter-Reserve als Faktor auf die Tempi (Paketverzug, Bündelung auf dem Weg). */
  reserve: number;
  /** Fester Spielraum in Metern zusätzlich (Rundung, Plattform-Mitnahme, Stoß). */
  slackMeters: number;
  /** Längste Lücke (ms), die in die erlaubte Strecke eingerechnet wird. */
  maxGapMs: number;
  /** Frühester Abstand (ms) zweier Sprünge mit Flag `teleport`. */
  teleportMinIntervalMs: number;
}

/**
 * Richtwerte für das Profil „präzise“ (Hecht 10 m/s, Sprungfeder 14,5 m/s, Trampolin bis etwa 18 m/s, freier Fall
 * 28 m/s); `movementLimitsFor` in `@brett-und-blatt/physik3d` leitet sie aus der Konfiguration ab und ein Test in der
 * Web-App stellt sicher, dass diese Standardwerte nicht darunter liegen.
 */
export const DEFAULT_WORLD_MOVEMENT_LIMITS: Readonly<WorldMovementLimits> = {
  maxHorizontalSpeed: 12,
  maxUpSpeed: 20,
  maxDownSpeed: 28,
  reserve: 1.5,
  slackMeters: 1.5,
  maxGapMs: 5000,
  teleportMinIntervalMs: 2000,
};

export type MotionRejection = 'nonFinite' | 'tooFast';

export type MotionCheckResult =
  | { ok: true }
  | { ok: false; reason: MotionRejection; restore: [number, number, number] | null };

/** Kantenlänge (m) der Zellen, in denen sich der Tracker bereits besuchte Orte merkt (SRV-B-13). */
export const VISITED_CELL_SIZE = 4;
/** So viele besuchte Zellen merkt sich der Tracker höchstens je Figur (älteste fallen zuerst heraus). */
export const VISITED_CELLS_MAX = 2048;
/** Entfernung (m), innerhalb der ein Sprung als „zu einem gemeldeten Ziel“ gilt (#1940). */
export const TELEPORT_TARGET_RADIUS = 6;
/**
 * Halbe Kantenlänge (m) des Bereichs, in dem Empfänger Posen der Stadt annehmen (#2251): Die Welt soll auf etwa 3 km um
 * den Markt wachsen. Schon heute gesetzt, damit ausgelieferte Geräte die weiter entfernten Figuren später noch sehen.
 */
export const WORLD_NET_RADIUS = 3200;
/** So viele vom Raumleiter gemeldete Ziele (Checkpoints, Start) merkt sich der Raum höchstens. */
export const WORLD_TARGETS_MAX = 64;

/** Liest eine Zielliste `[[x,y,z],…]` des Raumleiters; ungültige Einträge fallen weg, höchstens `WORLD_TARGETS_MAX`. */
export function parseWorldTargets(list: unknown): [number, number, number][] {
  if (!Array.isArray(list)) return [];
  const out: [number, number, number][] = [];
  for (const entry of list) {
    if (out.length >= WORLD_TARGETS_MAX) break;
    if (Array.isArray(entry) && entry.length === 3 && entry.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e6)) out.push([entry[0], entry[1], entry[2]]);
  }
  return out;
}

/** Liest Lage und Flags aus einem Posenpaket `[seat, x, y, z, …, flags, seq]`; `null`, wenn nicht lesbar. */
export function worldPoseMotion(packet: string): { pos: [number, number, number]; flags: number } | null {
  if (packet.length < 11 || packet.charCodeAt(0) !== 91) return null;
  try {
    const parsed: unknown = JSON.parse(packet);
    if (!Array.isArray(parsed) || parsed.length < 10) return null;
    const [x, y, z, flags] = [parsed[1], parsed[2], parsed[3], parsed[9]];
    if (![x, y, z, flags].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    return { pos: [x as number, y as number, z as number], flags: flags as number };
  } catch {
    return null;
  }
}

function nearTarget(pos: readonly [number, number, number], targets: readonly (readonly [number, number, number])[]): boolean {
  return targets.some((t) => (t[0] - pos[0]) ** 2 + (t[1] - pos[1]) ** 2 + (t[2] - pos[2]) ** 2 <= TELEPORT_TARGET_RADIUS ** 2);
}

/** Verfolgt die letzte gültige Lage einer Figur und prüft jede neue Pose gegen Höchsttempo und Sprungregel. */
export class WorldMotionTracker {
  private last: { pos: [number, number, number]; atMs: number; flight: boolean; dragon: boolean } | null = null;
  private lastTeleportAtMs = -Infinity;
  /** Zellen, in denen die Figur schon gültig war: erlaubte Sprünge enden nur dort oder daneben (SRV-B-13). */
  private readonly visited = new Set<string>();

  constructor(readonly limits: Readonly<WorldMovementLimits> = DEFAULT_WORLD_MOVEMENT_LIMITS) {}

  /** Letzte gültige Lage (Ziel eines Zurücksetzens). */
  get lastValid(): readonly [number, number, number] | null {
    return this.last ? this.last.pos : null;
  }

  /**
   * Vergisst nur die letzte Lage, nicht die besuchten Orte: Wer allein in der Welt war, hat nichts gesendet und darf
   * inzwischen beliebig weit gegangen sein (#2251). Die nächste Pose gilt als neuer Ausgangspunkt.
   */
  forgetPosition(): void {
    this.last = null;
  }

  /**
   * Prüft eine Pose. `travel` sind feste Reiseziele der Welt (Schnellreise, #2251); ein Sprung dorthin ist zusätzlich
   * erlaubt. `targets` sind die vom Raumleiter gemeldeten Sprungziele: Ist die Liste nicht leer, endet ein
   * erlaubter Sprung nur dort (Radius `TELEPORT_TARGET_RADIUS`); ohne Liste gelten wie bisher schon besuchte Orte.
   * `flights` sind Flugbahnen (#2409): Trägt eine Pose `WORLD_POSE_FLAG_FLIGHT` und liegt nahe einer Bahn, gilt
   * waagerecht das Flugtempo, ebenso für die eine Pose danach (Landung, ausgedünnte Pakete).
   */
  check(
    pos: readonly [number, number, number],
    flags: number,
    nowMs: number,
    targets: readonly (readonly [number, number, number])[] = [],
    travel: readonly (readonly [number, number, number])[] = [],
    flights: WorldFlightPaths = [],
  ): MotionCheckResult {
    const restore = this.last ? ([...this.last.pos] as [number, number, number]) : null;
    if (!pos.every(Number.isFinite) || !Number.isFinite(nowMs)) return { ok: false, reason: 'nonFinite', restore };
    const lim = this.limits;
    // Flugbahnen gibt es nur in der Stadt; nur dort gelten Greif und Drache.
    const dragon = flights.length > 0 && (flags & WORLD_POSE_FLAG_DRAGON) === WORLD_POSE_FLAG_DRAGON;
    const flight = !dragon && (flags & WORLD_POSE_FLAG_FLIGHT) !== 0 && flights.length > 0 && nearFlightPath(pos, flights);
    if (!this.last) {
      this.accept(pos, nowMs, false, flight, dragon);
      return { ok: true };
    }
    // Sprung mit Flag: höchstens alle `teleportMinIntervalMs` und nur an einen schon besuchten Ort (Checkpoint,
    // Start) oder daneben. Das Flag bleibt nach dem Sprung noch kurz gesetzt (Pakete können unterwegs ausgedünnt
    // werden); solche Wiederholungen und Sprünge an unbekannte Orte prüft das Höchsttempo wie jede Pose.
    if ((flags & WORLD_POSE_FLAG_TELEPORT) !== 0 && nowMs - this.lastTeleportAtMs >= lim.teleportMinIntervalMs && (nearTarget(pos, travel) || (targets.length > 0 ? nearTarget(pos, targets) : this.nearVisited(pos)))) {
      this.accept(pos, nowMs, true, flight, dragon);
      return { ok: true };
    }
    const dtSec = Math.min(Math.max(nowMs - this.last.atMs, 16), lim.maxGapMs) / 1000;
    const dx = pos[0] - this.last.pos[0];
    const dy = pos[1] - this.last.pos[1];
    const dz = pos[2] - this.last.pos[2];
    const horizontal = Math.hypot(dx, dz);
    const speed = flight || (this.last.flight && nearFlightPath(this.last.pos, flights)) ? Math.max(lim.maxHorizontalSpeed, WORLD_FLIGHT_MAX_SPEED) : lim.maxHorizontalSpeed;
    // Die eine Pose nach dem Drachen (Landung, ausgedünnte Pakete) zählt noch zu ihm.
    const fliegt = dragon || (this.last.dragon && flights.length > 0);
    const allowedH = (fliegt ? WORLD_DRAGON_MAX_SPEED : speed) * lim.reserve * dtSec + lim.slackMeters;
    const vertikal = dy >= 0 ? lim.maxUpSpeed : lim.maxDownSpeed;
    const allowedV = (fliegt ? Math.max(vertikal, WORLD_DRAGON_MAX_SPEED) : vertikal) * lim.reserve * dtSec + lim.slackMeters;
    if (horizontal > allowedH || Math.abs(dy) > allowedV) return { ok: false, reason: 'tooFast', restore };
    this.accept(pos, nowMs, false, flight, dragon);
    return { ok: true };
  }

  /** Setzt die Verfolgung zurück (neuer Beitritt, Neustart der Welt). */
  reset(): void {
    this.last = null;
    this.lastTeleportAtMs = -Infinity;
    this.visited.clear();
  }

  private cellKey(x: number, y: number, z: number): string {
    return `${Math.floor(x / VISITED_CELL_SIZE)},${Math.floor(y / VISITED_CELL_SIZE)},${Math.floor(z / VISITED_CELL_SIZE)}`;
  }

  private nearVisited(pos: readonly [number, number, number]): boolean {
    const [cx, cy, cz] = [Math.floor(pos[0] / VISITED_CELL_SIZE), Math.floor(pos[1] / VISITED_CELL_SIZE), Math.floor(pos[2] / VISITED_CELL_SIZE)];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      if (this.visited.has(`${cx + dx},${cy + dy},${cz + dz}`)) return true;
    }
    return false;
  }

  private accept(pos: readonly [number, number, number], nowMs: number, teleport: boolean, flight: boolean, dragon: boolean): void {
    this.last = { pos: [pos[0], pos[1], pos[2]], atMs: nowMs, flight, dragon };
    const key = this.cellKey(pos[0], pos[1], pos[2]);
    this.visited.delete(key);
    this.visited.add(key);
    if (this.visited.size > VISITED_CELLS_MAX) {
      const oldest = this.visited.values().next().value;
      if (oldest !== undefined) this.visited.delete(oldest);
    }
    if (teleport) this.lastTeleportAtMs = nowMs;
  }
}

/** Reihenfolge der Checkpoints einer Strecke als Daten (#1764, M5); die Rangliste folgt in M6. */
export interface CheckpointProgress {
  /** Kennungen in der Reihenfolge der Strecke. */
  readonly order: readonly string[];
  /** Index des zuletzt erreichten Checkpoints, -1 vor dem ersten. */
  readonly reached: number;
}

export type CheckpointOutcome =
  | { ok: true; progress: CheckpointProgress; advanced: boolean }
  | { ok: false; reason: 'unknown' | 'skipped'; progress: CheckpointProgress };

export function createCheckpointProgress(order: readonly string[]): CheckpointProgress {
  return { order: [...order], reached: -1 };
}

/**
 * Meldet einen erreichten Checkpoint. Erlaubt ist der nächste der Reihenfolge (voran), derselbe oder ein früherer
 * (nur bekannt, ändert nichts, Rückkehr nach Sturz). Überspringen (mehr als `maxSkip` ausgelassene) wird abgelehnt.
 */
export function reachCheckpoint(progress: CheckpointProgress, id: string, maxSkip = 0): CheckpointOutcome {
  const idx = progress.order.indexOf(id);
  if (idx < 0) return { ok: false, reason: 'unknown', progress };
  if (idx <= progress.reached) return { ok: true, progress, advanced: false };
  if (idx - progress.reached - 1 > maxSkip) return { ok: false, reason: 'skipped', progress };
  return { ok: true, progress: { order: progress.order, reached: idx }, advanced: true };
}
