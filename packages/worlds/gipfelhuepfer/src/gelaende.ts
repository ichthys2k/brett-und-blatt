/*
 * Spiralberg des Gipfelsturms: Ein Weg windet sich um einen Berg nach oben, innen eine Felswand, außen der Hang zur Windung
 * darunter. Figur, Kugeln und Bild nutzen dieselben Dreiecke. Gerechnet wird nur mit + − · ÷ und `turnSin`; alle Punkte sind auf
 * 1/1024 m gerundet, damit Kugelwege auf jedem Gerät Zahl für Zahl gleich sind. Rein, ohne three, React oder Rapier.
 */
import { turnCos, turnSin, type RollMesh } from '@brett-und-blatt/physik3d/roll';
import type { Vec3 } from '@brett-und-blatt/welt3d/light';

export interface SpiralSpec {
  center: Vec3;
  /** Außenradius des Wegs am Anfang und Abstand zweier Windungen (m). */
  r0: number;
  width: number;
  /** Höhengewinn je Windung und Zahl der Windungen. */
  pitch: number;
  turns: number;
  /** Anteil der Windungsbreite, den der Weg einnimmt; der Rest ist Felswand. */
  path: number;
}

/** Stützstellen je Windung. */
const STEPS = 72;
const grid = (v: number): number => Math.round(v * 1024) / 1024;

/** Punkt am Berg: `t` in Windungen ab Start, `f` von 0 (Außenkante des Wegs) bis 1 (Oberkante der Felswand). */
export function spiralPoint(s: SpiralSpec, t: number, f: number): Vec3 {
  const r = s.r0 - s.width * (t + f);
  const base = s.pitch * t;
  const top = Math.min(s.pitch * (t + 1), s.pitch * s.turns);
  const h = f <= s.path ? base : base + ((top - base) * (f - s.path)) / (1 - s.path);
  return [grid(s.center[0] + r * turnCos(t)), grid(s.center[1] + h), grid(s.center[2] + r * turnSin(t))];
}

/** Mitte des Wegs bei `t`; `side` verschiebt nach außen (−1) oder innen (+1), jeweils bis zur Kante. */
export function pathPoint(s: SpiralSpec, t: number, side = 0): Vec3 {
  return spiralPoint(s, t, (s.path * (1 + side)) / 2);
}

export interface SpiralMesh {
  vertices: Float32Array;
  indices: Uint32Array;
}

const cache = new WeakMap<SpiralSpec, SpiralMesh>();

export function buildSpiral(s: SpiralSpec): SpiralMesh {
  const known = cache.get(s);
  if (known) return known;
  const vertices: number[] = [];
  const indices: number[] = [];
  const push = (p: Vec3): number => vertices.push(...p) / 3 - 1;
  const n = Math.round(s.turns * STEPS);
  const rows = [0, s.path / 2, s.path, (1 + s.path) / 2, 1];
  const strip = (a: number[], b: number[]) => {
    for (let k = 0; k + 1 < a.length; k += 1) indices.push(a[k]!, a[k + 1]!, b[k + 1]!, a[k]!, b[k + 1]!, b[k]!);
  };
  const cols: number[][] = [];
  for (let i = 0; i <= n; i += 1) cols.push(rows.map((f) => push(spiralPoint(s, i / STEPS, f))));
  for (let i = 0; i < n; i += 1) strip(cols[i]!, cols[i + 1]!);
  // Fuß des Bergs: Unter der ersten Windung läuft der Hang ebenso steil auf die Wiese aus.
  const slope = (s.width * (1 - s.path)) / s.pitch;
  const foot = Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS;
    const r = s.r0 - s.width * t + slope * s.pitch * t;
    return push([grid(s.center[0] + r * turnCos(t)), s.center[1], grid(s.center[2] + r * turnSin(t))]);
  });
  for (let i = 0; i < STEPS; i += 1) strip([foot[i]!, cols[i]![0]!], [foot[i + 1]!, cols[i + 1]![0]!]);
  // Gipfelplatte: Fächer um die Mitte bis zur Innenkante der letzten Windung.
  const middle = push([s.center[0], grid(s.center[1] + s.pitch * s.turns), s.center[2]]);
  for (let i = n - STEPS; i < n; i += 1) indices.push(cols[i]![4]!, middle, cols[i + 1]![4]!);
  const mesh = { vertices: Float32Array.from(vertices), indices: Uint32Array.from(indices) };
  cache.set(s, mesh);
  return mesh;
}

/** Dieselben Dreiecke für die Kugelphysik, ergänzt um eine Wiese um den Berg. */
export function spiralRollMesh(s: SpiralSpec, meadow: number): RollMesh {
  const { vertices, indices } = buildSpiral(s);
  const points: number[] = [];
  const material: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    for (let k = 0; k < 3; k += 1) for (let c = 0; c < 3; c += 1) points.push(vertices[indices[i + k]! * 3 + c]!);
    material.push(0);
  }
  const [x, y, z] = s.center;
  const w = meadow;
  points.push(x - w, y, z - w, x - w, y, z + w, x + w, y, z + w, x - w, y, z - w, x + w, y, z + w, x + w, y, z - w);
  material.push(1, 1);
  return { points, material };
}
