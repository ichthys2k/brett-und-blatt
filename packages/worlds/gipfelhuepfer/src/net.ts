import { parseRoomCode } from '@brett-und-blatt/online';
import { isValidMechEvent, type MechSwitchEvent } from '@brett-und-blatt/physik3d/mechanism';
import type { Vec3, WorldBounds, WorldNetChannelMode } from '@brett-und-blatt/welt3d/light';
import { getGipfelCourse, isGipfelCourseId, type GipfelCourseId } from './courses';

/*
 * Reines Netzwerk- und Validierungsmodell für den Online-Modus von „Gipfelhüpfer“ (#1618).
 * Frei von `three`, React, Rapier und DOM.
 */

/** Höchstzahl der Schalter-Ereignisse im Schnappschuss. */
export const MECH_SNAPSHOT_MAX = 64;

/** Grenzen für die Plausibilitätsprüfung von Posen; der Meisterpfad reicht in x bis etwa 196 m und in y bis 20 m. */
export const GIPFEL_WORLD_BOUNDS: WorldBounds = {
  minX: -64,
  maxX: 256,
  minY: -24,
  maxY: 64,
  minZ: -64,
  maxZ: 64,
};

/** Zieleinlauf eines Mitglieds. Der Name steht hier nie: Die Anzeige holt ihn aus der Mitgliederliste des Raums (`finishName`). */
export interface GipfelFinishRecord {
  by: string;
  timeMs: number;
  stars: number;
}

export type GipfelNetEvent =
  | { type: 'star'; courseId: GipfelCourseId; starId: string; by: string }
  | { type: 'gate'; courseId: GipfelCourseId; gateId: string; by: string }
  | { type: 'switch'; courseId: GipfelCourseId; switchId: string; active: boolean; by: string }
  /** Schalter der Level-Mechanik (#2109): Betreten oder Verlassen zur gemeinsamen Zeit `t` (Sekunden). */
  | { type: 'mech'; courseId: GipfelCourseId; switchId: string; t: number; press: boolean; by: string }
  | { type: 'finish'; courseId: GipfelCourseId; timeMs: number; stars: number; by: string }
  | { type: 'course'; courseId: GipfelCourseId; by: string }
  | { type: 'reset'; courseId: GipfelCourseId; by: string }
  /** Sprungziele für die Raumprüfung (#1940): nur der Server liest sie, Mitspieler ignorieren sie (`isValidGipfelEvent` lehnt sie ab). */
  | { type: 'checkpoints'; courseId: GipfelCourseId; list: [number, number, number][]; by: string };

export interface GipfelNetSnapshot {
  rev: number;
  courseId: GipfelCourseId;
  collectedStars: string[];
  unlockedGates: string[];
  activeSwitches: string[];
  finishes: GipfelFinishRecord[];
  /** Bisherige Schalter-Ereignisse der Level-Mechanik für Nachzügler (höchstens `MECH_SNAPSHOT_MAX`). */
  mech?: MechSwitchEvent[];
}

export interface GipfelSharedProgress {
  courseId: GipfelCourseId;
  collectedStars: Set<string>;
  unlockedGates: Set<string>;
  activeSwitches: Set<string>;
  finishes: GipfelFinishRecord[];
}

export interface GipfelRemoteDiagnostics {
  pos: Vec3;
  clip: string;
  action: string | null;
  grounded: boolean;
  hasPet: boolean;
  mode: WorldNetChannelMode;
}

export interface GipfelNetDiagnostics {
  localMemberId: string;
  hostMemberId: string | null;
  isHost: boolean;
  peers: readonly string[];
  mode: WorldNetChannelMode;
  fallbackForced: boolean;
  relayOnly: boolean;
  courseId: GipfelCourseId;
  collectedStars: readonly string[];
  unlockedGates: readonly string[];
  activeSwitches: readonly string[];
  finishes: readonly GipfelFinishRecord[];
  remotePlayers: Readonly<Record<string, GipfelRemoteDiagnostics>>;
}

const isValidActorId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 48;

/** Längste Zeit, die ein Zieleinlauf melden darf (eine Stunde). */
const FINISH_MAX_MS = 3_600_000;

function isFinishResult(rec: Record<string, unknown>, starTotal: number): boolean {
  return (
    typeof rec.timeMs === 'number' &&
    Number.isFinite(rec.timeMs) &&
    rec.timeMs > 0 &&
    rec.timeMs <= FINISH_MAX_MS &&
    typeof rec.stars === 'number' &&
    Number.isInteger(rec.stars) &&
    rec.stars >= 0 &&
    rec.stars <= starTotal
  );
}

/** Nur die geprüften Felder; alles Übrige (etwa ein mitgeschickter Name älterer Fassungen) fällt weg. */
const cleanFinish = (f: GipfelFinishRecord): GipfelFinishRecord => ({ by: f.by, timeMs: Math.round(f.timeMs), stars: f.stars });

/** Anzeigename eines Zieleinlaufs aus der Mitgliederliste des Raums; wer schon gegangen ist, heißt „Hüpfer“. */
export function finishName(by: string, members: readonly { id: string; name: string }[] | null | undefined): string {
  return members?.find((m) => m.id === by)?.name ?? 'Hüpfer';
}

export function createGipfelSharedProgress(courseId: GipfelCourseId = 'wiesenpfad'): GipfelSharedProgress {
  return {
    courseId,
    collectedStars: new Set(),
    unlockedGates: new Set(),
    activeSwitches: new Set(),
    finishes: [],
  };
}

export function snapshotFromSharedProgress(progress: GipfelSharedProgress, rev: number): GipfelNetSnapshot {
  return {
    rev: Math.max(0, Math.trunc(rev)),
    courseId: progress.courseId,
    collectedStars: [...progress.collectedStars].sort(),
    unlockedGates: [...progress.unlockedGates].sort(),
    activeSwitches: [...progress.activeSwitches].sort(),
    finishes: progress.finishes.map(cleanFinish),
  };
}

export function isValidGipfelEvent(event: unknown): event is GipfelNetEvent {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return false;
  const ev = event as Record<string, unknown>;
  if (!isValidActorId(ev.by) || typeof ev.courseId !== 'string' || !isGipfelCourseId(ev.courseId)) return false;
  const course = getGipfelCourse(ev.courseId);

  switch (ev.type) {
    case 'star':
      return typeof ev.starId === 'string' && course.stars.some((s) => s.id === ev.starId);
    case 'gate':
      return typeof ev.gateId === 'string' && course.riddleGates.some((g) => g.id === ev.gateId);
    case 'switch':
      return (
        typeof ev.switchId === 'string' &&
        typeof ev.active === 'boolean' &&
        course.coopSwitches.some((s) => s.id === ev.switchId)
      );
    case 'mech':
      return !!course.mechanism && isValidMechEvent(course.mechanism, { switchId: ev.switchId, t: ev.t, press: ev.press, by: ev.by });
    case 'finish':
      return isFinishResult(ev, course.stars.length);
    case 'course':
    case 'reset':
      return true;
    default:
      return false;
  }
}

/**
 * Darf `from` dieses Ereignis schicken? Jede Meldung gilt nur für den Absender selbst (`by`), und Kurswechsel, Neubeginn und
 * Sprungziele kommen allein von der Raumleitung. Der Absender stammt vom Transport, nicht aus der Nachricht.
 */
export function mayApplyGipfelEvent(from: string, event: unknown, hostId: string | null): event is GipfelNetEvent {
  if (!isValidGipfelEvent(event) || event.by !== from) return false;
  return event.type === 'course' || event.type === 'reset' ? from === hostId : true;
}

export function isValidGipfelSnapshot(snapshot: unknown): snapshot is GipfelNetSnapshot {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return false;
  const snap = snapshot as Record<string, unknown>;
  if (typeof snap.rev !== 'number' || !Number.isInteger(snap.rev) || snap.rev < 0) return false;
  if (typeof snap.courseId !== 'string' || !isGipfelCourseId(snap.courseId)) return false;
  const course = getGipfelCourse(snap.courseId);

  if (!Array.isArray(snap.collectedStars) || snap.collectedStars.length > course.stars.length) return false;
  for (const id of snap.collectedStars) {
    if (typeof id !== 'string' || !course.stars.some((s) => s.id === id)) return false;
  }
  if (!Array.isArray(snap.unlockedGates) || snap.unlockedGates.length > course.riddleGates.length) return false;
  for (const id of snap.unlockedGates) {
    if (typeof id !== 'string' || !course.riddleGates.some((g) => g.id === id)) return false;
  }
  if (!Array.isArray(snap.activeSwitches) || snap.activeSwitches.length > course.coopSwitches.length) return false;
  for (const id of snap.activeSwitches) {
    if (typeof id !== 'string' || !course.coopSwitches.some((s) => s.id === id)) return false;
  }
  if (snap.mech !== undefined) {
    if (!Array.isArray(snap.mech) || snap.mech.length > MECH_SNAPSHOT_MAX) return false;
    // Kurse ohne Schalter-Mechanik schicken eine leere Liste mit; nur Einträge brauchen eine Mechanik.
    for (const e of snap.mech) if (!course.mechanism || !isValidMechEvent(course.mechanism, e)) return false;
  }
  if (!Array.isArray(snap.finishes) || snap.finishes.length > 32) return false;
  const finishers = new Set<string>();
  for (const f of snap.finishes) {
    if (!f || typeof f !== 'object' || Array.isArray(f)) return false;
    const rec = f as Record<string, unknown>;
    if (!isValidActorId(rec.by) || finishers.has(rec.by) || !isFinishResult(rec, course.stars.length)) return false;
    finishers.add(rec.by);
  }
  return true;
}

/** Sprungziele einer Strecke für die Raumprüfung (#1940): Start und alle Checkpoints, auf Standhöhe angehoben. */
export function gipfelTeleportTargets(course: { spawn: Vec3; checkpoints: readonly { pos: Vec3 }[] }): [number, number, number][] {
  return [course.spawn, ...course.checkpoints.map((c) => c.pos)].map((p) => [p[0], p[1], p[2]] as [number, number, number]);
}

/** Wendet ein gültiges Netzwerk-Ereignis idempotent auf `progress` an. */
export function applyGipfelEvent(progress: GipfelSharedProgress, event: GipfelNetEvent): boolean {
  if (event.type === 'checkpoints' || event.type === 'mech') return false;
  if (event.type === 'course' || event.type === 'reset') {
    const changed =
      progress.courseId !== event.courseId ||
      progress.collectedStars.size > 0 ||
      progress.unlockedGates.size > 0 ||
      progress.activeSwitches.size > 0 ||
      progress.finishes.length > 0;
    progress.courseId = event.courseId;
    progress.collectedStars.clear();
    progress.unlockedGates.clear();
    progress.activeSwitches.clear();
    progress.finishes = [];
    return changed;
  }

  if (event.courseId !== progress.courseId) return false;

  if (event.type === 'star') {
    if (progress.collectedStars.has(event.starId)) return false;
    progress.collectedStars.add(event.starId);
    return true;
  }
  if (event.type === 'gate') {
    if (progress.unlockedGates.has(event.gateId)) return false;
    progress.unlockedGates.add(event.gateId);
    return true;
  }
  if (event.type === 'switch') {
    const had = progress.activeSwitches.has(event.switchId);
    if (had === event.active) return false;
    if (event.active) progress.activeSwitches.add(event.switchId);
    else progress.activeSwitches.delete(event.switchId);
    return true;
  }

  const existingIdx = progress.finishes.findIndex((f) => f.by === event.by);
  const nextRec = cleanFinish(event);
  if (existingIdx >= 0) {
    const prev = progress.finishes[existingIdx]!;
    if (prev.timeMs <= nextRec.timeMs && prev.stars >= nextRec.stars) return false;
    progress.finishes[existingIdx] = nextRec;
  } else {
    progress.finishes.push(nextRec);
  }
  progress.finishes.sort((a, b) => a.timeMs - b.timeMs || b.stars - a.stars);
  return true;
}

/** Übernimmt einen Host-Snapshot beim Beitritt oder Host-Wechsel. */
export function mergeGipfelSnapshot(progress: GipfelSharedProgress, snapshot: GipfelNetSnapshot): boolean {
  const before = JSON.stringify(snapshotFromSharedProgress(progress, 0));
  progress.courseId = snapshot.courseId;
  progress.collectedStars = new Set(snapshot.collectedStars);
  progress.unlockedGates = new Set(snapshot.unlockedGates);
  progress.activeSwitches = new Set(snapshot.activeSwitches);
  progress.finishes = snapshot.finishes.map(cleanFinish).sort((a, b) => a.timeMs - b.timeMs || b.stars - a.stars);
  const after = JSON.stringify(snapshotFromSharedProgress(progress, 0));
  return before !== after;
}

/** Extrahiert einen 4-Zeichen-Raumcode aus direkter Eingabe oder einem `#/welt/.../<code>`-Link. */
export function parseWorldRoomInput(raw: string): string | null {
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
