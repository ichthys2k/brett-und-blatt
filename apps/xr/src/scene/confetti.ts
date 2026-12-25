/** Flugbahnen des Konfettis (Siegerehrung): fester Ablauf ohne Zufall, Test `tests/xr-rundenende.test.ts`. */

export const CONFETTI_COUNT = 220;
/** So lange regnet es (Sekunden). */
export const CONFETTI_SECONDS = 7;
export const CONFETTI_COLORS = ['#e6b450', '#a32a1c', '#2f7d4a', '#3b6fc4', '#f6ead2', '#c4559b'] as const;

export interface Flake {
  x: number;
  y: number;
  z: number;
  fall: number;
  sway: number;
  spin: number;
  phase: number;
}

/** Gleichverteilte Zahl zwischen 0 und 1 aus der Nummer. */
const hash = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Ausgangslage je Schnipsel, über der Tischmitte im Umkreis von `radius`. */
export function flakes(count = CONFETTI_COUNT, radius = 0.9): Flake[] {
  return Array.from({ length: count }, (_, i) => {
    const a = hash(i) * Math.PI * 2;
    const r = Math.sqrt(hash(i + 1000)) * radius;
    return { x: Math.cos(a) * r, y: 0.75 + hash(i + 2000) * 1.1, z: Math.sin(a) * r, fall: 0.22 + hash(i + 3000) * 0.2, sway: 0.03 + hash(i + 4000) * 0.06, spin: 2 + hash(i + 5000) * 5, phase: hash(i + 6000) * Math.PI * 2 };
  });
}

/** Ort eines Schnipsels nach `t` Sekunden, relativ zur Tischplatte; unten bleibt er liegen. */
export function flakeAt(f: Flake, t: number): [number, number, number] {
  const y = Math.max(0.01, f.y - f.fall * t);
  const moving = y > 0.01 ? 1 : 0;
  return [f.x + Math.sin(t * 2 + f.phase) * f.sway * moving, y, f.z + Math.cos(t * 1.7 + f.phase) * f.sway * moving];
}
