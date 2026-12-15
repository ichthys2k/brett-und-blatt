/**
 * Organische 3D-Figurenbewegung im Tisch-Baukasten (#1477):
 * Figuren beamen sich niemals hart an eine neue Stelle, sondern hüpfen im Bogen (bei Laufspielen
 * wie Nicht ärgern! oder Rübenacker sogar Feld für Feld), gleiten sanft über das Brett oder
 * fliegen beim Setzen/Schlagen vom bzw. zum Spielrand.
 */
import type { PieceLook, Spot, Zone } from '@brett-und-blatt/engine';
import { BOARD_TOP, spotPosition, type Vec3 } from './layout';

/** `walk`: Spielfigur (Passtier) läuft in gleichmäßigem Tempo am Boden entlang und schaut in Laufrichtung (#1583). */
export type PieceMotionStyle = 'hop' | 'glide' | 'place' | 'remove' | 'walk';

export interface PieceMotionSample {
  pos: Vec3;
  tiltX: number;
  tiltZ: number;
  /** Blickrichtung um die Hochachse (nur `walk`), 0 = zur Kamera (+z). */
  yaw?: number;
  done: boolean;
}

/** Lauftempo der Spielfigur in Tischeinheiten je Sekunde. */
export const WALK_SPEED = 0.15;

const pathLength = (points: readonly Vec3[]) => points.slice(1).reduce((sum, p, i) => sum + distXZ(points[i]!, p), 0);

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const distXZ = (a: Vec3, b: Vec3) => Math.hypot(b[0] - a[0], b[2] - a[2]);
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Wählt die Bewegungsart passend zur Figur und Sprungweite (Hüpfen vs. sanftes Gleiten). */
export function chooseMotionStyle(look: PieceLook, from: Vec3, to: Vec3, waypointsCount: number): PieceMotionStyle {
  if (waypointsCount > 2) return 'hop';
  if (look.shape === 'peg' || look.shape === 'marble' || look.shape === 'knight') return 'hop';
  // Dame-Schlag (weiter Sprung über ein Feld) hüpft; kurzer Zug gleitet.
  if (look.shape === 'checker' && distXZ(from, to) > 0.085) return 'hop';
  return 'glide';
}

/**
 * Erzeugt Zwischenpunkte für schrittweises Hüpfen auf Punkt-Strecken (z. B. Nicht ärgern!
 * mit 40/54-Felder-Rundkurs oder Rübenacker-Spirale). Bei Sprüngen ins Haus/Ziel oder auf
 * Rasterbrettern bleibt es beim direkten Bogen `[fromPos, toPos]`.
 */
export function buildPieceWaypoints(
  fromSpot: Spot | undefined,
  toSpot: Spot,
  fromPos: Vec3,
  toPos: Vec3,
  zone: Zone | undefined,
  restY: number,
  /** Längster Weg Feld für Feld auf einer linearen Punktfolge (Laufen der Spielfigur: alle Felder). */
  maxSteps = 4,
): Vec3[] {
  if (!fromSpot || fromSpot.zone !== toSpot.zone || !zone || zone.kind !== 'points') {
    return [fromPos, toPos];
  }
  const n = zone.points.length;
  const fromAt = fromSpot.at;
  const toAt = toSpot.at;
  if (fromAt === toAt || fromAt < 0 || toAt < 0 || fromAt >= n || toAt >= n) {
    return [fromPos, toPos];
  }
  const stepMax = (zone.cell ?? 0.035) * 2.4;

  // Fall 1: Geschlossener Rundkurs am Anfang von `points` (z. B. Ludo: 40 oder 54 Felder,
  // gefolgt von Häusern und Zielen). Erkennt den Ring anhand gleichmäßiger Schrittweite.
  let ringLen = 0;
  for (const candidate of [40, 54]) {
    if (n > candidate && fromAt < candidate && toAt < candidate) {
      const a = zone.points[candidate - 1]!;
      const b = zone.points[0]!;
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= stepMax) {
        ringLen = candidate;
        break;
      }
    }
  }
  if (ringLen > 0) {
    const steps = (toAt - fromAt + ringLen) % ringLen;
    if (steps >= 2 && steps <= 6) {
      const pts: Vec3[] = [fromPos];
      for (let s = 1; s < steps; s++) {
        const idx = (fromAt + s) % ringLen;
        const p = spotPosition(zone, idx);
        pts.push([p[0], restY + Math.max(0, p[1] - BOARD_TOP), p[2]]);
      }
      pts.push(toPos);
      return pts;
    }
  }

  // Fall 2: Lineare Punktfolge (z. B. Rübenacker-Spirale 1..26): 2..4 Schritte vorwärts.
  const diff = toAt - fromAt;
  if (diff >= 2 && diff <= maxSteps) {
    let contiguous = true;
    const pts: Vec3[] = [fromPos];
    let prev = zone.points[fromAt]!;
    for (let idx = fromAt + 1; idx <= toAt; idx++) {
      const cur = zone.points[idx]!;
      if (Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) > stepMax) {
        contiguous = false;
        break;
      }
      if (idx < toAt) {
        const p = spotPosition(zone, idx);
        pts.push([p[0], restY + Math.max(0, p[1] - BOARD_TOP), p[2]]);
      }
      prev = cur;
    }
    if (contiguous) {
      pts.push(toPos);
      return pts;
    }
  }

  return [fromPos, toPos];
}

/** Berechnet einen natürlichen Start-/Zielpunkt am Spielrand oder bei einem passenden Vorrat. */
export function edgePointFor(pos: Vec3, zones: readonly Zone[], color?: PieceLook['color']): Vec3 {
  // Passender Vorrat derselben Farbe (z. B. Mühle-Reihe, Go-Deckel, Schale) bevorzugen.
  if (color) {
    const match = zones.find((z) => z.kind === 'supply' && z.piece.color === color);
    if (match && match.kind === 'supply') {
      return [match.at[0], BOARD_TOP + 0.035, match.at[1]];
    }
  }
  const anySupply = zones.find((z) => z.kind === 'supply');
  if (anySupply && anySupply.kind === 'supply') {
    return [anySupply.at[0], BOARD_TOP + 0.035, anySupply.at[1]];
  }
  // Sonst radial nach außen über den Brettrand hinaus.
  const r = Math.hypot(pos[0], pos[2]);
  const dirX = r > 0.01 ? pos[0] / r : 0;
  const dirZ = r > 0.01 ? pos[2] / r : 1;
  const edgeR = Math.max(0.36, r + 0.14);
  return [dirX * edgeR, BOARD_TOP + 0.035, dirZ * edgeR];
}

/** Gesamtdauer (ms) einer Figurenbewegung. */
export function motionDurationMs(waypoints: readonly Vec3[], style: PieceMotionStyle): number {
  if (style === 'walk') return clamp((pathLength(waypoints) / WALK_SPEED) * 1000, 300, 4000);
  const hops = Math.max(1, waypoints.length - 1);
  if (hops > 1) return Math.min(720, hops * 125);
  const d = distXZ(waypoints[0]!, waypoints[waypoints.length - 1]!);
  if (style === 'place' || style === 'remove') return clamp(260 + d * 420, 260, 400);
  if (style === 'hop') return clamp(260 + d * 620, 260, 480);
  return clamp(210 + d * 520, 210, 400);
}

/** Tastet Position und leichte Neigung entlang der Wegpunkte ab. */
export function samplePieceMotion(
  waypoints: readonly Vec3[],
  elapsedMs: number,
  style: PieceMotionStyle,
): PieceMotionSample {
  const last = waypoints[waypoints.length - 1]!;
  if (waypoints.length < 2) return { pos: last, tiltX: 0, tiltZ: 0, done: true };
  const totalMs = motionDurationMs(waypoints, style);
  if (elapsedMs >= totalMs) return { pos: last, tiltX: 0, tiltZ: 0, done: true };
  if (style === 'walk') return sampleWalk(waypoints, clamp(elapsedMs / totalMs, 0, 1));

  const hops = waypoints.length - 1;
  const rawProgress = clamp(elapsedMs / totalMs, 0, 1);
  const segFloat = rawProgress * hops;
  const segIdx = Math.min(hops - 1, Math.floor(segFloat));
  const localT = segFloat - segIdx;
  const a = waypoints[segIdx]!;
  const b = waypoints[segIdx + 1]!;

  const u = style === 'glide' ? easeInOutCubic(localT) : localT < 0.5 ? 2 * localT * localT : 1 - Math.pow(-2 * localT + 2, 2) / 2;
  const d = distXZ(a, b);
  const arcH =
    hops > 1
      ? 0.028
      : style === 'hop'
        ? clamp(0.03 + d * 0.24, 0.03, 0.095)
        : style === 'place' || style === 'remove'
          ? 0.05
          : 0.012;

  const x = a[0] + (b[0] - a[0]) * u;
  const z = a[2] + (b[2] - a[2]) * u;
  const baseY = a[1] + (b[1] - a[1]) * u;
  const y = baseY + Math.sin(Math.PI * localT) * arcH;

  // Leichtes Vorwärtsneigen beim Absprung, Aufrichten bei der Landung.
  const leanStrength = style === 'glide' ? 0.07 : 0.16;
  const leanWave = Math.sin(Math.PI * 2 * localT) * leanStrength;
  const nx = d > 1e-4 ? (b[0] - a[0]) / d : 0;
  const nz = d > 1e-4 ? (b[2] - a[2]) / d : 0;
  return {
    pos: [x, y, z],
    tiltX: nz * leanWave,
    tiltZ: -nx * leanWave,
    done: false,
  };
}

/** Laufen: Strecke gleichmäßig nach Weglänge, ohne Bogen; Blick entlang des aktuellen Abschnitts. */
function sampleWalk(points: readonly Vec3[], progress: number): PieceMotionSample {
  const total = pathLength(points);
  let rest = progress * total;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const d = distXZ(a, b);
    if (rest <= d || i === points.length - 1) {
      const u = d > 1e-6 ? clamp(rest / d, 0, 1) : 1;
      return { pos: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], tiltX: 0, tiltZ: 0, yaw: Math.atan2(b[0] - a[0], b[2] - a[2]), done: false };
    }
    rest -= d;
  }
  return { pos: points[points.length - 1]!, tiltX: 0, tiltZ: 0, done: false };
}

export interface BoardPieceSnapshot {
  pos: Vec3;
  look: Pick<PieceLook, 'color' | 'shape'>;
}

/**
 * Ordnet neu erschienene Brett-Figuren ohne stabile ID (z. B. Dame `dame-${feld}-...`, Mühle)
 * verschwundenen Figuren derselben Farbe & Form zu, damit sie direkt von Ort zu Ort ziehen
 * statt von außen anzufliegen (#1477). Nur wirklich geschlagene/entfernte Steine bleiben in `removedIds`.
 */
export function matchMovedPieces<T extends BoardPieceSnapshot>(
  prev: ReadonlyMap<string, T>,
  next: ReadonlyMap<string, T>,
): { movedFrom: Map<string, { fromId: string; fromPos: Vec3 }>; removedIds: Set<string> } {
  const missing: { id: string; item: T }[] = [];
  const added: { id: string; item: T }[] = [];
  for (const [id, item] of prev.entries()) {
    if (!next.has(id)) missing.push({ id, item });
  }
  for (const [id, item] of next.entries()) {
    if (!prev.has(id)) added.push({ id, item });
  }

  const movedFrom = new Map<string, { fromId: string; fromPos: Vec3 }>();
  const usedMissing = new Set<string>();

  for (const add of added) {
    let best: { id: string; item: T; dist: number } | null = null;
    for (const miss of missing) {
      if (usedMissing.has(miss.id)) continue;
      if (miss.item.look.color !== add.item.look.color || miss.item.look.shape !== add.item.look.shape) continue;
      const d = distXZ(miss.item.pos, add.item.pos);
      if (!best || d < best.dist) best = { id: miss.id, item: miss.item, dist: d };
    }
    if (best) {
      usedMissing.add(best.id);
      movedFrom.set(add.id, { fromId: best.id, fromPos: best.item.pos });
    }
  }

  const removedIds = new Set<string>();
  for (const miss of missing) {
    if (!usedMissing.has(miss.id)) removedIds.add(miss.id);
  }
  return { movedFrom, removedIds };
}
