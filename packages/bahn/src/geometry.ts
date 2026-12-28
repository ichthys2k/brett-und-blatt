/**
 * Verlauf einer Strecke aus Geraden und Kreisbogen. Gerechnet wird nur mit Grundrechenarten und Wurzel, ohne Winkelfunktionen:
 * Die sind nicht auf jedem Gerät bis zur letzten Stelle gleich. Ein Bogen entsteht durch fortgesetztes Halbieren.
 */
import type { Cm } from '@brett-und-blatt/gelaende';
import { TRACK_RULES } from './rules';
import { MAX_TRACK_CM, type LegBuild, type Track } from './track';

/** Stützpunkt des Verlaufs, höchstens 2 m vom nächsten entfernt. */
export interface Sample {
  x: number;
  z: number;
  /** Strecke ab dem Anfang in Zentimetern. */
  s: number;
  /** Höhe des Gleises. */
  y: Cm;
  /** Abschnitt (0 = vom ersten zum zweiten Punkt). */
  leg: number;
}

export interface Leg {
  from: number;
  to: number;
  length: number;
  rise: Cm;
  /** Steigung in Promille, gerundet, immer positiv. */
  grade: number;
  build: LegBuild;
  rack: boolean;
}

export type GeometryIssue =
  | { kind: 'too-few' }
  | { kind: 'too-long' }
  /** Abschnitt ab Punkt `point` kürzer als 4 m. */
  | { kind: 'too-close'; point: number }
  /** Knick ohne Halbmesser oder enger als erlaubt. */
  | { kind: 'radius'; point: number; min: number }
  /** Knickt mehr als 150°, also fast zurück. */
  | { kind: 'turn'; point: number }
  /** Die Bogen passen nicht zwischen die Punkte. */
  | { kind: 'fit'; point: number };

export interface Alignment {
  samples: Sample[];
  legs: Leg[];
  length: number;
}

export const SAMPLE_CM = 200;
export const MIN_LEG_CM = 400;
/** Bis zu diesem Knick (etwa 5°) darf der Halbmesser fehlen: cos 5° ≈ 0,99619. */
const KINK_COS = 0.9962;
/** cos 150° */
const TURN_COS = -0.866;

interface V { x: number; z: number }
const len = (v: V): number => Math.sqrt(v.x * v.x + v.z * v.z);
const sub = (a: V, b: V): V => ({ x: a.x - b.x, z: a.z - b.z });
const along = (p: V, u: V, d: number): V => ({ x: p.x + u.x * d, z: p.z + u.z * d });

/** Teilt den Bogen von `a` nach `b` (Zeiger vom Mittelpunkt) und hängt die Punkte ohne den ersten an. */
function arc(center: V, radius: number, a: V, b: V, out: V[]): void {
  if (len(sub(a, b)) <= SAMPLE_CM) {
    out.push({ x: center.x + b.x, z: center.z + b.z });
    return;
  }
  const m = halve(a, b, radius);
  arc(center, radius, a, m, out);
  arc(center, radius, m, b, out);
}
function halve(a: V, b: V, radius: number): V {
  const sum = { x: a.x + b.x, z: a.z + b.z };
  const n = len(sum);
  return { x: (sum.x / n) * radius, z: (sum.z / n) * radius };
}

function line(a: V, b: V, out: V[]): void {
  const n = Math.ceil(len(sub(b, a)) / SAMPLE_CM);
  for (let i = 1; i <= n; i++) out.push({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n });
}

interface Corner {
  tangent: number;
  radius: number;
  turn: number;
}

/** Verlauf der Strecke, oder warum es keinen gibt. */
export function alignment(track: Track): { ok: true; value: Alignment } | { ok: false; issues: GeometryIssue[] } {
  const p = track.points;
  const rules = TRACK_RULES[track.kind];
  const issues: GeometryIssue[] = [];
  if (p.length < 2) return { ok: false, issues: [{ kind: 'too-few' }] };

  const dirs: V[] = [];
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i + 1 < p.length; i++) {
    const d = sub(p[i + 1]!, p[i]!);
    const l = len(d);
    if (l < MIN_LEG_CM) issues.push({ kind: 'too-close', point: i });
    total += l;
    lengths.push(l);
    dirs.push(l > 0 ? { x: d.x / l, z: d.z / l } : { x: 1, z: 0 });
  }
  if (total > MAX_TRACK_CM) issues.push({ kind: 'too-long' });
  if (issues.length) return { ok: false, issues };

  const corners: Corner[] = p.map(() => ({ tangent: 0, radius: 0, turn: 0 }));
  for (let i = 1; i + 1 < p.length; i++) {
    const u = dirs[i - 1]!;
    const v = dirs[i]!;
    const dot = u.x * v.x + u.z * v.z;
    const cross = u.x * v.z - u.z * v.x;
    if (dot < TURN_COS) { issues.push({ kind: 'turn', point: i }); continue; }
    const radius = p[i]!.radius;
    if (radius === undefined) {
      if (dot < KINK_COS) issues.push({ kind: 'radius', point: i, min: rules.radius });
      continue;
    }
    if (radius < rules.radius) { issues.push({ kind: 'radius', point: i, min: rules.radius }); continue; }
    if (cross === 0) continue;
    // Tangentenlänge = R · tan(θ/2) = R · sin θ / (1 + cos θ)
    corners[i] = { tangent: (radius * Math.abs(cross)) / (1 + dot), radius, turn: cross > 0 ? 1 : -1 };
  }
  const crowded = new Set<number>();
  for (let i = 0; i + 1 < p.length; i++) {
    if (corners[i]!.tangent + corners[i + 1]!.tangent > lengths[i]! + 0.5) crowded.add(corners[i]!.tangent > corners[i + 1]!.tangent ? i : i + 1);
  }
  for (const point of crowded) issues.push({ kind: 'fit', point });
  if (issues.length) return { ok: false, issues };

  const path: V[] = [{ x: p[0]!.x, z: p[0]!.z }];
  /** Nummer des Stützpunkts, an dem die Höhe von Punkt `i` gilt. */
  const marks = [0];
  let from: V = path[0]!;
  for (let i = 1; i < p.length; i++) {
    const c = corners[i]!;
    const u = dirs[i - 1]!;
    if (c.turn === 0) {
      line(from, p[i]!, path);
      from = p[i]!;
      marks.push(path.length - 1);
      continue;
    }
    const v = dirs[i]!;
    const start = along(p[i]!, u, -c.tangent);
    const end = along(p[i]!, v, c.tangent);
    if (len(sub(start, from)) > 0.5) line(from, start, path);
    const center = { x: start.x - u.z * c.turn * c.radius, z: start.z + u.x * c.turn * c.radius };
    const a = sub(start, center);
    const b = sub(end, center);
    const mid = halve(a, b, c.radius);
    arc(center, c.radius, a, mid, path);
    marks.push(path.length - 1);
    arc(center, c.radius, mid, b, path);
    from = end;
  }

  // Strecke in ganzen Zentimetern aufaddieren, dann die Höhen zwischen den Marken gleichmäßig verteilen.
  // Gerundet wird nur die laufende Summe: Stückweises Runden verfälschte Länge und Steigung.
  const s = [0];
  let run = 0;
  for (let k = 1; k < path.length; k++) {
    run += len(sub(path[k]!, path[k - 1]!));
    s.push(Math.round(run));
  }
  const samples: Sample[] = [];
  const legs: Leg[] = [];
  for (let leg = 0; leg + 1 < p.length; leg++) {
    const a = marks[leg]!;
    const b = marks[leg + 1]!;
    const length = s[b]! - s[a]!;
    const rise = p[leg + 1]!.y - p[leg]!.y;
    legs.push({
      from: s[a]!, to: s[b]!, length, rise, grade: length > 0 ? Math.round((Math.abs(rise) * 1000) / length) : 0,
      build: p[leg]!.build ?? 'earth', rack: track.kind === 'rail' && p[leg]!.rack === true,
    });
    for (let k = leg === 0 ? a : a + 1; k <= b; k++) {
      const y = p[leg]!.y + (length > 0 ? Math.round((rise * (s[k]! - s[a]!)) / length) : 0);
      samples.push({ x: Math.round(path[k]!.x) + 0, z: Math.round(path[k]!.z) + 0, s: s[k]!, y, leg });
    }
  }
  return { ok: true, value: { samples, legs, length: s[s.length - 1]! } };
}
