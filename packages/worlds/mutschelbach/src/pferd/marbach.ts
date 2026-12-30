/*
 * Das Gestüt Marbach auf der Albhochfläche (30.12.2026, nur `?pferd=1`), nach dem Vorbild an der Lauter bei Gomadingen:
 * Gestütshof mit Stutenbrunnen, weiße Ställe mit roten Dächern, Reithalle, Reitplatz, Koppeln mit der hellen Araberherde
 * und eine Allee von Norden. Rein als Daten in Metern (x nach Osten, z nach Süden), ohne three und DOM. Gebaut wird in
 * `../ui/Gestuet.tsx` auf dem vorhandenen Gelände; Höhen bleiben, wie sie sind.
 */
import type { Blocker } from '../spec';

/** Mitte des Hofs: ebene Stelle der Alb südlich von Eningen, frei von Orten, Lagern und Abbaubergen. */
export const MARBACH: readonly [number, number] = [730, 700];
const bei = (dx: number, dz: number): [number, number] => [MARBACH[0] + dx, MARBACH[1] + dz];

/** Hier wartet das eigene Pferd, am Anbindebalken im Hof. */
export const GESTUET: readonly [number, number] = bei(-12, -5);
/** Platz von Stallmeisterin Luchs. */
export const STALLMEISTERIN: readonly [number, number] = bei(-7, -7);
/** Hier kommt an, wer aus dem Quest-Buch reist: vor dem Tor. */
export const GESTUET_ANKUNFT: readonly [number, number] = bei(0, -23);

export type Seite = 'n' | 's' | 'o' | 'w';
export interface Haus {
  art: 'stall' | 'haupt' | 'halle';
  x: number;
  z: number;
  /** Breite (x), Tiefe (z), Wandhöhe und Dachhöhe. */
  w: number;
  d: number;
  h: number;
  dach: number;
  /** Seite mit den Türen. */
  front: Seite;
}

const haus = (art: Haus['art'], dx: number, dz: number, w: number, d: number, h: number, dach: number, front: Seite): Haus => {
  const [x, z] = bei(dx, dz);
  return { art, x, z, w, d, h, dach, front };
};

export const HAEUSER: readonly Haus[] = [
  haus('haupt', 0, 23, 30, 10, 5.6, 3.6, 'n'),
  haus('stall', -27, 2, 9, 34, 3.8, 3, 'o'),
  haus('stall', 27, 2, 9, 34, 3.8, 3, 'w'),
  haus('halle', 50, -2, 18, 34, 5.6, 4.6, 'w'),
];

/** Stutenbrunnen in der Hofmitte: Becken mit Stute und Fohlen aus Bronze. */
export const BRUNNEN = { x: bei(0, 3)[0], z: bei(0, 3)[1], r: 3 } as const;

export interface Strecke {
  von: readonly [number, number];
  bis: readonly [number, number];
}
const strecke = (ax: number, az: number, bx: number, bz: number): Strecke => ({ von: bei(ax, az), bis: bei(bx, bz) });
/** Rechteck aus Zaun mit einer Lücke (von `a` bis `b`) in der Nord- oder Ostseite. */
function koppel(x0: number, z0: number, x1: number, z1: number, seite: 'n' | 'o', a: number, b: number): Strecke[] {
  return [
    ...(seite === 'n' ? [strecke(x0, z0, a, z0), strecke(b, z0, x1, z0)] : [strecke(x0, z0, x1, z0)]),
    ...(seite === 'o' ? [strecke(x1, z0, x1, a), strecke(x1, b, x1, z1)] : [strecke(x1, z0, x1, z1)]),
    strecke(x0, z1, x1, z1),
    strecke(x0, z0, x0, z1),
  ];
}

/** Holzzäune: Reitplatz im Westen und zwei Koppeln im Süden. */
export const ZAEUNE: readonly Strecke[] = [
  ...koppel(-62, -18, -38, 12, 'o', -8, 0),
  ...koppel(-52, 36, -6, 62, 'n', -32, -26),
  ...koppel(6, 36, 52, 62, 'n', 26, 32),
];

/** Weiße Hofmauer mit dem Tor in der Mitte. */
export const MAUERN: readonly Strecke[] = [strecke(-22.5, -15, -4, -15), strecke(4, -15, 22.5, -15)];

/** Lindenallee vor dem Tor. */
export const BAEUME: readonly (readonly [number, number])[] = [-22, -30, -38, -46, -54].flatMap((z) => [bei(-5.5, z), bei(5.5, z)]);

export interface Weidepferd {
  x: number;
  z: number;
  yaw: number;
  /** Größe: Fohlen sind kleiner. */
  s: number;
  fell: 'Schimmel' | 'Fuchs';
}
const pferd = (dx: number, dz: number, yaw: number, s = 1, fell: Weidepferd['fell'] = 'Schimmel'): Weidepferd => {
  const [x, z] = bei(dx, dz);
  return { x, z, yaw, s, fell };
};
/** Die helle Araberherde mit Fohlen und zwei Füchse nebenan. */
export const HERDE: readonly Weidepferd[] = [
  pferd(17, 46, 0.6),
  pferd(20, 48, 0.9, 0.62),
  pferd(30, 52, -1.9),
  pferd(38, 45, 2.6),
  pferd(41, 47, 2.2, 0.62),
  pferd(44, 56, -0.7),
  pferd(25, 57, 1.4),
  pferd(-40, 48, -0.4, 1, 'Fuchs'),
  pferd(-20, 54, 2.1, 1, 'Fuchs'),
];

/** Niedrige Stangen auf dem Reitplatz zum Darüberspringen (ohne Sperre). */
export const STANGEN: readonly (readonly [number, number])[] = [bei(-50, -10), bei(-50, -3), bei(-50, 4)];

/** Höchster und tiefster Boden unter einem Rechteck (Ecken und Mitte). */
export function sockel(boden: (x: number, z: number) => number, x: number, z: number, w: number, d: number): [number, number] {
  const hoehen = [-0.5, 0, 0.5].flatMap((i) => [-0.5, 0, 0.5].map((j) => boden(x + i * w, z + j * d)));
  return [Math.min(...hoehen), Math.max(...hoehen)];
}

/** Alles Feste: Häuser, Brunnen, Mauern, Zäune und Baumstämme. */
export function marbachBlocker(boden: (x: number, z: number) => number): Blocker[] {
  const from = 'marbach';
  const quader = (x: number, z: number, w: number, d: number, hoch: number): Blocker => {
    const [tief, oben] = sockel(boden, x, z, w, d);
    return { x0: x - w / 2, z0: z - d / 2, x1: x + w / 2, z1: z + d / 2, from, y0: tief - 0.5, y1: oben + hoch };
  };
  const wand = (s: Strecke, dicke: number, hoch: number): Blocker =>
    quader((s.von[0] + s.bis[0]) / 2, (s.von[1] + s.bis[1]) / 2, Math.abs(s.bis[0] - s.von[0]) + dicke, Math.abs(s.bis[1] - s.von[1]) + dicke, hoch);
  return [
    ...HAEUSER.map((h) => quader(h.x, h.z, h.w, h.d, h.h + h.dach)),
    quader(BRUNNEN.x, BRUNNEN.z, BRUNNEN.r * 2 - 0.6, BRUNNEN.r * 2 - 0.6, 1.2),
    ...MAUERN.map((s) => wand(s, 0.4, 1.5)),
    ...ZAEUNE.map((s) => wand(s, 0.16, 1.15)),
    ...BAEUME.map(([x, z]) => quader(x, z, 0.6, 0.6, 3)),
  ];
}
