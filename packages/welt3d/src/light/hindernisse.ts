/*
 * Hindernisse als Funktion der Serverzeit samt Trefferprüfung (aus dem Rumpelpfad gehoben, #2047): Drehbalken, Klopfer und
 * Bröckelplatten. Frei von three.js, React und Rapier. Dieselbe Zeit ergibt auf jedem Gerät dieselbe Lage; getroffen wird
 * nur lokal und wirkt als Stoß ohne Schaden (Kinderregel). Der Rumpelpfad (`apps/web/src/console/rumpelpfad`) und die
 * Parcours-Kurzstrecke in Klötzchenland nutzen sie gemeinsam.
 */
import { phaseAt, rotatingBarAngle, squareWave } from '@brett-und-blatt/physik3d/time';
import type { Vec3 } from './types';

/** Drehbalken um eine Säule; Oberkante `bottom + height`. */
export interface Sweeper {
  id: string;
  x: number;
  z: number;
  bottom: number;
  height: number;
  /** Gesamtlänge (m) und Dicke (m). */
  length: number;
  thickness: number;
  periodMs: number;
  offsetMs: number;
  dir: 1 | -1;
  color: string;
}

/** Klopfer: ein Block, der sinusförmig quer (Z) über die Gasse fährt. */
export interface Piston {
  id: string;
  x: number;
  y: number;
  z0: number;
  half: Vec3;
  amplitude: number;
  periodMs: number;
  offsetMs: number;
  color: string;
}

/** Bröckelplatte: im Takt fest, kurz vor dem Verschwinden warnend, dann weg. */
export interface Tile {
  id: string;
  center: Vec3;
  size: Vec3;
  row: number;
  periodMs: number;
  offsetMs: number;
  duty: number;
}

export type TileState = 'solid' | 'warn' | 'gone';

/** Vorwarnzeit (ms) vor dem Verschwinden einer Bröckelplatte. */
export const TILE_WARN_MS = 700;

/** Stoßrichtung (waagerecht, normiert) und -stärke eines Treffers. */
export interface ObstacleHit {
  dir: [number, number];
  strength: number;
  by: string;
}

export const SWEEPER_PUSH_STRENGTH = 7;
export const PISTON_PUSH_STRENGTH = 7;
/** Körperradius und -höhe einer Figur für die Trefferprüfung. */
const BODY_RADIUS = 0.3;
const BODY_HEIGHT = 1.4;

/** Winkel (rad) des Drehbalkens zur Serverzeit. */
export function sweeperAngle(sw: Pick<Sweeper, 'periodMs' | 'offsetMs' | 'dir'>, serverMs: number): number {
  return sw.dir * rotatingBarAngle(serverMs, sw.periodMs, sw.offsetMs);
}

/** Trifft der Drehbalken eine Figur bei `pos` (Fußpunkt)? Stoß in Laufrichtung des Balkens; Kinderregel: kein Schaden. */
export function sweeperHit(sw: Sweeper, serverMs: number, pos: Vec3): ObstacleHit | null {
  if (pos[1] >= sw.bottom + sw.height || pos[1] + BODY_HEIGHT <= sw.bottom) return null;
  const a = sweeperAngle(sw, serverMs);
  const ux = Math.cos(a);
  const uz = Math.sin(a);
  const rx = pos[0] - sw.x;
  const rz = pos[2] - sw.z;
  const along = rx * ux + rz * uz;
  const half = sw.length / 2;
  const clamped = Math.max(-half, Math.min(half, along));
  const dx = rx - ux * clamped;
  const dz = rz - uz * clamped;
  if (Math.hypot(dx, dz) > sw.thickness / 2 + BODY_RADIUS) return null;
  // Tangente der Drehung: senkrecht zum Balken, in Drehrichtung.
  const dirX = -Math.sin(a) * sw.dir;
  const dirZ = Math.cos(a) * sw.dir;
  const len = Math.hypot(dirX, dirZ) || 1;
  return { dir: [dirX / len, dirZ / len], strength: SWEEPER_PUSH_STRENGTH, by: sw.id };
}

/** Lage (Mitte, Z) des Klopfers zur Serverzeit. */
export function pistonZ(p: Pick<Piston, 'z0' | 'amplitude' | 'periodMs' | 'offsetMs'>, serverMs: number): number {
  return p.z0 + p.amplitude * Math.sin(phaseAt(serverMs, p.periodMs, p.offsetMs) * Math.PI * 2);
}

/** Bewegungsrichtung (+1 / -1) des Klopfers in Z. */
export function pistonDirection(p: Pick<Piston, 'periodMs' | 'offsetMs'>, serverMs: number): 1 | -1 {
  return Math.cos(phaseAt(serverMs, p.periodMs, p.offsetMs) * Math.PI * 2) >= 0 ? 1 : -1;
}

/** Trifft der Klopfer eine Figur? Stoß in Fahrtrichtung. */
export function pistonHit(p: Piston, serverMs: number, pos: Vec3): ObstacleHit | null {
  const z = pistonZ(p, serverMs);
  const inX = Math.abs(pos[0] - p.x) <= p.half[0] + BODY_RADIUS;
  const inZ = Math.abs(pos[2] - z) <= p.half[2] + BODY_RADIUS;
  const inY = pos[1] < p.y + p.half[1] && pos[1] + BODY_HEIGHT > p.y - p.half[1];
  if (!inX || !inZ || !inY) return null;
  return { dir: [0, pistonDirection(p, serverMs)], strength: PISTON_PUSH_STRENGTH, by: p.id };
}

/** Zustand einer Bröckelplatte: fest, kurz vor dem Verschwinden „warn“, dann „gone“. */
export function tileState(t: Pick<Tile, 'periodMs' | 'offsetMs' | 'duty'>, serverMs: number): TileState {
  if (!squareWave(serverMs, t.periodMs, t.offsetMs, t.duty)) return 'gone';
  const left = t.duty * t.periodMs - phaseAt(serverMs, t.periodMs, t.offsetMs) * t.periodMs;
  return left <= TILE_WARN_MS ? 'warn' : 'solid';
}
