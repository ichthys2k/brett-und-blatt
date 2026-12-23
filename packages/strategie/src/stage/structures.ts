import type { BufferGeometry } from 'three';

import { ANT_STRUCTURES, ANT_STRUCTURE_SIZE } from './ants';
import { GeoBuilder, MOVE, TEAM, TEAM_DARK, TEAM_LIGHT, heartShape, polyShape, roundRect, starShape, type Paint, type Vec3 } from './geo';
import type { StructureId } from './types';

/*
 * Gebäude und feste Dinge aus Grundkörpern, passend zu den Figuren: warmes Holz, cremefarbene Wände und Dächer in
 * Teamfarbe. Vorderseite nach +z (zur Kamera), Mitte im Ursprung, Maße in Metern.
 */

export const STRUCTURE_IDS: readonly StructureId[] = ['haus', 'huette', 'muehle', 'werkstatt', 'brunnen', 'burg', 'farbblume', 'baum', 'schneemann', 'teamfahne', 'bude', 'lager', ...(Object.keys(ANT_STRUCTURES) as (keyof typeof ANT_STRUCTURES)[])];

/** Grundfläche in Metern (Kantenlänge) und Höhe, für Schatten, Gerüst und Bau. */
export const STRUCTURE_SIZE: Readonly<Record<StructureId, { side: number; height: number; round?: boolean }>> = {
  haus: { side: 4, height: 4 },
  huette: { side: 2, height: 2.3 },
  muehle: { side: 3, height: 4.6 },
  werkstatt: { side: 3, height: 2.8 },
  brunnen: { side: 2, height: 2.1, round: true },
  burg: { side: 4, height: 5 },
  farbblume: { side: 1, height: 1.5, round: true },
  baum: { side: 1.4, height: 2.9, round: true },
  schneemann: { side: 2.2, height: 3.4, round: true },
  teamfahne: { side: 2.6, height: 5.4, round: true },
  bude: { side: 3, height: 3.1 },
  lager: { side: 3.4, height: 1.4, round: true },
  ...ANT_STRUCTURE_SIZE,
};
export const STRUCTURE_BUDGET = 2600;

const WALL = '#fbeed3';
const WALL_SHADE = '#ecd8b4';
const BEAM = '#8a5230';
const WOOD = '#b9793f';
const WOOD_DARK = '#6e4022';
const STONE = '#b8b2ac';
const STONE_LIGHT = '#d6d0c8';
const STONE_DARK = '#8d8780';
const GLOW = '#ffdf7e';
const GOLD = '#ffc93c';
const WATER = '#57c1ea';
const SNOW = '#f7fbff';

/** Satteldach entlang der x-Achse aus versetzten Schindelreihen. */
function gableRoof(b: GeoBuilder, w: number, d: number, y: number, h: number, rows = 4, over = 0.25): void {
  const run = d / 2 + over;
  const slope = Math.atan2(h, d / 2);
  const len = run / Math.cos(slope);
  for (const s of [1, -1]) {
    for (let i = 0; i < rows; i += 1) {
      const t = (i + 0.5) / rows;
      const z = s * run * t;
      const yy = y + h - (h / (d / 2)) * run * t;
      const lift = 0.05 * Math.cos(slope);
      b.box(w + over * 2 - (i % 2 ? 0.06 : 0), 0.13, len / rows + 0.09, { team: i % 2 ? 0.82 : 1 }, { at: [0, yy + lift, z], rot: [s * (slope - 0.07), 0, 0] });
    }
  }
  b.box(w + over * 2 + 0.08, 0.16, 0.24, TEAM_LIGHT, { at: [0, y + h + 0.1, 0] });
}

/** Giebelwand unter einem Satteldach. */
function gableWall(b: GeoBuilder, w: number, d: number, y: number, h: number, paint: Paint): void {
  for (const s of [1, -1]) b.slab(polyShape([[-d / 2, 0], [d / 2, 0], [0, h]]), 0.08, paint, { at: [(s * w) / 2 - s * 0.04, y, 0], rot: [0, Math.PI / 2, 0] });
}

function windowAt(b: GeoBuilder, at: Vec3, yaw: number, w = 0.42, h = 0.5): void {
  b.group({ at, rot: [0, yaw, 0] }, () => {
    b.box(w + 0.14, h + 0.14, 0.07, BEAM);
    b.box(w, h, 0.09, GLOW);
    b.box(0.05, h, 0.11, BEAM);
    b.box(w, 0.05, 0.11, BEAM);
  });
}

function doorAt(b: GeoBuilder, at: Vec3, yaw: number, w = 0.7, h = 1.1): void {
  b.group({ at, rot: [0, yaw, 0] }, () => {
    b.box(w + 0.18, h, 0.1, BEAM, { at: [0, h / 2, 0] });
    b.tube(w / 2 + 0.09, w / 2 + 0.09, 0.1, BEAM, { at: [0, h, 0], rot: [Math.PI / 2, 0, 0] }, 12);
    b.box(w, h, 0.14, TEAM_DARK, { at: [0, h / 2, 0] });
    b.tube(w / 2, w / 2, 0.14, TEAM_DARK, { at: [0, h, 0], rot: [Math.PI / 2, 0, 0] }, 12);
    b.ball(0.05, GOLD, { at: [w * 0.3, h * 0.5, 0.09] }, 5, 4);
  });
}

function paintPot(b: GeoBuilder, at: Vec3, r: number, paint: Paint): void {
  b.group({ at }, () => {
    b.tube(r, r * 0.82, r * 1.5, '#c3cad6', { at: [0, r * 0.75, 0] }, 9);
    b.ball(r * 0.92, paint, { at: [0, r * 1.5, 0], scale: [1, 0.24, 1] }, 9, 3);
    b.ball(r * 0.2, paint, { at: [r * 0.5, r * 1.15, r * 0.85], scale: [1, 2.2, 0.6] }, 5, 3);
  });
}

/** Fahne an einer Stange; das Tuch weht von der Stange nach +x. */
function flag(b: GeoBuilder, at: Vec3, pole: number, w: number, h: number, paint: Paint = TEAM): void {
  b.tube(0.045, 0.055, pole, WOOD_DARK, { at: [at[0], at[1] + pole / 2, at[2]] }, 6);
  b.ball(0.1, GOLD, { at: [at[0], at[1] + pole + 0.05, at[2]] }, 7, 5);
  b.moving(MOVE.cloth, [at[0], at[1] + pole - h / 2, at[2]], () => {
    const cols = 5;
    for (let i = 0; i < cols; i += 1) b.box(w / cols, h * (1 - i * 0.05), 0.03, i % 2 ? paint : typeof paint === 'string' ? paint : { team: 0.9 }, { at: [at[0] + ((i + 0.5) * w) / cols, at[1] + pole - h / 2 - 0.03, at[2]] });
  });
}

/** Runder Turm mit Zinnen, wie eine Schachfigur. */
function rook(b: GeoBuilder, at: Vec3, r: number, h: number, roof: boolean): void {
  b.group({ at }, () => {
    b.lathe([[r * 1.22, 0], [r * 1.22, 0.18], [r, 0.34], [r * 0.94, h * 0.8], [r * 1.18, h * 0.92], [r * 1.18, h]], STONE_LIGHT, {}, 10);
    b.tube(r * 1.0, r * 1.0, 0.05, STONE, { at: [0, h - 0.02, 0] }, 10);
    b.tube(r * 0.99, r * 1.0, 0.18, TEAM, { at: [0, h * 0.66, 0] }, 10, true);
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + Math.PI / 5;
      b.box(r * 0.62, 0.24, r * 0.3, STONE_LIGHT, { at: [Math.sin(a) * r * 1.04, h + 0.1, Math.cos(a) * r * 1.04], rot: [0, a, 0] });
    }
    if (roof) {
      b.lathe([[r * 0.98, h + 0.05], [r * 0.55, h + r * 1.1], [0, h + r * 2.4]], TEAM, {}, 10);
      b.ball(0.09, GOLD, { at: [0, h + r * 2.45, 0] }, 6, 4);
    }
  });
}

/** Windmühlenflügel um die z-Achse mit Tuch in Teamfarbe und Farbspritzern. */
function sails(b: GeoBuilder, at: Vec3, length: number): void {
  b.moving(MOVE.sails, at, () => {
    for (let i = 0; i < 4; i += 1) {
      b.group({ at, rot: [0, 0, (i * Math.PI) / 2] }, () => {
        b.box(0.09, length, 0.07, WOOD_DARK, { at: [0, length / 2, 0] });
        b.box(0.46, length * 0.7, 0.035, i % 2 ? '#fff8e8' : TEAM, { at: [0.25, length * 0.6, 0.0] });
        for (const t of [0.3, 0.6, 0.9]) b.box(0.5, 0.045, 0.06, WOOD_DARK, { at: [0.24, length * t, 0.01] });
        b.ball(0.13, i % 2 ? TEAM : '#fff8e8', { at: [0.27, length * 0.76, 0.03], scale: [1, 1.2, 0.3] }, 6, 3);
      });
    }
    b.ball(0.2, GOLD, { at: [at[0], at[1], at[2] + 0.04], scale: [1, 1, 0.7] }, 8, 5);
  });
}

function leafBlob(b: GeoBuilder, at: Vec3, r: number, color: string, squash = 0.85): void {
  b.ball(r, color, { at, scale: [1, squash, 1] }, 9, 6);
}

type Draw = (b: GeoBuilder) => void;

const DRAW: Readonly<Record<StructureId, Draw>> = {
  ...ANT_STRUCTURES,
  haus(b) {
    b.box(3.7, 0.24, 3.4, STONE, { at: [0, 0.12, 0] });
    b.box(3.2, 1.5, 2.7, WALL, { at: [0, 0.98, -0.1] });
    for (const x of [-1.6, 1.6]) for (const z of [-1.42, 1.22]) b.box(0.18, 1.55, 0.18, BEAM, { at: [x, 0.98, z] });
    b.box(3.3, 0.16, 0.12, BEAM, { at: [0, 1.68, 1.25] });
    for (const x of [-0.62, 0.62]) b.box(0.13, 1.5, 0.08, BEAM, { at: [x, 0.98, 1.27] });
    gableWall(b, 3.2, 2.7, 1.72, 1.3, WALL_SHADE);
    b.group({ at: [0, 0, -0.1] }, () => gableRoof(b, 3.2, 2.7, 1.72, 1.35, 4, 0.28));
    // Vordach mit Tür: der helle Eingang zeigt, wo abgegeben wird.
    b.box(1.35, 0.14, 0.9, STONE_LIGHT, { at: [0, 0.2, 1.62] });
    doorAt(b, [0, 0.24, 1.29], 0, 0.8, 0.85);
    b.slab(polyShape([[-0.85, 0], [0.85, 0], [0, 0.72]]), 0.7, TEAM, { at: [0, 1.72, 1.42] });
    b.slab(polyShape([[-0.6, 0], [0.6, 0], [0, 0.5]]), 0.76, WALL, { at: [0, 1.7, 1.45] });
    windowAt(b, [1.1, 1.08, 1.27], 0);
    windowAt(b, [-1.1, 1.08, 1.27], 0);
    windowAt(b, [1.62, 1.05, -0.1], Math.PI / 2);
    windowAt(b, [-1.62, 1.05, -0.1], Math.PI / 2);
    // Schornstein und ein Schachbauer als Dachreiter.
    b.box(0.46, 1.0, 0.46, STONE, { at: [1.05, 2.9, -0.65] });
    b.box(0.58, 0.14, 0.58, STONE_DARK, { at: [1.05, 3.42, -0.65] });
    b.lathe([[0.24, 0], [0.26, 0.08], [0.13, 0.24], [0.1, 0.42], [0.17, 0.48]], GOLD, { at: [-0.95, 3.2, -0.1] }, 9);
    b.ball(0.18, GOLD, { at: [-0.95, 3.82, -0.1] }, 9, 6);
    paintPot(b, [-1.55, 0.24, 1.5], 0.26, TEAM);
    paintPot(b, [-1.1, 0.24, 1.6], 0.18, TEAM_LIGHT);
    b.box(0.5, 0.4, 0.4, WOOD, { at: [1.45, 0.42, 1.5], rot: [0, 0.2, 0] });
  },

  huette(b) {
    b.tube(0.86, 0.9, 0.14, STONE, { at: [0, 0.07, 0] }, 12);
    b.tube(0.7, 0.74, 0.95, WALL, { at: [0, 0.6, 0] }, 12, true);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      b.box(0.1, 0.95, 0.08, BEAM, { at: [Math.sin(a) * 0.72, 0.6, Math.cos(a) * 0.72], rot: [0, a, 0] });
    }
    b.lathe([[1.06, 0.92], [1.03, 1.0], [0.72, 1.32]], TEAM, {}, 12);
    b.lathe([[0.79, 1.28], [0.76, 1.35], [0.42, 1.74]], { team: 0.82 }, {}, 12);
    b.lathe([[0.49, 1.68], [0.46, 1.76], [0, 2.2]], TEAM, {}, 12);
    b.ball(0.11, GOLD, { at: [0, 2.24, 0] }, 7, 5);
    doorAt(b, [0, 0.12, 0.7], 0, 0.42, 0.5);
    windowAt(b, [0.64, 0.68, 0.34], 1.08, 0.24, 0.26);
    windowAt(b, [-0.64, 0.68, 0.34], -1.08, 0.24, 0.26);
    b.box(0.18, 0.5, 0.18, STONE_DARK, { at: [0.45, 1.72, -0.35] });
  },

  muehle(b) {
    b.tube(1.3, 1.38, 0.2, STONE, { at: [0, 0.1, -0.1] }, 14);
    b.lathe([[1.08, 0.2], [0.98, 0.9], [0.78, 2.2], [0.72, 2.75]], WALL, { at: [0, 0, -0.1] }, 14);
    b.tube(1.02, 1.05, 0.16, BEAM, { at: [0, 0.72, -0.1] }, 14, true);
    b.lathe([[0.86, 2.7], [0.9, 2.82], [0.78, 3.2], [0.48, 3.56], [0, 3.74]], TEAM, { at: [0, 0, -0.1] }, 14);
    b.ball(0.12, GOLD, { at: [0, 3.8, -0.1] }, 7, 5);
    // Farbe läuft unter der Haube herunter.
    for (const [a, l, r] of [[0.9, 1.1, 0.15], [0.45, 0.6, 0.12], [-0.6, 0.85, 0.14], [-1.05, 1.35, 0.13], [1.6, 0.7, 0.14], [-1.8, 0.8, 0.13], [2.6, 0.9, 0.15]] as const) {
      const rr = 0.8;
      b.tube(r, r * 0.8, l, TEAM, { at: [Math.sin(a) * rr, 2.76 - l / 2, Math.cos(a) * rr - 0.1], scale: [1, 1, 0.55], rot: [0, a, 0] }, 6);
      b.ball(r * 1.15, TEAM, { at: [Math.sin(a) * (rr + 0.04), 2.74 - l, Math.cos(a) * (rr + 0.04) - 0.1], scale: [1, 1.2, 0.6], rot: [0, a, 0] }, 6, 4);
    }
    doorAt(b, [0, 0.2, 0.86], 0, 0.52, 0.66);
    windowAt(b, [0.0, 1.85, 0.76], 0, 0.26, 0.3);
    b.tube(0.1, 0.1, 0.5, WOOD_DARK, { at: [0, 2.95, 0.86], rot: [Math.PI / 2, 0, 0] }, 7);
    sails(b, [0, 2.95, 1.1], 1.55);
    paintPot(b, [1.08, 0, 1.02], 0.36, TEAM);
    paintPot(b, [-1.1, 0, 1.05], 0.26, TEAM_LIGHT);
  },

  werkstatt(b) {
    b.box(2.8, 0.16, 2.7, WOOD_DARK, { at: [0, 0.08, 0] });
    b.box(2.6, 1.25, 0.12, WALL, { at: [0, 0.78, -1.2] });
    for (const s of [1, -1]) b.box(0.12, 1.25, 1.9, WALL_SHADE, { at: [s * 1.26, 0.78, -0.3] });
    for (const x of [-1.24, 1.24]) b.box(0.16, 1.4, 0.16, BEAM, { at: [x, 0.86, 1.05] });
    // Pultdächer mit Oberlicht (Sägezahn).
    for (const z of [-0.85, 0.05]) {
      b.box(2.95, 0.12, 1.02, TEAM, { at: [0, 1.72, z], rot: [-0.42, 0, 0] });
      b.box(2.7, 0.36, 0.08, GLOW, { at: [0, 1.66, z - 0.42] });
    }
    // Gestreifte Markise.
    for (let i = 0; i < 7; i += 1) b.box(0.42, 0.08, 0.95, i % 2 ? '#fff8e8' : TEAM, { at: [-1.26 + i * 0.42, 1.5, 0.98], rot: [0.32, 0, 0] });
    b.box(1.9, 0.5, 0.5, WOOD, { at: [-0.2, 0.41, 0.35] });
    b.box(2.0, 0.08, 0.62, '#d99a58', { at: [-0.2, 0.7, 0.35] });
    paintPot(b, [-0.8, 0.74, 0.35], 0.16, TEAM);
    paintPot(b, [-0.35, 0.74, 0.35], 0.16, '#ffd447');
    paintPot(b, [0.1, 0.74, 0.35], 0.16, '#6cc26a');
    paintPot(b, [1.0, 0.16, 1.3], 0.26, TEAM);
    // Riesenpinsel als Wahrzeichen auf dem Dach.
    b.group({ at: [0.75, 1.65, -0.5], rot: [0.25, 0, -0.5] }, () => {
      b.tube(0.07, 0.09, 0.9, WOOD, { at: [0, 0.3, 0] }, 7);
      b.tube(0.2, 0.15, 0.24, '#c9ced8', { at: [0, 0.82, 0], scale: [1, 1, 0.6] }, 9);
      b.lathe([[0.2, 0], [0.28, 0.2], [0.2, 0.42], [0, 0.64]], TEAM, { at: [0, 0.93, 0], scale: [1, 1, 0.6] }, 9);
    });
  },

  brunnen(b) {
    b.lathe([[0.98, 0], [1.0, 0.12], [0.88, 0.2], [0.88, 0.5], [0.98, 0.56], [0.98, 0.68], [0.76, 0.68], [0.74, 0.4]], STONE_LIGHT, {}, 12);
    for (let i = 0; i < 12; i += 2) {
      const a = ((i + 0.5) / 12) * Math.PI * 2;
      b.box(0.4, 0.24, 0.06, TEAM, { at: [Math.sin(a) * 0.87, 0.35, Math.cos(a) * 0.87], rot: [0, a, 0] });
    }
    b.ring(0.87, 0.07, TEAM, { at: [0, 0.69, 0], rot: [Math.PI / 2, 0, 0] }, 14, 5);
    b.tube(0.78, 0.78, 0.04, WATER, { at: [0, 0.52, 0] }, 14);
    b.lathe([[0.22, 0.5], [0.14, 0.72], [0.12, 1.0], [0.44, 1.14], [0.46, 1.22], [0.3, 1.2]], STONE_LIGHT, {}, 10);
    b.tube(0.4, 0.4, 0.03, WATER, { at: [0, 1.2, 0] }, 10);
    b.moving(MOVE.jet, [0, 1.2, 0], () => {
      b.tube(0.05, 0.09, 0.65, '#bfeaff', { at: [0, 1.5, 0] }, 7);
      b.ball(0.16, '#e6f8ff', { at: [0, 1.86, 0], scale: [1.1, 0.8, 1.1] }, 8, 5);
    });
    // Vier Bögen in das Becken.
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      b.moving(MOVE.jet, [0, 0.5, 0], () => b.ring(0.3, 0.04, '#bfeaff', { at: [Math.sin(a) * 0.36, 0.78 + 0.34, Math.cos(a) * 0.36], rot: [0, a - Math.PI / 2, 0], scale: [0.8, 1.25, 1] }, 7, 4, Math.PI * 0.95));
    }
  },

  burg(b) {
    b.box(3.7, 0.24, 3.7, STONE_DARK, { at: [0, 0.12, 0] });
    for (const [x, z, w, d] of [[0, -1.35, 2.4, 0.34], [-1.35, 0, 0.34, 2.4], [1.35, 0, 0.34, 2.4], [0, 1.35, 2.4, 0.34]] as const) {
      b.box(w, 1.35, d, STONE, { at: [x, 0.9, z] });
      for (let i = 0; i < 4; i += 1) {
        const t = -0.75 + i * 0.5;
        b.box(w > d ? 0.3 : w + 0.06, 0.24, w > d ? d + 0.06 : 0.3, STONE_LIGHT, { at: [x + (w > d ? t : 0), 1.68, z + (w > d ? 0 : t)] });
      }
    }
    for (const x of [-1.42, 1.42]) {
      rook(b, [x, 0.2, 1.42], 0.42, 1.9, true);
      rook(b, [x, 0.2, -1.42], 0.42, 2.15, true);
    }
    // Bergfried mit Teamdach, Fenstern und Fahne.
    b.box(1.5, 2.6, 1.5, WALL, { at: [0, 1.5, -0.35] });
    b.box(1.66, 0.16, 1.66, BEAM, { at: [0, 2.78, -0.35] });
    b.lathe([[1.28, 2.78], [1.22, 2.9], [0.6, 3.7], [0, 4.3]], TEAM, { at: [0, 0, -0.35], rot: [0, Math.PI / 4, 0] }, 4);
    windowAt(b, [0, 2.25, 0.41], 0, 0.36, 0.44);
    flag(b, [0, 4.15, -0.35], 0.95, 0.8, 0.45);
    // Tor.
    b.group({ at: [0, 0.2, 1.54] }, () => {
      b.box(0.95, 1.05, 0.12, STONE_LIGHT, { at: [0, 0.5, 0] });
      b.box(0.66, 0.7, 0.16, WOOD_DARK, { at: [0, 0.35, 0] });
      b.tube(0.33, 0.33, 0.16, WOOD_DARK, { at: [0, 0.7, 0], rot: [Math.PI / 2, 0, 0] }, 10);
      b.slab(heartShape(0.24), 0.05, GOLD, { at: [0, 0.62, 0.11] }, 0, 3);
    });
    for (const x of [-0.78, 0.78]) b.slab(polyShape([[-0.17, 0], [0.17, 0], [0.17, -0.62], [0, -0.82], [-0.17, -0.62]]), 0.05, TEAM, { at: [x, 1.5, 1.56] });
  },

  farbblume(b) {
    b.tube(0.05, 0.075, 0.85, '#4f9a3c', { at: [0, 0.42, 0] }, 6);
    for (const [a, s] of [[0.7, 1], [2.9, 0.85], [-1.5, 0.95]] as const) b.ball(0.3 * s, '#5fb045', { at: [Math.sin(a) * 0.27, 0.16, Math.cos(a) * 0.27], scale: [0.5, 0.18, 1.1], rot: [-0.35, a, 0] }, 7, 4);
    b.moving(MOVE.soft, [0, 0.2, 0], () => {
      b.group({ at: [0, 0.98, 0.03], rot: [0.38, 0, 0] }, () => {
        const petals = ['#ff5d8f', '#ffc22e', '#a65be0', '#ff8a3d', '#35c4b5', '#f25fd0'];
        petals.forEach((c, i) => {
          const a = (i / petals.length) * Math.PI * 2;
          b.ball(0.25, c, { at: [Math.sin(a) * 0.32, 0.03, Math.cos(a) * 0.32], scale: [0.86, 0.36, 1.12], rot: [-0.32, a, 0] }, 8, 5);
        });
        b.ball(0.2, '#fff1a8', { at: [0, 0.1, 0], scale: [1, 0.65, 1] }, 9, 5);
        b.ball(0.12, '#ff9d2e', { at: [0, 0.2, 0], scale: [1, 0.5, 1] }, 7, 4);
      });
      // Zwei glänzende Farbtropfen am Stiel.
      b.ball(0.08, '#35c4b5', { at: [0.13, 0.62, 0.08], scale: [1, 1.35, 1] }, 6, 5);
      b.ball(0.065, '#ff5d8f', { at: [-0.11, 0.48, 0.1], scale: [1, 1.35, 1] }, 6, 5);
    });
  },

  baum(b) {
    b.lathe([[0.27, 0], [0.17, 0.2], [0.14, 0.9]], '#8b5a35', {}, 8);
    b.tube(0.05, 0.08, 0.5, '#8b5a35', { at: [0.2, 0.92, 0.05], rot: [0, 0, -0.8] }, 5);
    b.moving(MOVE.soft, [0, 0.4, 0], () => {
      leafBlob(b, [0, 1.45, 0], 0.72, '#4f9e46');
      leafBlob(b, [0.46, 1.3, 0.22], 0.46, '#5cb04e');
      leafBlob(b, [-0.44, 1.36, 0.16], 0.48, '#469140');
      leafBlob(b, [0.05, 1.98, -0.02], 0.56, '#69bd57');
      leafBlob(b, [0.12, 2.4, 0.06], 0.34, '#82cf6a');
    });
  },

  schneemann(b) {
    b.ball(0.98, SNOW, { at: [0, 0.78, 0], scale: [1, 0.88, 1] }, 14, 9);
    b.ball(0.7, SNOW, { at: [0, 1.78, 0], scale: [1, 0.92, 1] }, 13, 8);
    b.ball(0.52, SNOW, { at: [0, 2.6, 0] }, 13, 8);
    for (const y of [1.55, 1.86]) b.ball(0.085, '#2a2536', { at: [0, y, 0.69 - Math.abs(y - 1.76) * 0.18] }, 6, 4);
    b.ball(0.085, '#2a2536', { at: [0, 1.05, 0.95] }, 6, 4);
    // Schal, Hut mit Band, Rübe, Augen.
    b.ring(0.47, 0.16, TEAM, { at: [0, 2.2, 0], rot: [Math.PI / 2, 0, 0] }, 14, 6);
    b.moving(MOVE.soft, [0.3, 2.2, 0.4], () => {
      b.box(0.28, 0.85, 0.12, TEAM, { at: [0.34, 1.8, 0.62], rot: [-0.12, 0.3, 0.12] });
      b.box(0.3, 0.14, 0.14, '#ffffff', { at: [0.38, 1.46, 0.67], rot: [-0.12, 0.3, 0.12] });
    });
    // Kopf leicht in den Nacken gelegt, damit das Gesicht von schräg oben zu sehen ist.
    b.group({ at: [0, 2.6, 0], rot: [-0.34, 0, 0] }, () => {
      for (const s of [1, -1]) b.eye([s * 0.2, 0.13, 0.46], 0.15, [-0.15, s * 0.38, 0], [-0.1 * s, 0, 0]);
      b.tube(0, 0.1, 0.46, '#ff8a1f', { at: [0, -0.02, 0.7], rot: [Math.PI / 2, 0, 0] }, 7);
      for (const x of [-0.2, -0.1, 0, 0.1, 0.2]) b.ball(0.036, '#2a2536', { at: [x, -0.24 + x * x * 2.4, 0.46] }, 4, 3);
      b.group({ at: [0, 0.41, -0.06], rot: [-0.05, 0, 0.1] }, () => {
        b.tube(0.55, 0.55, 0.08, '#35303f', {}, 14);
        b.tube(0.4, 0.36, 0.56, '#35303f', { at: [0, 0.3, 0] }, 14);
        b.tube(0.4, 0.39, 0.2, TEAM, { at: [0, 0.14, 0] }, 14, true);
        b.slab(heartShape(0.18), 0.05, GOLD, { at: [0.15, 0.14, 0.38], rot: [0, 0.38, 0] }, 0, 3);
      });
    });
    for (const s of [1, -1]) {
      b.tube(0.035, 0.055, 0.85, WOOD_DARK, { at: [s * 0.98, 2.0, 0.08], rot: [0.1, 0, -s * 1.05] }, 5);
      b.tube(0.02, 0.03, 0.28, WOOD_DARK, { at: [s * 1.3, 2.3, 0.1], rot: [0.1, 0, -s * 0.3] }, 4);
      b.ball(0.13, TEAM, { at: [s * 1.36, 2.22, 0.12] }, 7, 5);
    }
  },

  teamfahne(b) {
    b.lathe([[1.28, 0], [1.28, 0.22], [1.0, 0.24], [1.0, 0.46], [0.7, 0.48], [0.68, 0.74], [0, 0.76]], STONE_LIGHT, {}, 16);
    b.tube(1.02, 1.02, 0.09, TEAM, { at: [0, 0.4, 0] }, 16, true);
    b.tube(1.3, 1.3, 0.08, GOLD, { at: [0, 0.17, 0] }, 16, true);
    b.lathe([[0.32, 0.7], [0.2, 0.92], [0.13, 1.05]], GOLD, {}, 10);
    b.tube(0.07, 0.1, 4.1, WOOD, { at: [0, 2.8, 0] }, 8);
    b.lathe([[0.1, 0], [0.24, 0.08], [0.2, 0.2], [0.24, 0.42]], GOLD, { at: [0, 4.82, 0] }, 8);
    b.ball(0.17, GOLD, { at: [0, 5.28, 0] }, 8, 6);
    // Großes Tuch in Spalten, damit es weich weht; Wappen in der Mitte.
    b.moving(MOVE.cloth, [0, 4.0, 0], () => {
      const cols = 10;
      const w = 2.5;
      for (let i = 0; i < cols; i += 1) {
        const x = ((i + 0.5) * w) / cols;
        const hh = 1.55 - i * 0.02 - (i === cols - 1 ? 0.25 : 0);
        b.box(w / cols + 0.005, hh, 0.05, TEAM, { at: [x, 3.95, 0] });
        b.box(w / cols + 0.005, 0.12, 0.07, GOLD, { at: [x, 3.95 + hh / 2, 0] });
        b.box(w / cols + 0.005, 0.12, 0.07, GOLD, { at: [x, 3.95 - hh / 2, 0] });
      }
      b.tube(0.48, 0.48, 0.1, '#fffaf0', { at: [1.2, 3.95, 0], rot: [Math.PI / 2, 0, 0] }, 14);
      b.slab(starShape(5, 0.4, 0.19), 0.14, GOLD, { at: [1.2, 3.95, 0] });
    });
  },

  bude(b) {
    b.box(2.7, 0.14, 2.3, WOOD_DARK, { at: [0, 0.07, -0.1] });
    b.box(2.5, 1.7, 0.12, WOOD, { at: [0, 0.98, -1.1] });
    for (const s of [1, -1]) b.box(0.12, 1.7, 1.9, WOOD, { at: [s * 1.22, 0.98, -0.2] });
    b.box(2.6, 0.78, 0.4, '#c98a4c', { at: [0, 0.52, 0.72] });
    b.box(2.85, 0.1, 0.72, '#e0ab6c', { at: [0, 0.95, 0.74] });
    for (let i = 0; i < 5; i += 1) b.slab(heartShape(0.24), 0.05, i % 2 ? '#e2434f' : GOLD, { at: [-0.96 + i * 0.48, 0.52, 0.94] }, 0, 3);
    for (const x of [-1.24, 1.24]) b.box(0.13, 1.9, 0.13, BEAM, { at: [x, 1.1, 0.86] });
    // Dach mit gestreifter Markise und Schneehaube.
    for (let i = 0; i < 8; i += 1) {
      const x = -1.26 + i * 0.36;
      const c: Paint = i % 2 ? '#fff8f0' : '#d8404c';
      b.box(0.36, 0.1, 1.3, c, { at: [x, 2.28, 0.62], rot: [0.36, 0, 0] });
      b.tube(0.18, 0.18, 0.08, c, { at: [x, 2.03, 1.24], rot: [Math.PI / 2, 0, 0] }, 8);
      b.box(0.36, 0.1, 1.2, c, { at: [x, 2.32, -0.52], rot: [-0.3, 0, 0] });
    }
    b.ball(0.5, SNOW, { at: [-0.4, 2.52, 0.0], scale: [2.1, 0.32, 0.95] }, 10, 5);
    b.ball(0.4, SNOW, { at: [0.75, 2.5, -0.05], scale: [1.5, 0.32, 0.95] }, 9, 5);
    // Lichterkette und Auslage.
    for (let i = 0; i < 7; i += 1) b.ball(0.065, ['#ffd447', '#ff6b6b', '#6cd08a', '#6bb8ff'][i % 4]!, { at: [-1.14 + i * 0.38, 1.86 - Math.sin((i / 6) * Math.PI) * 0.14, 1.0] }, 6, 4);
    for (const [x, c] of [[-0.95, '#c4762c'], [-0.62, '#c4762c'], [-0.3, '#d99a58']] as const) b.ring(0.11, 0.042, c, { at: [x, 1.05, 0.8], rot: [-1.2, 0, 0] }, 8, 5);
    for (const x of [0.15, 0.4, 0.65, 0.92]) {
      b.tube(0.085, 0.07, 0.18, x > 0.5 ? '#6bb8ff' : '#e2434f', { at: [x, 1.09, 0.82] }, 7);
    }
    flag(b, [1.12, 2.35, -0.6], 0.8, 0.6, 0.36);
  },

  lager(b) {
    // Schlafender Bär auf einem Laubbett, daneben Zelt, Baumstumpf und kleines Feuer.
    const fur = '#9a653d';
    const furDark = '#7a4c2c';
    const snout = '#e8c59a';
    b.ball(1.0, '#c99a55', { at: [-0.35, 0.05, 0.1], scale: [1.25, 0.12, 0.95] }, 12, 4);
    b.moving(MOVE.breathe, [-0.45, 0, 0], () => {
      b.ball(0.68, fur, { at: [-0.62, 0.5, -0.05], scale: [1.15, 0.86, 0.95] }, 12, 8);
      b.ball(0.12, furDark, { at: [-1.38, 0.45, -0.1] }, 6, 4);
    });
    b.ball(0.44, fur, { at: [0.3, 0.42, 0.24], scale: [1, 0.92, 1] }, 11, 7);
    for (const z of [0.0, 0.52]) {
      b.ball(0.15, fur, { at: [0.2, 0.8, z + 0.02], scale: [0.6, 1, 1] }, 7, 5);
      b.ball(0.085, snout, { at: [0.26, 0.8, z + 0.02], scale: [0.6, 1, 1] }, 6, 4);
    }
    b.ball(0.22, snout, { at: [0.62, 0.32, 0.34], scale: [1, 0.8, 1] }, 8, 5);
    b.ball(0.075, '#2a2536', { at: [0.82, 0.38, 0.38] }, 6, 4);
    // Geschlossene Augen als kleine Bögen.
    for (const [x, z] of [[0.62, 0.1], [0.5, 0.56]] as const) b.ring(0.085, 0.024, '#2a2536', { at: [x, 0.55, z], rot: [-0.5, 0.75, Math.PI] }, 6, 3, Math.PI);
    b.ball(0.2, furDark, { at: [0.35, 0.14, 0.72], scale: [1.4, 0.7, 0.8], rot: [0, 0.3, 0] }, 7, 4);
    b.ball(0.2, furDark, { at: [-0.75, 0.14, 0.66], scale: [1.3, 0.7, 0.9] }, 7, 4);
    // Schlafmütze.
    b.tube(0.05, 0.34, 0.5, '#6bb8ff', { at: [0.12, 0.95, 0.24], rot: [0.05, 0, 0.75] }, 9);
    b.moving(MOVE.soft, [-0.05, 1.1, 0.24], () => b.ball(0.11, '#ffffff', { at: [-0.12, 1.12, 0.26] }, 6, 5));
    // Zelt.
    b.group({ at: [-0.4, 0, -1.05], rot: [0, 0.25, 0] }, () => {
      b.slab(polyShape([[-0.75, 0], [0.75, 0], [0, 1.25]]), 0.95, '#f2b84b', {});
      b.slab(polyShape([[-0.32, 0], [0.32, 0], [0, 0.85]]), 1.0, WOOD_DARK, {});
      b.box(0.08, 0.08, 1.15, BEAM, { at: [0, 1.25, 0] });
    });
    // Feuerstelle.
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      b.ball(0.12, STONE, { at: [1.12 + Math.sin(a) * 0.32, 0.07, -0.42 + Math.cos(a) * 0.32] }, 5, 3);
    }
    b.tube(0.06, 0.06, 0.5, WOOD_DARK, { at: [1.12, 0.1, -0.42], rot: [Math.PI / 2, 0, 0.6] }, 5);
    b.moving(MOVE.flame, [1.12, 0.08, -0.42], () => {
      b.tube(0, 0.17, 0.5, '#ff8a1f', { at: [1.12, 0.32, -0.42] }, 6);
      b.tube(0, 0.1, 0.32, '#ffe066', { at: [1.12, 0.26, -0.34] }, 5);
    });
    b.slab(roundRect(0.5, 0.5, 0.2), 0.3, WOOD, { at: [1.1, 0.16, 0.75], rot: [Math.PI / 2, 0, 0] }, 0, 3);
  },
};

export function buildStructure(id: StructureId): BufferGeometry {
  const b = new GeoBuilder();
  DRAW[id](b);
  return b.build();
}

/** Baugerüst im Einheitsmaß 1 × 1 × 1 (wird auf Grundfläche und Höhe gestreckt). */
export function buildScaffold(): BufferGeometry {
  const b = new GeoBuilder();
  const e = 0.49;
  for (const x of [-e, e]) for (const z of [-e, e]) b.box(0.03, 1.02, 0.03, '#c08a4e', { at: [x, 0.5, z] });
  for (const y of [0.36, 0.72]) {
    for (const s of [-e, e]) {
      b.box(1.04, 0.02, 0.022, '#d6a463', { at: [0, y, s] });
      b.box(0.022, 0.02, 1.04, '#d6a463', { at: [s, y, 0] });
    }
    b.box(1.02, 0.014, 0.075, '#e6bd80', { at: [0, y + 0.02, e] });
    b.box(0.075, 0.014, 1.02, '#e6bd80', { at: [e, y + 0.02, 0] });
  }
  for (const s of [1, -1]) {
    b.box(1.25, 0.018, 0.018, '#b57e44', { at: [0, 0.36, s * e], rot: [0, 0, s * 0.62] });
    b.box(0.018, 0.018, 1.25, '#b57e44', { at: [s * e, 0.36, 0], rot: [s * 0.62, 0, 0] });
  }
  return b.build();
}
