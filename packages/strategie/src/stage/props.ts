import type { BufferGeometry } from 'three';

import { GeoBuilder, MOVE, TEAM, TEAM_DARK, TEAM_LIGHT, diamondShape, heartShape, roundRect, starShape } from './geo';

/* Kleine Dinge: Geworfenes, Boni, Sammelfahne und Wellenkamm. Mitte im Ursprung, etwa 0,6 m groß. */

export type PropId =
  | 'wasser' | 'schnee' | 'karte' | 'wuerfel' | 'brezel' | 'herz' | 'pinsel'
  | 'keks' | 'bonusherz' | 'stern' | 'farbe'
  | 'sammelfahne' | 'welle' | 'puetze'
  | 'tasse' | 'schneemauer' | 'ofen'
  | 'krume';

export const PROP_IDS: readonly PropId[] = ['wasser', 'schnee', 'karte', 'wuerfel', 'brezel', 'herz', 'pinsel', 'keks', 'bonusherz', 'stern', 'farbe', 'sammelfahne', 'welle', 'puetze', 'tasse', 'schneemauer', 'ofen', 'krume'];
export const PROP_BUDGET = 500;

const RED = '#e8455a';
const WOOD = '#a86a38';

const DRAW: Readonly<Record<PropId, (b: GeoBuilder) => void>> = {
  krume(b) {
    b.ball(0.3, '#f0c987', { scale: [1.05, 0.85, 1] }, 7, 5);
    b.ball(0.17, '#c98a45', { at: [0.17, 0.1, 0.08] }, 6, 4);
    b.ball(0.15, '#c98a45', { at: [-0.14, 0.08, -0.12] }, 6, 4);
  },
  wasser(b) {
    b.ball(0.26, '#4db8ee', {}, 10, 7);
    b.ball(0.12, '#c9efff', { at: [0.09, 0.13, 0.12] }, 6, 4);
    b.tube(0, 0.16, 0.3, '#4db8ee', { at: [0, 0, -0.26], rot: [-Math.PI / 2, 0, 0] }, 7);
  },
  schnee(b) {
    b.ball(0.24, '#ffffff', {}, 8, 6);
    b.ball(0.11, '#e3eefa', { at: [0.13, 0.08, 0.1] }, 5, 4);
    b.ball(0.1, '#e3eefa', { at: [-0.12, -0.08, 0.12] }, 5, 4);
  },
  karte(b) {
    b.slab(roundRect(0.44, 0.62, 0.07), 0.035, TEAM, {}, 0, 2);
    b.slab(roundRect(0.37, 0.55, 0.05), 0.05, '#fffdf6', {}, 0, 2);
    b.slab(diamondShape(0.2, 0.28), 0.065, TEAM, {});
  },
  wuerfel(b) {
    b.slab(roundRect(0.34, 0.34, 0.05), 0.46, '#fffaf0', {}, 0.06, 2);
    const h = 0.232;
    for (const [x, y] of [[0, 0], [0.12, 0.12], [-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12]] as const) {
      b.tube(0.045, 0.045, 0.01, TEAM_DARK, { at: [x, h, y] }, 6);
      if (x === y) b.tube(0.045, 0.045, 0.01, TEAM_DARK, { at: [x, y, h], rot: [Math.PI / 2, 0, 0] }, 6);
    }
    b.tube(0.07, 0.07, 0.01, RED, { at: [h, 0, 0], rot: [0, 0, Math.PI / 2] }, 7);
    b.tube(0.045, 0.045, 0.01, TEAM_DARK, { at: [-h, 0.1, 0.1], rot: [0, 0, Math.PI / 2] }, 6);
    b.tube(0.045, 0.045, 0.01, TEAM_DARK, { at: [-h, -0.1, -0.1], rot: [0, 0, Math.PI / 2] }, 6);
  },
  brezel(b) {
    for (const s of [1, -1]) b.ring(0.15, 0.06, '#b8671f', { at: [s * 0.14, 0.04, 0], scale: [1, 1.15, 1] }, 9, 5);
    b.ring(0.24, 0.062, '#c4762c', { at: [0, -0.04, 0.0], rot: [0, 0, Math.PI] }, 9, 5, Math.PI);
    for (const [x, y] of [[-0.2, 0.17], [0.17, 0.16], [0.02, -0.26], [-0.2, -0.14], [0.22, -0.1]] as const) b.box(0.045, 0.045, 0.045, '#ffffff', { at: [x, y, 0.06] });
  },
  herz(b) {
    b.slab(heartShape(0.5), 0.2, RED, {}, 0.05, 4);
  },
  pinsel(b) {
    b.group({ rot: [Math.PI / 2, 0, 0], at: [0, 0, -0.35] }, () => {
      b.tube(0.04, 0.05, 0.55, WOOD, { at: [0, 0.2, 0] }, 6);
      b.tube(0.13, 0.1, 0.14, '#c9ced8', { at: [0, 0.52, 0], scale: [1, 1, 0.6] }, 8);
      b.lathe([[0.13, 0], [0.18, 0.13], [0.13, 0.27], [0, 0.42]], TEAM, { at: [0, 0.58, 0], scale: [1, 1, 0.65] }, 8);
    });
  },
  keks(b) {
    b.tube(0.34, 0.36, 0.13, '#d59a52', { rot: [Math.PI / 2, 0, 0] }, 14);
    b.ring(0.33, 0.055, '#c0813a', { }, 14, 5);
    for (const [x, y] of [[0.13, 0.12], [-0.14, 0.09], [0.02, -0.16], [-0.17, -0.12], [0.2, -0.1], [0, 0.22]] as const) b.ball(0.055, '#5a3018', { at: [x, y, 0.065] }, 6, 3);
  },
  bonusherz(b) {
    b.slab(heartShape(0.7), 0.26, RED, {}, 0.07, 5);
    b.ball(0.075, '#ffd3da', { at: [-0.17, 0.16, 0.13], scale: [1, 1.3, 0.4] }, 6, 4);
  },
  stern(b) {
    b.slab(starShape(5, 0.38, 0.18), 0.2, '#ffc93c', {}, 0.06);
  },
  farbe(b) {
    b.tube(0.3, 0.25, 0.46, '#c3cad6', { at: [0, -0.04, 0] }, 12);
    b.ring(0.3, 0.03, '#8d97a8', { at: [0, 0.19, 0], rot: [Math.PI / 2, 0, 0] }, 12, 4);
    b.ball(0.28, '#ff5d8f', { at: [0, 0.19, 0], scale: [1, 0.25, 1] }, 10, 4);
    b.tube(0.31, 0.29, 0.14, '#ffd447', { at: [0, -0.05, 0] }, 12, true);
    b.ball(0.08, '#ff5d8f', { at: [0.12, 0.04, 0.27], scale: [1, 2, 0.6] }, 6, 4);
  },
  sammelfahne(b) {
    b.tube(0.3, 0.36, 0.1, TEAM_DARK, { at: [0, 0.05, 0] }, 10);
    b.tube(0.045, 0.05, 1.7, WOOD, { at: [0, 0.9, 0] }, 6);
    b.ball(0.09, '#ffc93c', { at: [0, 1.79, 0] }, 7, 5);
    b.moving(MOVE.cloth, [0, 1.4, 0], () => {
      for (let i = 0; i < 6; i += 1) b.box(0.16, 0.62 * (1 - i / 6.5), 0.04, i % 2 ? TEAM_LIGHT : TEAM, { at: [0.08 + i * 0.16, 1.4, 0] });
    });
  },
  /** Kamm einer Welle, Breite 1 (x), rollt nach +z. Farbe über die Teamfarbe der Instanz. */
  welle(b) {
    const cols = 7;
    for (let i = 0; i < cols; i += 1) {
      const x = -0.5 + (i + 0.5) / cols;
      const h = 0.62 + 0.38 * Math.cos(x * Math.PI);
      b.ball(0.5, TEAM, { at: [x, 0.02, -0.18], scale: [0.26, 0.66 * h, 0.85] }, 9, 6);
      b.ball(0.24, { team: 1.6 }, { at: [x, 0.3 * h, 0.08], scale: [0.5, 0.6, 0.8] }, 8, 4);
      b.ball(0.13, '#ffffff', { at: [x + 0.03, 0.18 * h, 0.24], scale: [0.75, 0.9, 1] }, 7, 4);
    }
  },
  /** Schmelzwasser rund um einen müden Schneemann. */
  puetze(b) {
    b.tube(1, 1.04, 0.05, '#a9dcf2', { at: [0, 0.03, 0] }, 16);
    b.tube(0.72, 0.72, 0.05, '#c8ecfa', { at: [0.12, 0.045, 0.05], scale: [1, 1, 0.8] }, 14);
  },
  /** Dampfende Tasse; das Getränk trägt die Farbe der Instanz. */
  tasse(b) {
    b.tube(0.24, 0.2, 0.4, '#fff7ea', {}, 12);
    b.tube(0.245, 0.235, 0.1, TEAM, { at: [0, -0.02, 0] }, 12, true);
    b.tube(0.205, 0.205, 0.03, TEAM, { at: [0, 0.2, 0] }, 12);
    b.ring(0.23, 0.028, '#ffffff', { at: [0, 0.2, 0], rot: [Math.PI / 2, 0, 0] }, 12, 4);
    b.ring(0.12, 0.04, '#fff7ea', { at: [0.29, 0, 0] }, 9, 5);
    for (const [x, z] of [[-0.06, 0.04], [0.08, -0.05]] as const) b.ball(0.065, '#ffffff', { at: [x, 0.24, z] }, 6, 4);
    b.ball(0.05, '#ffffff', { at: [0.02, 0.42, 0], scale: [0.7, 1.5, 0.7] }, 6, 4);
    b.ball(0.04, '#ffffff', { at: [-0.05, 0.58, 0], scale: [0.7, 1.5, 0.7] }, 6, 4);
  },
  /** Ein Feld der Schneemauer (1 × 1 m), gestapelte Schneequader. */
  schneemauer(b) {
    b.box(1, 0.5, 0.86, '#dfeefc', { at: [0, 0.25, 0] });
    b.box(0.47, 0.42, 0.78, '#f7fbff', { at: [-0.25, 0.7, 0.02] });
    b.box(0.47, 0.42, 0.78, '#eaf4ff', { at: [0.25, 0.7, -0.02] });
    b.box(1.02, 0.05, 0.88, '#bcd5ee', { at: [0, 0.5, 0] });
    b.ball(0.3, '#ffffff', { at: [-0.22, 0.92, 0], scale: [1, 0.55, 1.1] }, 8, 4);
    b.ball(0.28, '#ffffff', { at: [0.25, 0.92, 0.05], scale: [1, 0.55, 1.1] }, 8, 4);
  },
  /** Kachelofen zum Trocknen, Feuertür nach +z. */
  ofen(b) {
    b.box(1.7, 0.25, 1.4, '#8d7f78', { at: [0, 0.12, 0] });
    b.box(1.45, 1.25, 1.15, '#3f8f86', { at: [0, 0.87, 0] });
    b.box(1.6, 0.16, 1.3, '#e9dcc3', { at: [0, 1.55, 0] });
    b.box(1.05, 0.6, 0.8, '#4aa197', { at: [0, 1.92, 0] });
    b.box(1.2, 0.12, 0.95, '#e9dcc3', { at: [0, 2.26, 0] });
    b.tube(0.15, 0.15, 0.9, '#55505c', { at: [0.25, 2.7, -0.1] }, 9);
    b.tube(0.24, 0.24, 0.1, '#46424d', { at: [0.25, 3.15, -0.1] }, 9);
    b.box(0.74, 0.7, 0.08, '#3a3440', { at: [0, 0.8, 0.58] });
    b.box(0.56, 0.5, 0.06, '#ff9a34', { at: [0, 0.8, 0.62] });
    b.ball(0.18, '#ffe27a', { at: [0, 0.7, 0.65], scale: [1, 1.4, 0.3] }, 7, 5);
    for (const x of [-0.12, 0.12]) b.box(0.05, 0.52, 0.05, '#3a3440', { at: [x, 0.8, 0.67] });
    for (const x of [-0.6, 0.6]) for (const y of [0.5, 0.9, 1.3]) b.box(0.18, 0.28, 0.04, '#7cc7bd', { at: [x, y, 0.58] });
    b.ball(0.45, '#ffffff', { at: [-0.25, 2.33, 0], scale: [1, 0.22, 0.8] }, 9, 4);
  },
};

export function buildProp(id: PropId): BufferGeometry {
  const b = new GeoBuilder();
  DRAW[id](b);
  return b.build();
}
