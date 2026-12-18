import { ICE_FRICTION, type SurfaceProps, type WallTags } from '@brett-und-blatt/physik3d/character';
import {
  voxelCloud,
  voxelFence,
  voxelFlower,
  voxelHouse,
  voxelRock,
  voxelTree,
  type Vec3,
  type VoxelPlatformTheme,
} from '@brett-und-blatt/welt3d/light';
import type { GipfelCourseSpec, GipfelStaticBlock } from './courses';

/*
 * Kurs 5 „Meisterpfad“: ein langer Pfad von links nach rechts in der 2.5D-Seitenansicht, der jede Mechanik des Bewegungskerns
 * (M0–M6) zeigt. Rein Daten, ohne three, React oder Rapier. Die Reihenfolge der Stationen steht in `MEISTERPFAD_STATIONS`
 * (Anfang und Ende in x); `test/meisterpfad.test.ts` läuft jede Station mit Rapier ab.
 *
 *   Start (Wiese) – Eis – zwei Förderbänder (vor, zurück) – Trampolin auf den Absatz – Rückenwind über eine Lücke –
 *   Aufwind-Schacht auf den Aussichtsfelsen – Wandsprung-Schacht – Rutsche – Wandlauf-Wand – Kantenblöcke –
 *   Hecht-Lücke – Leiterturm – bewegte Plattformen und Drehbalken (Serverzeit) – Gipfelbogen.
 */

/** Tiefe aller Blöcke (z von -2,5 bis 2,5). */
export const MP_DEPTH = 5;
export const MP_FALL_Y = -7;

const D = MP_DEPTH;

/** Eine Platte von `x0` bis `x1` mit Oberkante `top` und Dicke `thick`. */
function slab(
  id: string,
  x0: number,
  x1: number,
  top: number,
  theme: VoxelPlatformTheme,
  opts: { thick?: number; look?: string; surface?: SurfaceProps; wall?: WallTags } = {},
): GipfelStaticBlock {
  const thick = opts.thick ?? 2;
  return {
    id,
    center: [(x0 + x1) / 2, top - thick / 2, 0],
    size: [x1 - x0, thick, D],
    theme,
    ...(opts.look ? { look: opts.look } : {}),
    ...(opts.surface ? { surface: opts.surface } : {}),
    ...(opts.wall ? { wall: opts.wall } : {}),
  };
}

/** Bandtempo der Förderbänder (m/s). */
export const MP_BAND_SPEED = 3;
/** Das Band gegen die Laufrichtung ist langsamer (Gehen schafft es). */
export const MP_BAND_BACK_SPEED = 2;
/** Absprunggeschwindigkeit des Trampolins (m/s). */
export const MP_BOUNCE_SPEED = 14;
/** Rückenwind über der Windlücke (m/s², in der Luft) und Aufwind im Schacht (m/s², Schwerkraft 24). */
export const MP_TAILWIND = 24;
export const MP_UPDRAFT = 32;
/** Ebenen (Oberkanten) der Stationen. */
export const MP_LEVEL = {
  start: 0,
  absatz: 5,
  aussicht: 8.5,
  schachtBoden: 3.5,
  schachtRechts: 9.5,
  rutscheUnten: 3.5,
  wandlauf: 7.7,
  kante1: 9.9,
  kante2: 12.5,
  turm: 16.5,
  ziel: 19.5,
} as const;

/** Breite der Hecht-Lücke und der Windlücke (m). */
export const MP_DIVE_GAP = 6;
export const MP_WIND_GAP = 6;
/** Lichte Weite des Wandsprung-Schachts. */
export const MP_SHAFT_WIDTH = 2.5;

/** Anfang und Ende jeder Station in x (zum Abspielen und Beschriften). */
export const MEISTERPFAD_STATIONS = {
  start: [-18, -10],
  eis: [-10, -2],
  baender: [3, 17],
  trampolin: [21, 25],
  wind: [34, 47],
  aufwind: [51, 54.6],
  schacht: [64, 66.5],
  rutsche: [78, 90],
  wandlauf: [99, 101],
  kanten: [111, 122],
  hecht: [130, 136],
  leiter: [147.6, 156],
  bewegung: [156, 185],
  ziel: [185, 196],
} as const;

const blocks: GipfelStaticBlock[] = [
  slab('mp-start', -18, -10, MP_LEVEL.start, 'wiese'),
  slab('mp-eis', -10, -2, MP_LEVEL.start, 'schnee', { look: '#bfe6f2', surface: { friction: ICE_FRICTION } }),
  slab('mp-pad-1', -2, 3, MP_LEVEL.start, 'holz'),
  slab('mp-band-vor', 3, 10, MP_LEVEL.start, 'stein', { look: '#7c8a99', surface: { conveyor: [MP_BAND_SPEED, 0] } }),
  slab('mp-band-rueck', 10, 17, MP_LEVEL.start, 'stein', { look: '#8b7c99', surface: { conveyor: [-MP_BAND_BACK_SPEED, 0] } }),
  slab('mp-pad-2', 17, 21, MP_LEVEL.start, 'stein'),
  slab('mp-trampolin', 21, 25, MP_LEVEL.start, 'holz', { look: '#e0558a', surface: { bounce: MP_BOUNCE_SPEED } }),
  slab('mp-absatz', 26, 34, MP_LEVEL.absatz, 'wiese', { thick: 5 }),
  // Windlücke: Rückenwind trägt den Sprung weiter (Zone unten bei `windZones`).
  slab('mp-wind-vor', 34, 40, MP_LEVEL.absatz, 'stein', { thick: 5 }),
  slab('mp-wind-nach', 40 + MP_WIND_GAP, 51, MP_LEVEL.absatz, 'stein', { thick: 5 }),
  slab('mp-aufwind-boden', 51, 54.6, MP_LEVEL.absatz, 'holz', { thick: 5 }),
  slab('mp-aussicht', 54.6, 64, MP_LEVEL.aussicht, 'wiese', { thick: 6 }),
  // Wandsprung-Schacht: Boden tiefer, links die Aussicht (Wand bis 8,5), rechts der Fels (Wand bis 9,5).
  slab('mp-schacht-boden', 64, 66.5, MP_LEVEL.schachtBoden, 'stein'),
  slab('mp-schacht-rechts', 66.5, 78, MP_LEVEL.schachtRechts, 'stein', { thick: 8 }),
  slab('mp-rutsche-unten', 90, 99, MP_LEVEL.rutscheUnten, 'wiese'),
  // Wandlauf: grüne Kletterwand (Tag), dahinter die Hochfläche.
  slab('mp-wandlauf', 99, 101, MP_LEVEL.wandlauf, 'wiese', { thick: 6, look: '#79b58a', wall: { run: true } }),
  slab('mp-wandlauf-oben', 101, 113, MP_LEVEL.wandlauf, 'holz', { thick: 6 }),
  // Kantenblöcke knapp über der Sprunghöhe: Kante greifen und hochziehen.
  slab('mp-kante-1', 113, 122, MP_LEVEL.kante1, 'stein', { thick: 4 }),
  slab('mp-kante-2', 122, 130, MP_LEVEL.kante2, 'wiese', { thick: 4 }),
  // Hecht-Lücke 6 m, dahinter Platz und der Leiterturm.
  slab('mp-hecht-nach', 130 + MP_DIVE_GAP, 148, MP_LEVEL.kante2, 'holz', { thick: 4 }),
  slab('mp-turm', 148, 156, MP_LEVEL.turm, 'stein', { thick: 6 }),
  // Zielinsel.
  slab('mp-insel', 169, 179, MP_LEVEL.turm, 'schnee', { thick: 3 }),
  slab('mp-ziel', 185, 196, MP_LEVEL.ziel, 'wiese', { thick: 4 }),
];

export const MEISTERPFAD: GipfelCourseSpec = {
  id: 'meisterpfad',
  name: 'Meisterpfad',
  subtitle: 'Eis, Bänder, Trampolin, Wind, Wände, Kanten, Leiter und Hecht – alles in einem Lauf',
  difficulty: 'anspruchsvoll',
  defaultCamera: 'side25d',
  skyColor: '#cfe4f7',
  fogColor: '#cfe4f7',
  spawn: [-15.5, 0.04, 0],
  fallY: MP_FALL_Y,
  goalPos: [190.5, MP_LEVEL.ziel, 0],
  dioramaCenter: [89, 8, 0],
  dioramaDistance: 150,
  blocks,
  bridges: [],
  platforms: [
    // Bewegte Plattformen über die Lücken vor dem Ziel (Lage = Funktion der Serverzeit).
    { id: 'mp-plat-1', size: [3, 0.4, 3], start: [160.0, MP_LEVEL.turm - 0.2, 0], end: [165.0, MP_LEVEL.turm - 0.2, 0], speed: 2, pauseSec: 0.5, phase: 0 },
    { id: 'mp-plat-2', size: [3, 0.4, 3], start: [181.5, MP_LEVEL.turm - 0.2, 0], end: [181.5, MP_LEVEL.ziel - 0.2, 0], speed: 1.6, pauseSec: 0.8, phase: 0.2 },
  ],
  springs: [{ id: 'mp-spring-1', pos: [141.5, MP_LEVEL.kante2, 1.6], boost: 13.4 }],
  checkpoints: [
    { id: 'mp-cp-1', pos: [0.5, MP_LEVEL.start, 0] },
    { id: 'mp-cp-2', pos: [19, MP_LEVEL.start, 0] },
    { id: 'mp-cp-3', pos: [29, MP_LEVEL.absatz, 0] },
    { id: 'mp-cp-4', pos: [58, MP_LEVEL.aussicht, 0] },
    { id: 'mp-cp-5', pos: [72, MP_LEVEL.schachtRechts, 0] },
    { id: 'mp-cp-6', pos: [94, MP_LEVEL.rutscheUnten, 0] },
    { id: 'mp-cp-7', pos: [106, MP_LEVEL.wandlauf, 0] },
    { id: 'mp-cp-8', pos: [127, MP_LEVEL.kante2, 0] },
    { id: 'mp-cp-9', pos: [142, MP_LEVEL.kante2, 0] },
    { id: 'mp-cp-10', pos: [152, MP_LEVEL.turm, 0] },
    { id: 'mp-cp-11', pos: [174, MP_LEVEL.turm, 0] },
  ],
  stars: [
    { id: 'mp-star-1', pos: [-6, 1.2, 0] },
    { id: 'mp-star-2', pos: [13.5, 1.2, 0] },
    { id: 'mp-star-3', pos: [23, 7.2, 0] },
    { id: 'mp-star-4', pos: [43.5, 8.2, 0] },
    { id: 'mp-star-5', pos: [52.8, 10.6, 0] },
    { id: 'mp-star-6', pos: [65.2, 11.5, 0] },
    { id: 'mp-star-7', pos: [84, 9.6, 0] },
    { id: 'mp-star-8', pos: [100, 10.0, 0] },
    { id: 'mp-star-9', pos: [133, 15.0, 0] },
    { id: 'mp-star-10', pos: [152, 18.7, 0] },
    { id: 'mp-star-11', pos: [174, 18.4, 0] },
    { id: 'mp-star-12', pos: [188, 21.4, 0] },
  ],
  riddleGates: [],
  coopSwitches: [],
  windZones: [
    // Rückenwind in der Luft über der Lücke (hilft nur beim Sprung).
    { id: 'mp-wind-luecke', pos: [43, MP_LEVEL.absatz + 3, 0], half: [3.6, 3, D / 2], wind: [MP_TAILWIND, 0, 0] },
    // Aufwind-Schacht: trägt hoch zum Aussichtsfelsen.
    { id: 'mp-wind-auf', pos: [52.8, MP_LEVEL.absatz + 2.2, 0], half: [1.8, 2.2, D / 2], wind: [0, MP_UPDRAFT, 0] },
  ],
  ladders: [
    { id: 'mp-leiter', pos: [147.6, MP_LEVEL.kante2 + 2.2, 0], half: [0.4, 2.2, 1.2], normal: [-1, 0, 0] },
  ],
  bars: [
    // Drehbalken auf der Inselmitte, ein Umlauf in 5 s; niedrig genug zum Überspringen.
    { id: 'mp-balken', pos: [174, MP_LEVEL.turm, 0], half: 2, periodMs: 5000, dir: 1 },
  ],
  ramps: [
    { id: 'mp-rutsche', x0: 78, x1: 90, y0: MP_LEVEL.schachtRechts, y1: MP_LEVEL.rutscheUnten, z0: -D / 2, z1: D / 2, base: 1.5, color: '#9ad0e8', surface: { friction: 0.5, slide: 1 } },
  ],
  signs: [
    { id: 'mp-sign-eis', pos: [-6, 2.0, 0], text: 'Eis' },
    { id: 'mp-sign-band', pos: [10, 2.0, 0], text: 'Bänder' },
    { id: 'mp-sign-tramp', pos: [23, 2.2, 0], text: 'Trampolin' },
    { id: 'mp-sign-wind', pos: [37, 7.2, 0], text: 'Rückenwind' },
    { id: 'mp-sign-schacht', pos: [65.2, 6.2, 0], text: 'Wandsprung' },
    { id: 'mp-sign-wandlauf', pos: [95, 6.0, 0], text: 'Wandlauf' },
    { id: 'mp-sign-kante', pos: [112, 10.2, 0], text: 'Kante' },
    { id: 'mp-sign-hecht', pos: [128, 15.0, 0], text: 'Hecht!' },
    { id: 'mp-sign-leiter', pos: [146, 15.4, 0], text: 'Leiter' },
    { id: 'mp-sign-balken', pos: [174, 18.9, 0], text: 'Drehbalken' },
  ],
  shafts: [{ id: 'mp-schacht', x0: 64, x1: 66.5 + 0, floor: MP_LEVEL.schachtBoden, top: MP_LEVEL.schachtRechts }],
  diveGaps: [{ id: 'mp-hecht', from: [130, MP_LEVEL.kante2, 0], to: [130 + MP_DIVE_GAP, MP_LEVEL.kante2, 0] }],
  checkpointMaxSkip: 0,
  deco: [
    { id: 'mp-tree-1', pos: [-16.5, 0, -1.8], blueprint: voxelTree({ style: 'obst', seed: 501, height: 2.8 }) },
    { id: 'mp-flower-1', pos: [-12, 0, 1.6], blueprint: voxelFlower({ seed: 502, cluster: 4 }) },
    { id: 'mp-fence-1', pos: [-15, 0, -2.2], blueprint: voxelFence({ style: 'holz', segments: 3, segmentLength: 1.1, seed: 503 }) },
    { id: 'mp-rock-1', pos: [20, 0, -1.9], blueprint: voxelRock({ style: 'klippe', mossy: true, seed: 504, size: 1.1 }) },
    { id: 'mp-tree-2', pos: [31, MP_LEVEL.absatz, -1.8], blueprint: voxelTree({ style: 'tanne', seed: 505, height: 2.7 }) },
    { id: 'mp-tree-3', pos: [60, MP_LEVEL.aussicht, -1.8], blueprint: voxelTree({ style: 'tanne', seed: 506, height: 2.9 }) },
    { id: 'mp-rock-2', pos: [75, MP_LEVEL.schachtRechts, -1.9], blueprint: voxelRock({ style: 'rund', mossy: true, seed: 507, size: 1.0 }) },
    { id: 'mp-flower-2', pos: [96, MP_LEVEL.rutscheUnten, 1.7], blueprint: voxelFlower({ seed: 508, cluster: 4, color: '#f2c144' }) },
    { id: 'mp-tree-4', pos: [110, MP_LEVEL.wandlauf, -1.8], blueprint: voxelTree({ style: 'obst', seed: 509, height: 2.6 }) },
    { id: 'mp-fence-2', pos: [138, MP_LEVEL.kante2, -2.2], blueprint: voxelFence({ style: 'stein', segments: 3, segmentLength: 1.1, seed: 510 }) },
    { id: 'mp-house', pos: [192.5, MP_LEVEL.ziel, -1.2], yaw: Math.PI, blueprint: voxelHouse({ floors: 1, width: 3.0, depth: 2.2, warmWindows: true, chimney: true, seed: 511 }) },
    { id: 'mp-cloud-1', pos: [8, 6.5, -6], blueprint: voxelCloud({ seed: 512, width: 3.6 }) },
    { id: 'mp-cloud-2', pos: [62, 14.5, -6.2], blueprint: voxelCloud({ seed: 513, width: 3.9 }) },
    { id: 'mp-cloud-3', pos: [118, 20, -6], blueprint: voxelCloud({ seed: 514, width: 3.7 }) },
    { id: 'mp-cloud-4', pos: [166, 25, -6.4], blueprint: voxelCloud({ seed: 515, width: 4.0 }) },
  ],
};

export type { Vec3 };
