/*
 * Die Ankunft des gerufenen Drachen, wie ein Raumschiff, das man herbeiruft: Er jagt von hinten dicht über den Kopf,
 * zieht vor einem hoch, dreht eine Runde, setzt mit ausgebreiteten Flügeln auf, brüllt, legt den Schwanz auf den
 * Boden, und die Figur läuft darüber in den Sattel. Beim Absteigen fliegt er wieder davon. Wer in der Luft ruft, wird im Flug aufgefangen. Reine Rechnung; die Bühne zeigt nur, was hier herauskommt.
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
  /** Wie weit der Schwanz als Aufstieg am Boden liegt (0 … 1). */
  schweifAb?: number;
}

export type Augenblick = 'vorbei' | 'aufgesetzt' | 'bruellen' | 'aufsteigen';

/** Ankunft am Boden: Anflug bis zum Aufsetzen, Brüllen, Schwanz ablegen, hinauflaufen, hinsetzen. */
export const LANDUNG = 4.6;
export const BRUELLEN = 4.75;
export const AUFSTIEG_AB = 5.7;
export const SITZT_AB = 7.9;
export const DAUER = 8.2;
/** Auffangen in der Luft. */
export const DAUER_LUFT = 1.8;
/** Der Weg über den Schwanz in den Sattel, im Maß des Drachen: [vor, hoch] ab seinen Füßen (passt zu `AUFSTIEG_GELENKE`). */
const AUFSTIEG: readonly (readonly [number, number])[] = [
  [-5.9, 0.15],
  [-4.4, 0.35],
  [-3.7, 0.55],
  [-3.1, 0.9],
  [-2.5, 1.3],
  [-1.9, 1.7],
  [-1.3, 1.98],
  [-0.6, 2.12],
  // Über die Sattellehne.
  [-0.24, 2.45],
  [0.25, 2.11],
];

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
  // Am Boden brüllt er und dreht sich so, dass sein Schwanz zur Figur zeigt; dann legt er ihn ab.
  const landeKurs = ankunftKurs(a, u);
  const gedreht = landeKurs + winkel(aufsitzKurs(a) - landeKurs) * weich((a.t - BRUELLEN - 0.25) / 0.7);
  const schlag = a.t >= BRUELLEN && a.t < BRUELLEN + 0.7 ? a.t - BRUELLEN : 10;
  return { x: a.ziel[0], y: a.ziel[1], z: a.ziel[2], yaw: gedreht, neigung: 0, rolle: 0, luft: false, tempo: 0, wirbel: 0, schlag, schweifAb: weich((a.t - BRUELLEN - 0.25) / 0.65) };
}

/** Wohin der Drache beim Aufsteigen schaut und losfliegt: von der rufenden Figur weg. */
export function aufsitzKurs(a: Ankunft): number {
  const [dx, dz] = [a.ziel[0] - a.start[0], a.ziel[2] - a.start[2]];
  return a.luft || Math.hypot(dx, dz) < 0.5 ? a.yaw : Math.atan2(dx, dz);
}

/** Richtung, aus der er aufsetzt. */
function ankunftKurs(a: Ankunft, u: Umgebung): number {
  const [p, q] = [ort(a, u, LANDUNG - 0.2), ort(a, u, LANDUNG - 0.1)];
  return Math.atan2(q[0] - p[0], q[2] - p[2]);
}

/** Wo die Figur gerade ist, wohin sie schaut und was sie tut. */
export interface Gang {
  pos: Punkt;
  yaw: number;
  tut: 'wartet' | 'laeuft' | 'sitzt';
}

/** Sie wartet, läuft dann zur Schwanzspitze und über den Rücken in den Sattel. */
export function figurGang(a: Ankunft): Gang {
  if (a.luft || a.t < AUFSTIEG_AB) return { pos: a.start, yaw: a.yaw, tut: 'wartet' };
  const kurs = aufsitzKurs(a);
  const [s, c] = [Math.sin(kurs), Math.cos(kurs)];
  const weg: Punkt[] = [a.start, ...AUFSTIEG.map(([vor, hoch]): Punkt => [a.ziel[0] + s * vor, a.ziel[1] + hoch, a.ziel[2] + c * vor])];
  const sitzt = a.t >= SITZT_AB;
  if (sitzt) return { pos: weg[weg.length - 1]!, yaw: kurs, tut: 'sitzt' };
  const laengen = weg.slice(1).map((p, i) => Math.hypot(p[0] - weg[i]![0], p[1] - weg[i]![1], p[2] - weg[i]![2]));
  let rest = klemm((a.t - AUFSTIEG_AB) / (SITZT_AB - AUFSTIEG_AB), 0, 1) * laengen.reduce((n, l) => n + l, 0);
  let i = 0;
  while (i < laengen.length - 1 && rest > laengen[i]!) rest -= laengen[i++]!;
  const [p, q] = [weg[i]!, weg[i + 1]!];
  const k = laengen[i]! > 0 ? Math.min(1, rest / laengen[i]!) : 1;
  const [dx, dz] = [q[0] - p[0], q[2] - p[2]];
  return {
    pos: [p[0] + dx * k, p[1] + (q[1] - p[1]) * k, p[2] + dz * k],
    yaw: Math.hypot(dx, dz) > 0.05 ? Math.atan2(dx, dz) : kurs,
    tut: 'laeuft',
  };
}

export const figurOrt = (a: Ankunft): Punkt => figurGang(a).pos;

/** So lange ist der Drache nach dem Absteigen noch zu sehen. */
export const ABFLUG_DAUER = 5.5;
/** Erst wenn die Figur unten ist, stößt er sich ab. */
export const ABFLUG_AB = 0.7;

/** Lage des davonfliegenden Drachen `t` Sekunden nach dem Absteigen; `von` ist, wo er stand. */
export function abflugLage(von: Punkt, yaw: number, u: Umgebung, t: number): AnkunftLage {
  const k = Math.max(0, t - ABFLUG_AB);
  // Flach genug, dass man ihm in der Ferne noch nachschauen kann.
  const vor = 4 * k + 5 * k * k;
  const hoch = 2.5 * k + 0.5 * k * k;
  const x = von[0] + Math.sin(yaw) * vor;
  const z = von[2] + Math.cos(yaw) * vor;
  // Nie durch den Berg.
  const y = k > 0 ? Math.max(von[1] + hoch, u.unter(x, z) + Math.min(hoch, 6)) : von[1];
  const [vv, vh] = [4 + 10 * k, 2.5 + k];
  const luft = k > 0;
  return { x, y, z, yaw, neigung: luft ? Math.min(0.6, Math.atan2(vh, vv)) * Math.min(1, k * 2) : 0, rolle: 0, luft, tempo: luft ? Math.hypot(vv, vh) : 0, wirbel: 0, schlag: luft ? 0.8 : 10 };
}

export const neueAnkunft = (x: number, y: number, z: number, yaw: number, luft: boolean): Ankunft => ({ t: 0, luft, start: [x, y, z], yaw, ziel: [x, y, z], gesucht: false, gemeldet: 0 });

/** Sucht den Landeplatz vor der Figur: frei, trocken und nicht viel höher oder tiefer. */
function landeplatz(a: Ankunft, u: Umgebung): Punkt {
  const [x, y, z] = a.start;
  const yaw = a.yaw;
  if (!a.luft) {
    for (const weit of [7, 8, 6]) {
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
  [SITZT_AB, 'aufsteigen'],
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
