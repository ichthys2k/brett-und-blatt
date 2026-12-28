/*
 * Die Ankunft des gerufenen Drachen, wie ein Raumschiff, das man herbeiruft: Er jagt von hinten dicht über den Kopf,
 * zieht vor einem hoch, dreht eine Runde, setzt mit ausgebreiteten Flügeln auf, brüllt, und die Figur springt in den
 * Sattel. Wer in der Luft ruft, wird im Flug aufgefangen. Reine Rechnung; die Bühne zeigt nur, was hier herauskommt.
 */
import type { Umgebung } from './flug';

export type Punkt = [number, number, number];

export interface Ankunft {
  t: number;
  /** In der Luft gerufen: auffangen statt landen. */
  luft: boolean;
  /** Wo die Figur beim Rufen stand, und wohin sie schaute. */
  start: Punkt;
  yaw: number;
  /** Wo der Drache aufsetzt; gesucht wird im ersten Schritt. */
  ziel: Punkt;
  gesucht: boolean;
  /** Schon gemeldete Augenblicke. */
  gemeldet: number;
}

export interface AnkunftLage {
  x: number;
  y: number;
  z: number;
  yaw: number;
  neigung: number;
  rolle: number;
  luft: boolean;
  tempo: number;
  wirbel: number;
  schlag: number;
}

export type Augenblick = 'vorbei' | 'aufgesetzt' | 'bruellen' | 'aufsteigen';

/** Ankunft am Boden: Anflug bis zum Aufsetzen, dann Brüllen und Aufsteigen. */
export const LANDUNG = 4.6;
export const BRUELLEN = 4.75;
export const SPRUNG_AB = 5.1;
export const DAUER = 5.8;
/** Auffangen in der Luft. */
export const DAUER_LUFT = 1.8;
/** Sattelhöhe über den Füßen des Drachen. */
const SATTEL = 1.6;

/** Stützpunkte [Zeit, rechts, hoch, vor] um den Landeplatz, gesehen von der rufenden Figur. */
const BAHN: readonly (readonly [number, number, number, number])[] = [
  [0, 34, 46, -130],
  [1.15, 3, 7, -10],
  [1.8, -7, 12, 24],
  [2.5, -15, 19, 34],
  [3.15, 5, 20, 38],
  [3.8, 7, 11, 22],
  [LANDUNG, 0, 0, 0],
];
const FANG: readonly (readonly [number, number, number, number])[] = [
  [0, 6, -30, -70],
  [1.0, 2, -9, -22],
  [DAUER_LUFT, 0, -1.2, 0],
];

export const dauer = (a: Ankunft): number => (a.luft ? DAUER_LUFT : DAUER);
export const fertig = (a: Ankunft): boolean => a.t >= dauer(a);

const klemm = (n: number, a: number, b: number): number => Math.max(a, Math.min(b, n));
const weich = (n: number): number => {
  const k = klemm(n, 0, 1);
  return k * k * (3 - 2 * k);
};
const winkel = (n: number): number => Math.atan2(Math.sin(n), Math.cos(n));

/** Glatte Kurve durch die Stützpunkte (Catmull-Rom mit ungleichen Zeiten), am Ende auslaufend. */
function auf(bahn: typeof BAHN, t: number): Punkt {
  const n = bahn.length;
  let i = 0;
  while (i < n - 2 && t > bahn[i + 1]![0]) i += 1;
  const p1 = bahn[i]!;
  const p2 = bahn[i + 1]!;
  const lang = p2[0] - p1[0];
  const u = klemm((t - p1[0]) / lang, 0, 1);
  const out: Punkt = [0, 0, 0];
  for (let a = 0; a < 3; a += 1) {
    const steig = (k: number): number => {
      if (k === n - 1) return 0;
      const vor = bahn[Math.max(0, k - 1)]!;
      const nach = bahn[k + 1]!;
      return (nach[a + 1]! - vor[a + 1]!) / (nach[0] - vor[0]);
    };
    const [m1, m2] = [steig(i) * lang, steig(i + 1) * lang];
    out[a] = (2 * u ** 3 - 3 * u ** 2 + 1) * p1[a + 1]! + (u ** 3 - 2 * u ** 2 + u) * m1 + (-2 * u ** 3 + 3 * u ** 2) * p2[a + 1]! + (u ** 3 - u ** 2) * m2;
  }
  return out;
}

function ort(a: Ankunft, u: Umgebung, t: number): Punkt {
  const [rechts, hoch, vor] = auf(a.luft ? FANG : BAHN, t);
  // Vorwärts ist (sin, cos); rechts davon liegt (−cos, sin), denn +x ist links.
  const [s, c] = [Math.sin(a.yaw), Math.cos(a.yaw)];
  const x = a.ziel[0] + s * vor - c * rechts;
  const z = a.ziel[2] + c * vor + s * rechts;
  let y = a.ziel[1] + hoch;
  // Nie durch den Berg: erst kurz vor dem Aufsetzen darf er ganz herunter.
  if (!a.luft) y = Math.max(y, u.unter(x, z) + 5 * weich((LANDUNG - t) / 0.9));
  return [x, y, z];
}

/** Lage des Drachen zur Zeit `a.t`. */
export function ankunftLage(a: Ankunft, u: Umgebung): AnkunftLage {
  const ende = a.luft ? DAUER_LUFT : LANDUNG;
  const t = Math.min(a.t, ende);
  const [x, y, z] = ort(a, u, t);
  const h = 0.05;
  const t0 = Math.max(0, Math.min(t, ende - 0.12) - h);
  const [p0, p1, p2] = [ort(a, u, t0), ort(a, u, t0 + h), ort(a, u, t0 + 2 * h)];
  const [vx, vy, vz] = [(p2[0] - p0[0]) / (2 * h), (p2[1] - p0[1]) / (2 * h), (p2[2] - p0[2]) / (2 * h)];
  const kurs = Math.atan2(vx, vz);
  const dreh = winkel(Math.atan2(p2[0] - p1[0], p2[2] - p1[2]) - Math.atan2(p1[0] - p0[0], p1[2] - p0[2])) / h;
  const tempo = Math.hypot(vx, vy, vz);
  if (a.luft) return { x, y, z, yaw: kurs, neigung: klemm(Math.atan2(vy, Math.hypot(vx, vz)), -0.6, 0.9), rolle: 0, luft: true, tempo: Math.max(24, tempo), wirbel: 0, schlag: a.t > 1.1 ? 0.2 : 2 };
  if (a.t < LANDUNG) {
    // Zum Aufsetzen stellt er sich auf und bremst mit weit schlagenden Flügeln.
    const bremst = weich((a.t - (LANDUNG - 1)) / 0.6);
    const neigung = klemm(Math.atan2(vy, Math.hypot(vx, vz)), -0.7, 0.7) * (1 - bremst) + 0.55 * bremst * weich((LANDUNG - a.t) / 0.35);
    return { x, y, z, yaw: kurs, neigung, rolle: klemm(-dreh * 0.5, -0.9, 0.9) * (1 - bremst), luft: true, tempo: tempo * (1 - bremst), wirbel: a.t > 2.2 && a.t < 2.9 ? 1 - (a.t - 2.2) / 0.7 : 0, schlag: bremst > 0 ? 0.3 : 2 };
  }
  // Am Boden dreht er sich in die Richtung, in die es losgehen soll, und brüllt.
  const landeKurs = ankunftKurs(a, u);
  const gedreht = landeKurs + winkel(a.yaw - landeKurs) * weich((a.t - BRUELLEN - 0.25) / 0.7);
  const schlag = a.t >= BRUELLEN && a.t < BRUELLEN + 0.7 ? a.t - BRUELLEN : 10;
  return { x: a.ziel[0], y: a.ziel[1], z: a.ziel[2], yaw: gedreht, neigung: 0, rolle: 0, luft: false, tempo: 0, wirbel: 0, schlag };
}

/** Richtung, aus der er aufsetzt. */
function ankunftKurs(a: Ankunft, u: Umgebung): number {
  const [p, q] = [ort(a, u, LANDUNG - 0.2), ort(a, u, LANDUNG - 0.1)];
  return Math.atan2(q[0] - p[0], q[2] - p[2]);
}

/** Wo die Figur gerade ist: Sie wartet und springt am Ende im Bogen in den Sattel. */
export function figurOrt(a: Ankunft): Punkt {
  if (a.luft) return a.start;
  const k = klemm((a.t - SPRUNG_AB) / (DAUER - SPRUNG_AB), 0, 1);
  if (k <= 0) return a.start;
  const w = weich(k);
  return [a.start[0] + (a.ziel[0] - a.start[0]) * w, a.start[1] + (a.ziel[1] + SATTEL - a.start[1]) * w + Math.sin(Math.PI * k) * 2.2, a.start[2] + (a.ziel[2] - a.start[2]) * w];
}

export const neueAnkunft = (x: number, y: number, z: number, yaw: number, luft: boolean): Ankunft => ({ t: 0, luft, start: [x, y, z], yaw, ziel: [x, y, z], gesucht: false, gemeldet: 0 });

/** Sucht den Landeplatz vor der Figur: frei, trocken und nicht viel höher oder tiefer. */
function landeplatz(a: Ankunft, u: Umgebung): Punkt {
  const [x, y, z] = a.start;
  const yaw = a.yaw;
  if (!a.luft) {
    for (const weit of [7, 5, 9]) {
      for (const dreh of [0, 0.6, -0.6, 1.3, -1.3, 2.2, -2.2, Math.PI]) {
        const [zx, zz] = [x + Math.sin(yaw + dreh) * weit, z + Math.cos(yaw + dreh) * weit];
        const zy = u.boden(zx, zz);
        if (u.frei(zx, zz) && Math.abs(zy - y) < 2.5) {
          return [zx, zy, zz];
        }
      }
    }
  }
  return a.start;
}

const AUGENBLICKE: readonly (readonly [number, Augenblick])[] = [
  [1.15, 'vorbei'],
  [LANDUNG, 'aufgesetzt'],
  [BRUELLEN, 'bruellen'],
  [SPRUNG_AB, 'aufsteigen'],
];

/** Lässt `dt` Sekunden vergehen und meldet, was dabei passiert ist. */
export function ankunftSchritt(a: Ankunft, u: Umgebung, dt: number): Augenblick[] {
  if (!a.gesucht) {
    a.ziel = landeplatz(a, u);
    a.gesucht = true;
  }
  a.t += dt;
  const aus: Augenblick[] = [];
  if (a.luft) return aus;
  while (a.gemeldet < AUGENBLICKE.length && a.t >= AUGENBLICKE[a.gemeldet]![0]) aus.push(AUGENBLICKE[a.gemeldet++]![1]);
  return aus;
}
