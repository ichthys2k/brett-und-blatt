import type { KenneyRotY, KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import type { GipfelCourseSpec, GipfelStaticBlock } from './courses';
import { kenneySolidBlocks, type GipfelKenneyPart } from './kenney';

/*
 * Kurs 8 „Dorfplatz“ (#1851, Etappe C des Kenney-Umbaus): ein kleiner, frei begehbarer Dorfplatz (gut 40 × 40 m) ganz aus
 * Kenney-Teilen, als Probe für den späteren Umbau des Voxel-Dorfs. Pflasterplatz mit Brunnen in der Mitte, ringsum
 * Fachwerkhäuser (Fantasy Town Kit), ein Markt mit drei Ständen und Auslagen (Fantasy Town Kit und Mini Shop), im Norden
 * Burgmauer mit Tor (Castle Kit), dazu Bäume, Laternen, Bänke, Zäune und Blumen (auch aus dem Platformer Kit).
 *
 * Aufgabe in der Laufleiste: zum Brunnen, dann die drei Marktstände, dann zum Burgtor. Häuser, Mauer, Türme, Brunnen und
 * Marktstände haben Kollision (je Haus eine Box über den Grundriss, sonst die Manifest-Box), kleine Deko keine. Ein
 * unsichtbarer Rand hält die Figur auf dem Platz. Kinderregeln wie überall: kein Schaden, Sturz = sanfter Rücksprung.
 * Rein Daten, ohne three, React oder Rapier; `test/dorfplatz.test.ts` läuft die Aufgabe mit Rapier ab.
 */

const TOWN = 'fantasy-town-kit';
const CASTLE = 'castle-kit';
const SHOP = 'mini-shop';
const PLATFORMER = 'platformer-kit';

/** Fantasy-Town-Teile sind 1 m groß gebaut; mit 2,4 ist ein Stockwerk 2,4 m hoch und die Tür passt zur 1,4 m großen Figur. */
export const DP_TOWN_SCALE = 2.4;
/** Castle-Kit-Mauer: 3 m breit, knapp 4 m hoch. */
export const DP_CASTLE_SCALE = 3;
/** Rand des Pflasters (Platzmitte 0, 0). */
export const DP_PLAZA_HALF = 14.4;
/** Unsichtbarer Rand der begehbaren Fläche. */
export const DP_BOUND_HALF = 21;
export const DP_FALL_Y = -6;

const F = DP_TOWN_SCALE;
const parts: GipfelKenneyPart[] = [];
const extraBlocks: GipfelStaticBlock[] = [];

function put(kit: string, model: string, pos: KenneyVec3, rotY: KenneyRotY = 0, scale: number | KenneyVec3 = F, solid = false): void {
  parts.push({ kit, model, pos, rotY, scale, ...(solid ? { solid: true } : {}) });
}

function rot(r: number): KenneyRotY {
  return ((((r % 360) + 360) % 360) as KenneyRotY);
}

function hiddenBlock(id: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): GipfelStaticBlock {
  return { id, center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], size: [x1 - x0, y1 - y0, z1 - z0], theme: 'stein', hidden: true };
}

// ---------------------------------------------------------------------------------------------------------------
// Boden: Wiese (Castle-Kit-Boden, 6-m-Platten) und Pflaster (Fantasy-Town-Straße, 2,4-m-Platten) knapp darüber.

const GRASS_TILE = 6;
for (let gx = -3; gx <= 3; gx += 1) {
  for (let gz = -3; gz <= 3; gz += 1) put(CASTLE, 'ground', [gx * GRASS_TILE, -0.03, gz * GRASS_TILE], 0, GRASS_TILE);
}

/** Pflasterplatte mit Oberkante knapp über 0 (Platte 0,03 hoch, mal 2,4). */
function pave(x: number, z: number): void {
  put(TOWN, 'road', [x, -0.067, z]);
}
const tiles = Math.round((DP_PLAZA_HALF * 2) / F);
for (let i = 0; i < tiles; i += 1) {
  for (let k = 0; k < tiles; k += 1) pave(-DP_PLAZA_HALF + F / 2 + i * F, -DP_PLAZA_HALF + F / 2 + k * F);
}
// Weg vom Südeingang und zum Burgtor.
for (const z of [15.6, 18, 20.4]) for (const x of [-1.2, 1.2]) pave(x, z);
pave(-1.2, -15.6);
pave(1.2, -15.6);

// Eine Kollisionsplatte für den ganzen Boden (Oberkante 0).
extraBlocks.push(hiddenBlock('dp-boden', -DP_BOUND_HALF - 1, DP_BOUND_HALF + 1, -1, 0, -DP_BOUND_HALF - 1, DP_BOUND_HALF + 1));

// ---------------------------------------------------------------------------------------------------------------
// Fachwerkhäuser aus Wandplatten: jede Platte sitzt an der +x-Seite ihrer Zelle; die Drehung wählt die Seite
// (0 = +x, 90 = −z, 180 = −x, 270 = +z). Vorderseite eines Hauses ist lokal +z.

interface HouseSpec {
  id: string;
  /** Mitte des Grundrisses. */
  x: number;
  z: number;
  /** Zellen entlang lokal x (Traufseite) und z (Giebelseite). */
  w: number;
  d: number;
  floors: number;
  /** Drehung des ganzen Hauses: 0 = Vorderseite nach Süden (+z), 90 = Osten, 180 = Norden, 270 = Westen. */
  facing: KenneyRotY;
  /** Zelle der Haustür auf der Vorderseite (Standard Mitte). */
  door?: number;
}

/** Lokale Zellmitte (lx, lz) → Welt, gedreht wie three.js `rotation.y`. */
function toWorld(h: HouseSpec, lx: number, lz: number): [number, number] {
  const a = (h.facing * Math.PI) / 180;
  const c = Math.round(Math.cos(a));
  const s = Math.round(Math.sin(a));
  return [h.x + lx * c + lz * s, h.z - lx * s + lz * c];
}

function house(h: HouseSpec): void {
  const door = h.door ?? Math.floor(h.w / 2);
  const cell = (i: number, n: number) => (i - (n - 1) / 2) * F;
  const panel = (model: string, lx: number, lz: number, side: number, y: number) => {
    const [wx, wz] = toWorld(h, lx, lz);
    put(TOWN, model, [wx, y, wz], rot(side + h.facing));
  };
  for (let f = 0; f < h.floors; f += 1) {
    const y = f * F;
    // Vorderseite (+z) und Rückseite (−z).
    for (let i = 0; i < h.w; i += 1) {
      const lx = cell(i, h.w);
      const front = f === 0 ? (i === door ? 'wall-wood-door' : 'wall-wood-window-shutters') : i % 2 === 0 ? 'wall-wood-window-shutters' : 'wall-wood-detail-cross';
      panel(front, lx, cell(h.d - 1, h.d), 270, y);
      panel(f === 0 ? 'wall-wood' : 'wall-wood-detail-cross', lx, cell(0, h.d), 90, y);
    }
    // Giebelseiten (±x).
    for (let k = 0; k < h.d; k += 1) {
      const lz = cell(k, h.d);
      const side = f === 0 ? 'wall-wood' : 'wall-wood-detail-cross';
      panel(side, cell(h.w - 1, h.w), lz, 0, y);
      panel(side, cell(0, h.w), lz, 180, y);
    }
  }
  // Satteldach: First entlang lokal x, je Zellreihe eine Dachfläche; Giebeldreiecke an beiden Enden.
  const top = h.floors * F;
  for (let i = 0; i < h.w; i += 1) {
    for (let k = 0; k < h.d; k += 1) {
      const lx = cell(i, h.w);
      const lz = cell(k, h.d);
      const [wx, wz] = toWorld(h, lx, lz);
      put(TOWN, 'roof-high', [wx, top, wz], rot((k >= h.d / 2 ? 90 : 270) + h.facing));
    }
  }
  // Das Giebeldreieck steigt (Drehung 0) nach lokal +z an. Für die andere Richtung dreht man es um 180° und verschiebt die
  // Zellmitte um 0,9 Zellen, damit die Platte wieder an derselben Außenkante sitzt.
  const xe = cell(h.w - 1, h.w);
  const xw = cell(0, h.w);
  for (let k = 0; k < h.d; k += 1) {
    const lz = cell(k, h.d);
    if (k >= h.d / 2) {
      panel('wall-wood-slope', xe + 0.9 * F, lz, 180, top);
      panel('wall-wood-slope', xw, lz, 180, top);
    } else {
      panel('wall-wood-slope', xe, lz, 0, top);
      panel('wall-wood-slope', xw - 0.9 * F, lz, 0, top);
    }
  }
  // Kollision: Grundriss über alle Stockwerke und das Dach.
  const halfW = (h.w * F) / 2;
  const halfD = (h.d * F) / 2;
  const turned = h.facing === 90 || h.facing === 270;
  const hx = turned ? halfD : halfW;
  const hz = turned ? halfW : halfD;
  extraBlocks.push(hiddenBlock(`dp-haus-${h.id}`, h.x - hx, h.x + hx, 0, top + 1.1 * F, h.z - hz, h.z + hz));
}

/** Häuser rund um den Platz; Vorderseite jeweils zum Brunnen. */
export const DP_HOUSES: readonly HouseSpec[] = [
  // Westseite (Vorderseite nach Osten).
  { id: 'west-1', x: -16.8, z: -9.6, w: 3, d: 2, floors: 2, facing: 90 },
  { id: 'west-2', x: -16.8, z: 0, w: 3, d: 2, floors: 3, facing: 90 },
  { id: 'west-3', x: -16.8, z: 9.6, w: 3, d: 2, floors: 2, facing: 90, door: 0 },
  // Südseite beiderseits des Eingangs (Vorderseite nach Norden).
  { id: 'sued-1', x: -9.6, z: 16.8, w: 3, d: 2, floors: 2, facing: 180 },
  { id: 'sued-2', x: 9.6, z: 16.8, w: 3, d: 2, floors: 2, facing: 180, door: 2 },
  // Ostseite hinter dem Markt (Vorderseite nach Westen).
  { id: 'ost-1', x: 16.8, z: -8.4, w: 2, d: 2, floors: 3, facing: 270, door: 0 },
  { id: 'ost-2', x: 16.8, z: 4.8, w: 3, d: 2, floors: 2, facing: 270 },
];
for (const h of DP_HOUSES) house(h);

// ---------------------------------------------------------------------------------------------------------------
// Burgmauer mit Tor im Norden (Castle Kit). Die Mauer ist 3 m tief; ihre Südseite liegt bei z = −16,5.

const C = DP_CASTLE_SCALE;
export const DP_WALL_Z = -18;
for (const x of [-18, -15, -12, -9, -6, 6, 9, 12, 15, 18]) put(CASTLE, 'wall', [x, 0, DP_WALL_Z], 0, C, true);
// Zwei Tortürme (Sockel und Dach) und das Tor dazwischen.
for (const x of [-3, 3]) {
  put(CASTLE, 'tower-square-base', [x, 0, DP_WALL_Z], 0, C, true);
  put(CASTLE, 'tower-square-top-roof-high', [x, 1.01 * C, DP_WALL_Z], 0, C);
}
put(CASTLE, 'gate', [0, 0, DP_WALL_Z], 90, C, true);

// ---------------------------------------------------------------------------------------------------------------
// Brunnen in der Mitte (2 m im Kit, hier 6 m Durchmesser, gut 1,4 m hoch: man kann auf den Rand springen).

export const DP_FOUNTAIN_SCALE = 3;
put(TOWN, 'fountain-round-detail', [0, 0, 0], 0, DP_FOUNTAIN_SCALE, true);

// ---------------------------------------------------------------------------------------------------------------
// Markt auf der Ostseite: drei Stände mit Auslagen aus dem Mini Shop (Vorderseite nach Westen, zum Brunnen), in der
// Reihenfolge der Fahnen von Süd nach Nord, sodass der Weg Brunnen → Stände → Burgtor ohne Umweg verläuft.

export const DP_STALLS: readonly { id: string; z: number; model: string; ware: string }[] = [
  { id: 'dp-stand-kasse', z: 7.2, model: 'stall-red', ware: 'cash-register' },
  { id: 'dp-stand-korb', z: 0.6, model: 'stall-green', ware: 'shopping-basket' },
  { id: 'dp-stand-obst', z: -6, model: 'stall-red', ware: 'display-fruit' },
];
export const DP_STALL_X = 10.8;
for (const s of DP_STALLS) {
  put(TOWN, s.model, [DP_STALL_X, 0, s.z], 90, F, true);
  put(SHOP, s.ware, [DP_STALL_X - 2.2, 0, s.z], 270, 1.6);
}
put(SHOP, 'display-fruit', [DP_STALL_X - 1.6, 0, 3.4], 0, 1.6);

// ---------------------------------------------------------------------------------------------------------------
// Deko: Laternen, Bänke, Bäume, Zäune, Blumen (ohne Kollision bis auf die Baumstämme nicht nötig).

for (const [x, z] of [
  [-12.6, -12.6],
  [12.6, -12.6],
  [-12.6, 12.6],
  [12.6, 12.6],
  [-3.4, 14.8],
  [3.4, 14.8],
  [-5.6, -14.6],
  [5.6, -14.6],
] as const) {
  put(TOWN, 'lantern', [x, 0, z]);
}
// Bänke schräg um den Brunnen, Sitzfläche zum Brunnen.
put(TOWN, 'stall-bench', [-6.2, 0, -4.4], 0);
put(TOWN, 'stall-bench', [-6.2, 0, 4.4], 0);
put(TOWN, 'stall-bench', [-3.2, 0, -7], 90);
put(TOWN, 'stall-bench', [3.2, 0, -7], 90);
// Bäume in den Ecken und zwischen den Häusern.
for (const [x, z, m] of [
  [-19.2, -14.6, 'tree-high-round'],
  [19.2, -14.6, 'tree-high-round'],
  [-17.4, 14.6, 'tree-pine'],
  [17.4, 14.4, 'tree-high-round'],
  [-11.4, -11.4, 'tree-pine'],
  [-11.4, 11.4, 'tree-high-round'],
  [17, -1.8, 'tree-pine'],
  [-19.8, 19.8, 'tree-high-round'],
  [19.8, 19.8, 'tree-pine'],
] as const) {
  // Laubbäume aus dem Fantasy Town Kit, Tannen aus dem Platformer Kit (dort 2 m hoch, hier gut 5 m).
  if (m === 'tree-pine') put(PLATFORMER, m, [x, 0, z], 0, 2.7);
  else put(TOWN, m, [x, 0, z]);
}
// Zäune: kleine Gärten an den Südhäusern und am Südrand.
for (const x of [-14.4, -12, -4.8]) put(TOWN, 'fence', [x, 0, 20.6], 90);
for (const x of [4.8, 12, 14.4]) put(TOWN, 'fence', [x, 0, 20.6], 90);
for (const z of [15.6, 18]) {
  put(TOWN, 'fence', [-3.6, 0, z], 0);
  put(TOWN, 'fence', [3.6, 0, z], 180);
}
// Blumen aus dem Platformer Kit.
for (const [x, z] of [
  [-3.2, 3.6],
  [3.2, 3.6],
  [-4.6, 17.2],
  [4.6, 17.2],
  [-13.4, -2.4],
  [-13.4, 7.2],
  [13.8, 10.4],
] as const) {
  put(PLATFORMER, 'flowers', [x, 0, z], 0, 1.4);
}
for (const [x, z] of [
  [-8.4, -15],
  [8.4, -15],
] as const) {
  put(PLATFORMER, 'flowers', [x, 0, z], 0, 1.4);
}

// ---------------------------------------------------------------------------------------------------------------
// Unsichtbarer Rand (6 m hoch, an der Mauer 9 m), damit niemand vom Platz fällt.

const B = DP_BOUND_HALF;
extraBlocks.push(
  hiddenBlock('dp-rand-west', -B - 1, -B, 0, 6, -B - 1, B + 1),
  hiddenBlock('dp-rand-ost', B, B + 1, 0, 6, -B - 1, B + 1),
  hiddenBlock('dp-rand-sued', -B - 1, B + 1, 0, 6, B, B + 1),
  // Im Norden direkt hinter der Mauer, damit niemand vom Wehrgang nach draußen fällt.
  hiddenBlock('dp-rand-nord', -B - 1, B + 1, 0, 9, DP_WALL_Z - 2.5, DP_WALL_Z - 1.5),
);

// Weg zum Ziel: Fahnen vor dem Brunnen und vor jedem Marktstand, Ziel am Burgtor.
const CHECKPOINTS = [
  { id: 'dp-cp-brunnen', pos: [0, 0, 4.4] as const },
  ...DP_STALLS.map((s) => ({ id: `dp-cp-${s.id.slice(9)}`, pos: [DP_STALL_X - 4, 0, s.z] as const })),
];

export const DORFPLATZ: GipfelCourseSpec = {
  id: 'dorfplatz',
  parMs: 25_000,
  surround: 'wiese',
  name: 'Dorfplatz',
  subtitle: 'Brunnen, Markt und Burgtor: ein Dorfplatz aus dem Kenney-Baukasten',
  difficulty: 'leicht',
  defaultCamera: 'third',
  skyColor: '#cfe9fb',
  fogColor: '#dcefff',
  spawn: [0, 0.04, 19.2],
  fallY: DP_FALL_Y,
  goalPos: [0, 0, -15.2],
  dioramaCenter: [0, 1, 0],
  dioramaDistance: 52,
  kenney: parts,
  blocks: [...extraBlocks, ...kenneySolidBlocks(parts, 'dp-teil')],
  bridges: [],
  platforms: [],
  // Sprungfeder an der Mauer: hinauf auf den Wehrgang zum Stern.
  springs: [{ id: 'dp-spring-mauer', pos: [-10.5, 0, -14.6], boost: 13.4 }],
  checkpoints: CHECKPOINTS.map((c) => ({ id: c.id, pos: [...c.pos] })),
  stars: [
    { id: 'dp-star-1', pos: [0, 2.6, 0] },
    { id: 'dp-star-3', pos: [-12.6, 1.2, -6] },
    { id: 'dp-star-4', pos: [7.2, 1.2, -10.8] },
    { id: 'dp-star-6', pos: [-10.5, 4.9, -17.4] },
    { id: 'dp-star-7', pos: [0, 1.2, 12] },
  ],
  riddleGates: [],
  coopSwitches: [],
  signs: [{ id: 'dp-sign-start', pos: [-5.2, 2.2, 15.6], text: 'Dorfplatz' }],
  checkpointMaxSkip: 0,
  deco: [],
};
