import { Quaternion, Vector3 } from 'three';

/*
 * Flugbahn eines Wurfs (#811): Der Würfel fliegt vom Tischrand herein, überschlägt sich, springt zweimal auf und
 * kommt genau in der vorher berechneten Lage zur Ruhe. Das Ergebnis steht vorher fest (Zufall aus crypto), die
 * Bewegung ist nur Darstellung.
 */

export interface DieThrow {
  from: Vector3;
  to: Vector3;
  /** Höhe des Mittelpunkts in Ruhelage. */
  restY: number;
  /** Radius der umschließenden Kugel (Höhe in der Luft, damit nichts im Tisch versinkt). */
  radius: number;
  finalQ: Quaternion;
  spinAxis: Vector3;
  /** Umdrehungen bis zur Ruhe. */
  spinTurns: number;
  delayMs: number;
  durationMs: number;
}

export const THROW_MS = 1100;

/** Sprunghöhe (in Vielfachen von `drop`) über dem Tisch für Fortschritt `u` (0 … 1): Fall, zwei Sprünge, Ruhe. */
export function bounce(u: number): number {
  const arcs: [number, number, number][] = [
    // Beginn, Ende, Höhe des Bogens (der erste ist ein halber Bogen: Fall von oben).
    [0, 0.42, 1],
    [0.42, 0.7, 0.32],
    [0.7, 0.86, 0.09],
  ];
  if (u <= 0) return 1;
  for (const [a, b, h] of arcs) {
    if (u >= b) continue;
    const t = (u - a) / (b - a);
    if (a === 0) return h * (1 - t * t);
    return h * 4 * t * (1 - t);
  }
  return 0;
}

const SPIN = new Quaternion();

const easeOut =(t: number) => 1 - Math.pow(1 - t, 3);

/** Lage zum Zeitpunkt `ms` seit Wurfbeginn. */
export function poseAt(th: DieThrow, ms: number, out = { position: new Vector3(), quaternion: new Quaternion() }) {
  const u = Math.max(0, Math.min(1, (ms - th.delayMs) / th.durationMs));
  const drop = 2.6;
  out.position.lerpVectors(th.from, th.to, easeOut(Math.min(1, u / 0.86)));
  // In der Luft zählt der Kugelradius, am Ende die Ruhehöhe; der Übergang geschieht während der kleinen Sprünge.
  const settle = Math.min(1, Math.max(0, (u - 0.42) / 0.5));
  out.position.y = th.radius + (th.restY - th.radius) * settle + bounce(u) * drop;
  const spin = th.spinTurns * 2 * Math.PI * Math.pow(1 - u, 2.2);
  // final · Drehung(spin): am Ende (spin = 0) genau die Endlage.
  out.quaternion.copy(th.finalQ).multiply(SPIN.setFromAxisAngle(th.spinAxis, spin));
  return out;
}

export function throwDone(th: DieThrow, ms: number): boolean {
  return ms >= th.delayMs + th.durationMs;
}

/**
 * Plätze für `n` Würfel auf dem Tisch (Mittelpunkte in X/Z), in Reihen mit leichtem Versatz.
 * `jitter` liefert Zahlen in [0, 1) für die Unordnung.
 */
export function layoutDice(n: number, aspect: number, jitter: () => number = () => 0.5): { spots: Vector3[]; width: number; depth: number } {
  const gap = 2.05;
  const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * Math.max(0.6, aspect) * 1.1)), 6));
  const rows = Math.ceil(n / cols);
  const spots: Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols);
    const inRow = r === rows - 1 ? n - r * cols : cols;
    const c = i - r * cols;
    const x = (c - (inRow - 1) / 2) * gap + (jitter() - 0.5) * 0.35;
    const z = (r - (rows - 1) / 2) * gap + (jitter() - 0.5) * 0.35;
    spots.push(new Vector3(x, 0, z));
  }
  return { spots, width: cols * gap, depth: rows * gap };
}
