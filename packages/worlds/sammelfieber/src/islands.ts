import type { FieldItemSpot } from './field';

/*
 * Die drei Inseln von „Sammelfieber“ als Daten. Jede Liste beschreibt nur eine Hälfte in der Grundlage; `field.ts` dreht sie
 * um 180° zur zweiten Hälfte, damit beide Teams dieselben Wege haben. Der Streifen um die x-Achse (|z| < 4,5) bleibt eben: Dort
 * stehen die Körbe und fährt der wandernde Korb. Anlagen liegen immer auf ebenem Boden, Hügel daneben.
 */

export type IslandId = 'bach' | 'fels' | 'winter';
export const ISLAND_IDS: readonly IslandId[] = ['bach', 'fels', 'winter'];

export interface IslandItem {
  x: number;
  z: number;
  spot: FieldItemSpot;
  gold?: boolean;
}

export interface IslandSpec {
  id: IslandId;
  name: string;
  hint: string;
  hills: readonly { x: number; z: number; r: number; flat: number; h: number }[];
  stream?: boolean;
  bridges?: readonly { x: number; z: number; hx: number; hz: number }[];
  ice?: readonly { x: number; z: number; hx: number; hz: number }[];
  belts?: readonly { x: number; z: number; hx: number; hz: number; vx: number; vz: number; periodMs?: number }[];
  pads?: readonly { x: number; z: number; r?: number; bounce: number }[];
  winds?: readonly { x: number; z: number }[];
  bars?: readonly { x: number; z: number; half: number; periodMs: number }[];
  /** Schiebetor: fährt auf der Linie `x` von `z0` nach `z1`. */
  gates?: readonly { x: number; z0: number; z1: number }[];
  /** Turm mit Leiter auf der Seite zur Mitte (`z + 2`). */
  towers?: readonly { x: number; z: number }[];
  /** Liegeplatz der Riesen-Teigkugel und Mitte des Mutschelregens. */
  ball: readonly [number, number];
  rain: readonly [number, number];
  items: readonly IslandItem[];
}

export const ISLANDS: Readonly<Record<IslandId, IslandSpec>> = {
  bach: {
    id: 'bach',
    name: 'Bachtal',
    hint: 'Grüne Hügel, ein Bach und zwei Brücken',
    stream: true,
    hills: [
      { x: 11.5, z: -13, r: 6.7, flat: 1.4, h: 2.8 },
      { x: -13, z: -17.5, r: 4.6, flat: 0.8, h: 1.7 },
    ],
    bridges: [{ x: -2.99, z: -12, hx: 2.9, hz: 1.2 }],
    belts: [{ x: 5.4, z: -6.2, hx: 3, hz: 1, vx: -3, vz: 0 }],
    pads: [
      { x: -6.6, z: -9.5, bounce: 12 },
      { x: 5, z: -17.5, bounce: 11 },
    ],
    winds: [{ x: -13.6, z: -9.5 }],
    bars: [{ x: 18.6, z: -5.2, half: 2.8, periodMs: 6500 }],
    towers: [{ x: -10, z: -9.5 }],
    ball: [-7, -5.4],
    rain: [1.5, -9.5],
    items: [
      { x: -10.6, z: -9.5, spot: 'turm', gold: true },
      { x: -9.4, z: -9.5, spot: 'turm', gold: true },
      { x: 11.5, z: -13, spot: 'huegel', gold: true },
      { x: -13, z: -17.5, spot: 'huegel' },
      { x: 18.6, z: -5.2, spot: 'balken', gold: true },
      { x: 20.4, z: -5.2, spot: 'balken' },
      { x: 7.4, z: -6.2, spot: 'band' },
      { x: 4, z: -6.2, spot: 'band' },
      { x: -2.99, z: -12, spot: 'wiese' },
      { x: -2.7, z: -8.9, spot: 'bach' },
      { x: -1.9, z: -18, spot: 'bach' },
    ],
  },
  fels: {
    id: 'fels',
    name: 'Felsenhöhe',
    hint: 'Hohe Herbsthügel, Türme und Schiebetore',
    hills: [
      { x: 10, z: -12.4, r: 8, flat: 3, h: 3.4 },
      { x: -12, z: -13.6, r: 6.8, flat: 1.4, h: 3.9 },
    ],
    pads: [
      { x: 4.5, z: -21, r: 1.2, bounce: 12 },
      { x: 0, z: -9, bounce: 12.5 },
    ],
    winds: [{ x: -2.6, z: -20.4 }],
    bars: [{ x: 19.4, z: -6, half: 2.6, periodMs: 5600 }],
    gates: [{ x: -20, z0: -4.6, z1: -9.6 }],
    towers: [{ x: 1, z: -20.4 }],
    ball: [-5.4, -6.2],
    rain: [1, -14],
    items: [
      { x: 0.4, z: -20.4, spot: 'turm', gold: true },
      { x: 1.6, z: -20.4, spot: 'turm', gold: true },
      { x: 10, z: -12.4, spot: 'huegel', gold: true },
      { x: 8.4, z: -13.6, spot: 'huegel' },
      { x: 11.8, z: -11, spot: 'huegel' },
      { x: -12, z: -13.6, spot: 'huegel', gold: true },
      { x: 19.4, z: -6, spot: 'balken', gold: true },
      { x: 21, z: -6, spot: 'balken' },
      { x: -21.4, z: -7, spot: 'tor' },
      { x: -18.4, z: -7.6, spot: 'tor' },
    ],
  },
  winter: {
    id: 'winter',
    name: 'Winterinsel',
    hint: 'Glatte Eisseen, Schnee und ein Rutschgang',
    hills: [{ x: 12.4, z: -13, r: 7.2, flat: 1.6, h: 3 }],
    ice: [
      { x: -11, z: -11.4, hx: 4.6, hz: 3.8 },
      { x: 0, z: -10, hx: 1.7, hz: 3.8 },
    ],
    belts: [{ x: 5.6, z: -5.8, hx: 2.8, hz: 1, vx: 2.6, vz: 0, periodMs: 8000 }],
    pads: [{ x: 1.8, z: -20.4, r: 1.2, bounce: 12 }],
    winds: [{ x: -5.4, z: -20.4 }],
    bars: [{ x: -11, z: -11.4, half: 3.1, periodMs: 7000 }],
    gates: [{ x: -19.8, z0: -4.6, z1: -9.6 }],
    towers: [{ x: -1.8, z: -20.4 }],
    ball: [-6.6, -5.4],
    rain: [0.5, -12],
    items: [
      { x: -2.4, z: -20.4, spot: 'turm', gold: true },
      { x: -1.2, z: -20.4, spot: 'turm', gold: true },
      { x: 12.4, z: -13, spot: 'huegel', gold: true },
      { x: -11, z: -11.4, spot: 'eis', gold: true },
      { x: -14.6, z: -9, spot: 'eis' },
      { x: -7.6, z: -13.8, spot: 'eis' },
      { x: 0, z: -8, spot: 'eis' },
      { x: 0, z: -12.4, spot: 'eis' },
      { x: 7, z: -5.8, spot: 'band' },
      { x: -21.2, z: -7, spot: 'tor' },
    ],
  },
};

export const isIslandId = (v: unknown): v is IslandId => v === 'bach' || v === 'fels' || v === 'winter';
