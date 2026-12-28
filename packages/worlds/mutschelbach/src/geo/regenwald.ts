/*
 * Gelände des Regenwalds (#2392): drei Höhenstufen, Fluss- und Farnschlucht, Wege und Einschnitt, in den lokalen
 * Koordinaten des Lands (`lage.ts`). Brücken, Baumdorf und Schauer stehen in `../regenwald.ts`. Ohne three und DOM.
 */
import { valueNoise } from '../rng';
import { bogen } from './bambus';
import type { Rechteck } from './ferne';
import { AUSBEULUNG, umriss } from './umriss';

/** Begehbares Gebiet; es stößt im Westen an `FERN_GEBIET`. */
export const REGEN_GEBIET: Rechteck = { x0: 340, z0: 1900, x1: 1180, z1: 2860 };

/** So breit steigt der Waldhang ringsum zur alten Hochfläche an. */
const HANG = 100;

/** Schluchten von Norden nach Süden: Mitte in x, halbe Breite von Grund und Oberkante, Tiefe; an den Enden Rampen. */
export interface Schlucht {
  x: number;
  grund: number;
  kante: number;
  tiefe: number;
  z0: number;
  z1: number;
  rampe: number;
}

/** Die Flussschlucht führt Wasser, die Farnschlucht ist trocken. */
export const FLUSS: Schlucht = { x: 640, grund: 9, kante: 18, tiefe: 12, z0: 2010, z1: 2750, rampe: 110 };
export const FARNSCHLUCHT: Schlucht = { x: 880, grund: 6, kante: 16, tiefe: 12, z0: 2040, z1: 2720, rampe: 100 };

/** Mitten der Schluchten bei `z`: Sie schlängeln sich und laufen an ihren Brücken gerade. */
export const flussX = (z: number): number => FLUSS.x + bogen(1, z, [2420, 2600], 24);
export const farnX = (z: number): number => FARNSCHLUCHT.x + bogen(2, z, [2300], 20);

/** Höhen der drei Stufen: Talboden, mittlere Terrasse, Hochterrasse. */
export const STUFE = { tal: 10, mitte: 18, hoch: 26 } as const;

/** Wege: Der erste führt aus dem Kessel durch die Ostschlucht über zwei Brücken zum Aussichtsbaum, der zweite über die dritte Brücke zurück. */
export const URWALDWEGE: readonly (readonly (readonly [number, number])[])[] = [
  [
    [150, 2420],
    [300, 2420],
    [450, 2420],
    [560, 2420],
    [616, 2420],
    [664, 2420],
    [700, 2420],
    [750, 2400],
    [800, 2370],
    [840, 2320],
    [856, 2300],
    [904, 2300],
    [940, 2296],
    [966, 2270],
    [980, 2267.5],
  ],
  [
    [560, 2420],
    [580, 2510],
    [604, 2592],
    [616, 2600],
    [664, 2600],
    [720, 2590],
    [752, 2530],
    [752, 2460],
    [750, 2400],
  ],
];

/** Abstand zu den Wegen in Metern; weit weg nur `Infinity`. */
export function urwaldWegDistance(x: number, z: number): number {
  if (x < 100 || x > 1020 || z < 2230 || z > 2640) return Infinity;
  let best = Infinity;
  for (const weg of URWALDWEGE) {
    for (let i = 0; i + 1 < weg.length; i += 1) {
      const [ax, az] = weg[i]!;
      const [bx, bz] = weg[i + 1]!;
      const [dx, dz] = [bx - ax, bz - az];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
    }
  }
  return best;
}

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Um Schluchten und Bauten bleibt der Boden genau eben (0), sonst wellt er sich (1). */
function unruhe(x: number, z: number): number {
  const schlucht = Math.min(Math.abs(x - flussX(z)), Math.abs(x - farnX(z)));
  const dorf = Math.hypot(x - 715, z - 2488);
  const baum = Math.hypot(x - 1000, z - 2268);
  return smooth(34, 60, schlucht) * smooth(40, 60, dorf) * smooth(30, 50, baum);
}

function einschnitt(s: Schlucht, mitte: number, x: number, z: number): number {
  const von = Math.abs(x - mitte);
  if (von >= s.kante) return 0;
  const lang = smooth(s.z0, s.z0 + s.rampe, z) * (1 - smooth(s.z1 - s.rampe, s.z1, z));
  return s.tiefe * lang * Math.min(1, (s.kante - von) / (s.kante - s.grund));
}

/** Das Becken: drei Stufen mit geschwungenen Kanten, darin beide Schluchten. */
function becken(seed: number, x: number, z: number): number {
  const u = unruhe(x, z);
  // Die Stufenkanten schwingen weit aus; an Wegen, Schluchten, Bauten und auf der Tigerlichtung bleiben sie nah an ihrer Linie.
  const ruhe = u * smooth(6, 30, urwaldWegDistance(x, z)) * smooth(30, 70, Math.hypot(x - 760, z - 2680));
  const w = x + (valueNoise(seed + 81, x, z, 90) - 0.5) * 24 * u + (valueNoise(seed + 83, x, z, 150) - 0.5) * 100 * ruhe;
  let y: number = STUFE.tal + (STUFE.mitte - STUFE.tal) * smooth(780, 830, w) + (STUFE.hoch - STUFE.mitte) * smooth(930, 972, w);
  y += (valueNoise(seed + 82, x, z, 28) - 0.5) * 1.2 * u;
  return y - einschnitt(FLUSS, flussX(z), x, z) - einschnitt(FARNSCHLUCHT, farnX(z), x, z);
}

/** Höhe mit dem Regenwald aus der Höhe `h` davor. */
export function urwaldHoehe(seed: number, x: number, z: number, h: number): number {
  if (x <= REGEN_GEBIET.x0 - AUSBEULUNG) return h;
  const g = REGEN_GEBIET;
  let y = h;
  const innen = umriss(seed, g, x, z);
  if (innen > 0) y += (becken(seed, x, z) - y) * smooth(0, HANG, innen);
  // Ostschlucht: Aus dem Kessel führt ein Einschnitt durch den Hang; er trägt nur ab, nie auf.
  if (x < 520 && z > 2340 && z < 2500) {
    const boden = 9 + Math.min(1, Math.max(0, (x - 200) / 250));
    y = Math.min(y, boden + 1.5 * Math.max(0, Math.abs(z - 2420) - 6));
  }
  return y;
}
