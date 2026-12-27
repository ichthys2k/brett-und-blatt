import { Rng } from '@brett-und-blatt/engine';
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { CELL, FLOOR, KenneyBau, deck, house, wall } from '../bau/kenney';
import { erect, type Building } from '../bau/orte';
import { setBuildings, type MapSpec, type Tree } from '../map';
import { sampleField, setRelief, type HeightField } from '../relief';
import { VB_HALF_W, VB_OUT_TO } from '../modi';

/*
 * Der Schneekessel: kleine, von Hand gebaute Karte der Spielart „Arena“. Ein Talkessel von gut 85 m, ringsum ein Steilhang, darin eine
 * Burg auf ihrem Hügel, drei Häuser mit Innenräumen, ein Weihnachtsmarkt in der Senke und eine Schneefestung. Gelände, Bauten und
 * Bäume entstehen auf jedem Gerät gleich aus diesen Zahlen; nichts davon reist im Rahmen mit. x zeigt nach Osten, z nach Süden.
 */

export const ARENA_ID = 'schneekessel';
/** Derselbe Kessel für „Völkerball“: in der Mitte eine ebene, freie Wiese für das Feld. */
export const VOELKER_ID = 'schneekessel-wiese';
/** So weit (halbe Breite und Tiefe) ist die Wiese eben und ohne Hindernisse. */
const MEADOW = { x: VB_HALF_W + 1.5, z: VB_OUT_TO + 1.3 };
const onMeadow = (x: number, z: number, r = 0): boolean => Math.abs(x) < MEADOW.x + r && Math.abs(z) < MEADOW.z + r;
/** Kantenlänge des Spielfelds; begehbar ist nur der Kessel darin. */
const SIZE = 100;
/** Höhenfeld: 2,5 m wie das feinste Gelände-Netz, damit Boden und Bild übereinstimmen. */
const STEP = 2.5;
const REACH = 300;
const BASE = 70;

const step01 = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Eingeebneter Baugrund: halbe Breiten, Höhe über `BASE` und wie weit die Böschung ausläuft. */
interface Pad {
  x: number;
  z: number;
  hw: number;
  hd: number;
  y: number;
  soft: number;
}
const CASTLE: Pad = { x: 0, z: -26, hw: 11.5, hd: 9, y: 2.6, soft: 7 };
const LODGE: Pad = { x: -31, z: -3, hw: 6, hd: 9, y: 0.6, soft: 5 };
const TIMBER: Pad = { x: 30, z: 6, hw: 6.5, hd: 9, y: 1, soft: 5 };
const BARN: Pad = { x: 25, z: -20, hw: 9, hd: 6, y: 0.4, soft: 5 };
const CABIN: Pad = { x: -21, z: 24, hw: 6, hd: 6, y: 1.2, soft: 5 };
const FORT: Pad = { x: 4, z: 30, hw: 7.5, hd: 6, y: 1.4, soft: 5 };
const PADS: readonly Pad[] = [CASTLE, LODGE, TIMBER, BARN, CABIN, FORT];

/** Abstand der Kesselwand von der Mitte: kein Kreis, sondern ein ausgebuchtetes Tal. */
const rimAt = (a: number): number => 43 + 1.6 * Math.sin(3 * a + 0.7) + 1.1 * Math.sin(5 * a + 2);

function shapeAt(x: number, z: number, meadow: boolean): number {
  const d = Math.hypot(x, z);
  // Sanfte Wellen, die Senke des Markts und zwei Rodelhügel.
  let y = 0.35 * Math.sin(x * 0.16 + 1) * Math.cos(z * 0.13) + 0.25 * Math.sin((x - z) * 0.09);
  y -= 2.4 * (1 - step01(8, 17, d));
  for (const [hx, hz, r, h] of [[-25, -25, 13, 5], [23, 27, 13, 4.6], [-9, 14, 7, 1.3], [14, -9, 6, 1.1]] as const) {
    const q = ((x - hx) ** 2 + (z - hz) ** 2) / (r * r);
    if (q < 1) y += h * (1 - q) ** 2;
  }
  for (const p of PADS) {
    const out = Math.hypot(Math.max(0, Math.abs(x - p.x) - p.hw), Math.max(0, Math.abs(z - p.z) - p.hd));
    if (out < p.soft) y += (p.y - y) * (1 - step01(0, p.soft, out));
  }
  if (meadow) y *= step01(0, 3, Math.hypot(Math.max(0, Math.abs(x) - MEADOW.x), Math.max(0, Math.abs(z) - MEADOW.z)));
  const a = Math.atan2(z, x);
  const over = d - rimAt(a);
  if (over > 0) {
    // Erst eine kurze Böschung, dann steil hinauf auf die Hochfläche mit fernen Kuppen.
    y += Math.min(over, 14) * 1.35 + 2.4 * step01(0, 6, over) + 5 * step01(12, 40, over);
    const far = step01(30, 200, over);
    y += far * (34 + 26 * Math.sin(3 * a + 1.3) + 16 * Math.sin(7 * a) + 9 * Math.sin(x * 0.035) * Math.cos(z * 0.031));
  }
  return y;
}

function field(meadow: boolean): HeightField {
  const n = (REACH / STEP) * 2 + 1;
  const data = new Float32Array(n * n);
  let max = 0;
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const y = BASE + shapeAt(-REACH + i * STEP, -REACH + j * STEP, meadow);
      data[j * n + i] = y;
      max = Math.max(max, y);
    }
  }
  return { w: n, h: n, step: STEP, x0: -REACH, z0: -REACH, data, max };
}

export interface ArenaBuilt {
  map: MapSpec;
  buildings: readonly Building[];
  /** Alles, was die Darstellung zusammengefasst zeichnet. */
  placements: readonly KenneyPlacement[];
  /** Bäume (auch die am Rand oben, die nur Kulisse sind); sie werden instanziert gezeichnet. */
  trees: readonly KenneyPlacement[];
}

const HOLIDAY = 'holiday-kit';
const TOWN = 'fantasy-town-kit';
const CASTLE_KIT = 'castle-kit';
const PLATFORM = 'platformer-kit';

/* ---------- Bauwerke ---------- */

/** Mauermaß der Burg. */
const Q = 2.5;
const RAMPART = 1.18 * Q;

/** Burg: 7 × 5 Mauerfelder um einen Hof, Tor im Süden und Westen, zwei Treppen auf den Wehrgang. */
function castle(b: KenneyBau): void {
  const seg = (i: number, j: number, side: number): void => void b.put(CASTLE_KIT, 'wall-half', [i * Q, 0, j * Q], (side + 2) % 4, Q);
  for (let i = -2; i <= 2; i += 1) {
    seg(i, -2, 3);
    if (i !== 0) seg(i, 2, 1);
  }
  for (let j = -1; j <= 1; j += 1) {
    if (j !== 0) seg(-3, j, 2);
    seg(3, j, 0);
  }
  for (const i of [-3, 3]) {
    b.put(CASTLE_KIT, 'tower-square', [i * Q, 0, 2 * Q], 0, Q);
    b.put(CASTLE_KIT, 'tower-square-base', [i * Q, 0, -2 * Q], 0, Q).put(CASTLE_KIT, 'tower-square-mid-windows', [i * Q, Q, -2 * Q], 0, Q).put(CASTLE_KIT, 'tower-square-top-roof-high', [i * Q, 2 * Q, -2 * Q], 0, Q);
    b.put(CASTLE_KIT, 'flag', [i * Q, 1.2 * Q, 2 * Q], 0, 2.6);
  }
  // Holzbrücken über den Toren.
  b.put(TOWN, 'planks', [0, RAMPART - 0.18, 2 * Q], 0, [Q + 0.3, 3, Q]).put(TOWN, 'planks', [-3 * Q, RAMPART - 0.18, 0], 0, [Q, 3, Q + 0.3]);
  // Zwei Treppen: aus dem Hof auf die Nordmauer und auf die Ostmauer.
  b.put(CASTLE_KIT, 'stairs-stone-square', [0.3 * Q, 0, -1.5 * Q + 1.95], 2, [7.5, RAMPART / 0.67, 4.75]);
  b.put(CASTLE_KIT, 'stairs-stone-square', [2.5 * Q - 1.95, 0, 0.35 * Q], 3, [7.5, RAMPART / 0.67, 4.75]);
  // Deckung auf dem Wehrgang und im Hof.
  for (const [x, z, t] of [[-1.6 * Q, 2.12 * Q, 0], [1.6 * Q, 2.12 * Q, 0], [3.12 * Q, -0.9 * Q, 1], [-3.12 * Q, 1.05 * Q, 1], [-0.8 * Q, -2.12 * Q, 0]] as const) b.put(PLATFORM, 'block-snow', [x, RAMPART, z], t, [1.5, 1.1, 0.7]);
  b.put(PLATFORM, 'crate-strong', [-1.6 * Q, 0, -0.9 * Q], 0, 2.2).put(PLATFORM, 'crate', [-1.05 * Q, 0, -1 * Q], 0, 2.2).put(PLATFORM, 'crate', [-1.6 * Q, 1.32, -0.9 * Q], 0, 2);
  b.put(PLATFORM, 'barrel', [-0.9 * Q, 0, 1.05 * Q], 0, 2.4).put(PLATFORM, 'barrel', [-1.55 * Q, 0, 1.1 * Q], 0, 2.4);
  b.put(HOLIDAY, 'snowman-hat', [-1.3 * Q, 0, 0.55 * Q], 0, 1.9);
  for (const i of [-1, 1]) b.put(HOLIDAY, 'nutcracker', [i * 0.95 * Q, 0, 2.75 * Q], 0, 2.6).put(HOLIDAY, 'lights-colored', [i * 1.5 * Q, RAMPART - 0.9, 2.56 * Q], 0, 2.5);
}

/** Blockhaus mit zwei Stuben: drei Türen und eine Tür dazwischen. */
function lodge(b: KenneyBau): void {
  house(b, 'log', 4, [{ north: '#WD#', south: '#VW#', west: 'W#', east: '#D' }], 0);
  deck(b, -6, 6, -3, 3, CELL);
  wall(b, 'log', 'D', -1.5, 0, -1.5, 0);
  wall(b, 'log', '#', -1.5, 0, 1.5, 0);
  b.put(HOLIDAY, 'bench', [-4.9, FLOOR, -1.9], 1, 1.7).put(PLATFORM, 'crate', [-2.5, FLOOR, 2.05], 0, 2.2).put(HOLIDAY, 'present-a-cube', [-4.7, FLOOR, 1.9], 0, 2.2);
  b.put(PLATFORM, 'barrel', [5, FLOOR, -2], 0, 2.2).put(PLATFORM, 'crate-strong', [2.1, FLOOR, 1.7], 0, 2);
}

/** Kleine Hütte mit einer Stube und zwei Türen über Eck. */
function cabin(b: KenneyBau): void {
  house(b, 'log', 2, [{ north: 'KD', south: 'W#', west: 'D#', east: '#W' }], 0);
  deck(b, -3, 3, -3, 3, CELL);
  b.put(HOLIDAY, 'bench', [1.7, FLOOR, 1.9], 0, 1.6).put(PLATFORM, 'crate', [-1.9, FLOOR, 2], 0, 2);
}

/** Zweistöckiges Fachwerkhaus: unten zwei breite Eingänge, Treppe nach oben, Balkon nach Süden. */
function timber(b: KenneyBau): void {
  house(b, 'stone', 4, [
    { north: 'W##W', south: '#>#W', west: '#<', east: '>#' },
    { north: 'WW#W', south: 'W><W', west: 'WW', east: 'W#' },
  ], 3);
  // Zwischendecke mit Treppenloch über den hinteren Feldern 2 bis 3 (x 0 bis 3).
  deck(b, -6, 0, -3, 3, CELL);
  deck(b, 3, 6, -3, 3, CELL);
  deck(b, 0, 3, -1.15, 3, CELL);
  deck(b, -6, 6, -3, 3, 2 * CELL);
  b.put(TOWN, 'stairs-wide-wood', [1, FLOOR, -1.95], 0, [4, CELL - FLOOR, 1.5]);
  // Balkon auf Pfosten.
  deck(b, -3, 3, 3, 4.9, CELL);
  for (const x of [-2.8, 2.8]) b.put(TOWN, 'pillar-wood', [x, 0, 4.7], 0, [2.4, CELL - 0.18, 2.4]);
  for (const x of [-1.5, 1.5]) b.put(TOWN, 'fence', [x, CELL, 4.9 - 0.5 * CELL], 1, CELL);
  b.put(PLATFORM, 'crate-strong', [-4.8, FLOOR, 1.9], 0, 2).put(PLATFORM, 'barrel', [4.9, FLOOR, -2], 0, 2.2).put(HOLIDAY, 'bench', [-4.7, FLOOR, -1.8], 1, 1.7);
  b.put(HOLIDAY, 'bench', [-4.6, CELL, -2], 0, 1.6).put(PLATFORM, 'crate', [4.9, CELL, 2], 0, 2.2).put(HOLIDAY, 'present-b-round', [-4.9, CELL, 1.9], 0, 2.4);
}

/** Scheune mit Toren an beiden Enden und Seitentür. */
function barn(b: KenneyBau): void {
  house(b, 'wood', 4, [{ north: '#W#W', south: 'W<#W', west: '><', east: '><' }]);
  for (const [x, z, s] of [[-3.6, -2, 2.4], [-2.3, -2.1, 2.2], [3.9, -1.9, 2.4], [2.6, 2, 2.4]] as const) b.put(PLATFORM, 'crate-strong', [x, FLOOR, z], 0, s);
  b.put(PLATFORM, 'crate', [-3.6, FLOOR + 1.44, -2], 0, 2.2).put(PLATFORM, 'barrel', [-4.6, FLOOR, 2.1], 0, 2.2);
}

/** Schneefestung: ein offenes Rund aus Schneeblöcken mit drei Lücken, Schneemänner als Wachen. */
function fort(b: KenneyBau): void {
  const long = (x: number, z: number, t: number, h = 1.35): void => void b.put(PLATFORM, 'block-snow-long', [x, 0, z], t, [1.5, h, 1]);
  const cube = (x: number, z: number, h: number): void => void b.put(PLATFORM, 'block-snow', [x, 0, z], 0, [1.25, h, 1.25]);
  long(-3.6, -4.4, 0);
  long(3.6, -4.4, 0);
  long(-3.4, 4.4, 0);
  long(3.4, 4.4, 0);
  long(-6.4, -1.4, 1);
  long(6.4, 1.4, 1);
  for (const [x, z] of [[-6.4, -4.4], [6.4, -4.4], [-6.4, 4.4], [6.4, 4.4]] as const) cube(x, z, 2.3);
  long(0.4, 0, 0, 1.1);
  b.put(HOLIDAY, 'snowman-hat', [-3.4, 0, 1.2], 0, 1.8).put(HOLIDAY, 'snowman', [3.9, 0, -1.6], 2, 1.8);
  for (const [x, z] of [[-6.4, -4.4], [6.4, 4.4]] as const) b.put(CASTLE_KIT, 'flag', [x, 2.3, z], 0, 2.4);
}

/** Markt in der Senke: der große Baum, Buden, Bänke und Geschenke als Deckung. */
function market(b: KenneyBau, y: (x: number, z: number) => number): void {
  const on = (kit: string, model: string, x: number, z: number, turn: number, scale: number): void => void b.put(kit, model, [x, y(b.x + x, b.z + z) - b.y - 0.04, z], turn, scale);
  on(TOWN, 'stall-red', -9, -3.6, 0, 2.7);
  on(TOWN, 'stall-green', 8.6, 4.4, 0, 2.7);
  on(TOWN, 'stall-red', 4.6, -9, 1, 2.7);
  on(TOWN, 'stall-green', -4.2, 9.2, 1, 2.7);
  on(HOLIDAY, 'present-a-cube', 2.9, 1.7, 0, 3);
  on(HOLIDAY, 'present-b-round', 3.2, 0, 0, 2.4);
  on(HOLIDAY, 'present-a-rectangle', -2.6, 2.4, 1, 3.4);
  on(HOLIDAY, 'present-b-cube', -3.1, -1.7, 0, 3.2);
  on(HOLIDAY, 'present-a-round', 0.4, -3.1, 0, 2.6);
  on(HOLIDAY, 'bench', 9.2, -1.6, 3, 1.8);
  on(HOLIDAY, 'bench', -8.8, 2.6, 1, 1.8);
  for (const [x, z] of [[7.4, -6.4], [-7.4, 6.6], [-6.4, -7.6], [6.6, 8]] as const) on(HOLIDAY, 'lantern', x, z, 0, 1.7);
}

/* ---------- Kleinteile im Gelände ---------- */

type Prop = readonly [kit: string, model: string, x: number, z: number, turn: number, scale: number, lift?: number];
const PROPS: readonly Prop[] = [
  // Nordwesthügel: Felsen, dahinter Rentiere.
  [HOLIDAY, 'rocks-large', -24, -25, 0, 1.25],
  [HOLIDAY, 'rocks-medium', -18.6, -27.2, 1, 1.6],
  [HOLIDAY, 'rocks-medium', -29.4, -20.6, 0, 1.6],
  [HOLIDAY, 'reindeer', -17.4, -17.8, 0, 2],
  [HOLIDAY, 'reindeer', -20.6, -15.4, 3, 2],
  // Südosthügel.
  [HOLIDAY, 'rocks-large', 22.6, 27.4, 1, 1.25],
  [HOLIDAY, 'rocks-medium', 28, 23, 0, 1.6],
  [HOLIDAY, 'snowman-hat', 18.6, 22.4, 0, 1.9],
  // Zwischen Markt und Blockhaus.
  [TOWN, 'cart-high', -20.4, -6.6, 1, 2],
  [HOLIDAY, 'sled-long', -21.6, 1.6, 0, 2.2],
  [PLATFORM, 'crate-strong', -23.4, 5.6, 0, 2.2],
  [PLATFORM, 'crate', -22.3, 6.8, 0, 2.2],
  [HOLIDAY, 'snowman', -15.4, 3.4, 1, 1.9],
  // Hof vor dem Fachwerkhaus.
  [TOWN, 'cart', 20.6, 2.6, 0, 2.2],
  [PLATFORM, 'barrel', 20.6, 12.2, 0, 2.4],
  [PLATFORM, 'crate-strong', 19.4, 11, 0, 2.2],
  [HOLIDAY, 'snowman-hat', 21.4, -4.6, 3, 1.9],
  // Zwischen Burg und Scheune, zwischen Hütte und Festung.
  [HOLIDAY, 'rocks-medium', 12.8, -14.2, 0, 1.5],
  [HOLIDAY, 'rocks-medium', -10.6, -13.4, 1, 1.5],
  [PLATFORM, 'crate-strong', 14.6, -21.4, 0, 2.2],
  [HOLIDAY, 'rocks-medium', -8, 24.6, 0, 1.6],
  [HOLIDAY, 'present-a-cube', -11.4, 31, 0, 2.8],
  [HOLIDAY, 'present-b-round', -10, 32, 0, 2.6],
  [HOLIDAY, 'rocks-medium', 12.4, 18.6, 1, 1.5],
  [HOLIDAY, 'snow-bunker', -4.4, 18.8, 0, 2.4],
  [HOLIDAY, 'snow-bunker', 16.6, 8.8, 1, 2.4],
  [HOLIDAY, 'snow-bunker', -17.4, 12, 1, 2.4],
  [HOLIDAY, 'snow-bunker', 6.6, -15.6, 0, 2.4],
  // Zuckerstangen am Weg.
  ...[[-2.7, 15.4], [2.9, 15.4], [-2.7, -14.6], [2.7, -14.6], [15.2, 2.7], [15.2, -2.9], [-15.2, 1], [-15.2, -4.6]].map(([x, z]): Prop => [HOLIDAY, 'candy-cane-red', x!, z!, 0, 3.4]),
  // Laternen am Weg.
  ...[[-3, 21.5], [22.4, -9.6], [-26.4, 9.4], [12.4, 26]].map(([x, z]): Prop => [HOLIDAY, 'lantern', x!, z!, 0, 1.7]),
];

/** Schneehaufen und Steinchen: nur Zierde. */
const HEAPS: readonly (readonly [x: number, z: number, scale: number, turn: number])[] = [
  [-13, -8, 3, 0], [12, 12, 3.4, 1], [-14, 19, 3, 1], [17, -13, 3, 0], [-27, 13, 3.6, 0], [35, -6, 3.4, 1], [-36, -12, 3, 0], [9, 37, 3.4, 0], [-7, -37, 3, 1], [30, 20, 3, 0],
];

/** Zäune und Hecken als Züge: Anfang, Richtung (0 = +x, 1 = +z) und Zahl der Felder. */
const RUNS: readonly (readonly [model: 'fence' | 'hedge', x: number, z: number, dir: 0 | 1, count: number])[] = [
  ['fence', -24.6, -13.2, 1, 3], ['fence', -24.6, 0.6, 1, 2],
  ['hedge', 22.8, 14.4, 1, 2], ['hedge', 22.8, -2.6, 1, 2],
  ['fence', 15, -26.2, 1, 2], ['hedge', -17.4, 30.2, 0, 2], ['hedge', -28.6, 17.4, 0, 2],
  ['fence', 14.4, 33.4, 0, 2],
];

/** Bäume im Kessel: Lage und Größe. */
const TREES: readonly (readonly [number, number, number])[] = [
  [-13.4, -20.4, 2.7], [-34.6, -14.6, 3], [-31, -27, 2.8], [-15.6, -32.4, 3], [14.6, -34, 2.9], [35.6, -13, 2.8], [18.8, -8.6, 2.5], [37.6, 14.8, 2.9],
  [30.6, 30.4, 3], [16.4, 33.8, 2.6], [17.6, 17.2, 2.7], [-30.6, 29, 3], [-13.4, 36.2, 2.8], [-23.6, 17.4, 2.6], [-37.4, 11, 2.9], [-9.6, 19.8, 2.5], [-18.4, -9.8, 2.5], [9.8, 21.6, 2.5],
];
const TREE_MODELS = ['tree-snow-a', 'tree-snow-b', 'tree-snow-c'] as const;
/** Radius des Stamms samt unteren Ästen je Größe 1. */
const TREE_R = 0.42;
const TREE_H = 1.8;

const SPAWNS: readonly (readonly [number, number])[] = [
  [0, -38.6], [25.6, -28.4], [38.6, -1.4], [33.6, 21.6], [15, 37], [-6, 39], [-28.4, 32], [-38.8, 5.4], [-38, -10.4], [-20.6, -34],
  [12.8, 5.6], [-13.4, 7.4], [-12.6, -16.6], [15.8, -15.8], [-12, 27.4], [-3, 12.4],
];

/** Fundplätze: in den Häusern, auf der Burg, am Baum und in der Festung. `y` zählt über dem Boden des Bauwerks. */
const LOOT: readonly { at: Pad | null; x: number; z: number; y: number; fine?: true }[] = [
  { at: LODGE, x: 3.6, z: 0, y: FLOOR }, { at: LODGE, x: -3.4, z: 0, y: FLOOR }, { at: CABIN, x: 0, z: 0, y: FLOOR },
  { at: TIMBER, x: -2.6, z: 0.6, y: FLOOR }, { at: TIMBER, x: -3.4, z: 0.4, y: CELL, fine: true }, { at: TIMBER, x: 4.6, z: 0, y: CELL, fine: true },
  { at: BARN, x: 0.6, z: 0.4, y: FLOOR }, { at: CASTLE, x: 0.6 * Q, z: 0.6 * Q, y: 0 }, { at: CASTLE, x: -2 * Q, z: -2 * Q, y: RAMPART, fine: true }, { at: CASTLE, x: 3 * Q, z: 0.4 * Q, y: RAMPART, fine: true },
  { at: FORT, x: 0, z: 2.2, y: 0 }, { at: null, x: 1.6, z: 3.6, y: 0 }, { at: null, x: -24, z: -20.6, y: 0 }, { at: null, x: 22, z: 23.4, y: 0 },
];

/** Drehung in Vierteln: Blockhaus und Fachwerkhaus zeigen mit ihrer Vorderseite zum Markt. */
const TURNS = new Map<Pad, number>([[LODGE, 3], [TIMBER, 1]]);

/** Die beiden Parcours auf den freien Flächen im Osten und Westen, mit den Bauteilen der großen Karten (`bau/saetze.ts`). */
const COURSES = [['geruest', 29, -10, 0], ['sprungturm', -31, 10, 1]] as const;

let built: ArenaBuilt | null = null;
let meadowBuilt: ArenaBuilt | null = null;

/** Baut den Kessel beim ersten Gebrauch und meldet Höhenfeld und Bauten an. */
export function arena(): ArenaBuilt {
  return (built ??= build(false));
}
/** Die Wiese für „Völkerball“: Markt, großer Baum und alles auf dem Feld fehlen. */
export function voelkerwiese(): ArenaBuilt {
  return (meadowBuilt ??= build(true));
}

function build(meadow: boolean): ArenaBuilt {
  const id = meadow ? VOELKER_ID : ARENA_ID;
  const relief = field(meadow);
  setRelief(id, relief);
  const ground = (x: number, z: number): number => sampleField(relief, x, z);
  const buildings: Building[] = [];
  const placements: KenneyPlacement[] = [];
  const add = (place: string, b: KenneyBau): void => {
    placements.push(...b.placements);
    if (b.parts.length) buildings.push(b.building(place));
  };
  const raise = (place: string, p: Pad, make: (b: KenneyBau) => void): void => {
    const b = new KenneyBau(p.x, p.z, BASE + p.y, TURNS.get(p) ?? 0);
    make(b);
    add(place, b);
  };
  raise('burg', CASTLE, castle);
  raise('blockhaus', LODGE, lodge);
  raise('fachwerkhaus', TIMBER, timber);
  raise('scheune', BARN, barn);
  raise('huette', CABIN, cabin);
  raise('festung', FORT, fort);
  if (!meadow) {
    const square = new KenneyBau(0, 0, ground(0, 0));
    market(square, ground);
    add('markt', square);
  }
  const place = (kit: string, model: string, x: number, z: number, turn: number, scale: number | readonly [number, number, number], lift = 0): void => {
    // Am Hang zählt die tiefste Stelle unter dem Teil, sonst schwebt eine Ecke.
    const low = Math.min(ground(x, z), ...[[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].map(([dx, dz]) => ground(x + dx!, z + dz!) + 0.05));
    add('kessel', new KenneyBau(x, z, low + lift).put(kit, model, [0, 0, 0], turn, scale));
  };
  // Auf der Wiese steht nichts im Weg.
  const fits = (x: number, z: number, r: number): boolean => !meadow || !onMeadow(x, z, r);
  for (const [kit, model, x, z, turn, scale, lift] of PROPS) if (fits(x, z, 2)) place(kit, model, x, z, turn, scale, lift);
  for (const [x, z, scale, turn] of HEAPS) if (fits(x, z, 2)) place(HOLIDAY, 'snow-pile', x, z, turn, [scale, scale * 0.8, scale], -0.12);
  for (const [model, x, z, dir, count] of RUNS) {
    for (let i = 0; i < count; i += 1) {
      const [px, pz] = dir === 0 ? [x + i * 2.4, z] : [x, z + i * 2.4];
      if (fits(px, pz, 1.5)) place(TOWN, model, px, pz, dir === 0 ? 1 : 0, model === 'hedge' ? [2.4, 3.6, 2.4] : [2.4, 3, 2.4]);
    }
  }

  const courses = COURSES.map(([kit, x, z, turn]) => erect(kit, 'parcours', x, z, turn, ground));
  buildings.push(...courses);

  const rng = Rng.fromSeed(ARENA_ID, 'baeume');
  const trees: Tree[] = [];
  const treePlacements: KenneyPlacement[] = [];
  const plant = (x: number, z: number, scale: number, model: string): void => void treePlacements.push({ kit: HOLIDAY, model, pos: [x, ground(x, z) - 0.15, z], rotY: rng.int(360), scale });
  for (const [x, z, scale] of TREES.filter(([x, z]) => fits(x, z, 2))) {
    plant(x, z, scale, TREE_MODELS[rng.int(3)]!);
    trees.push({ x, z, r: Math.round(scale * TREE_R * 10) / 10, h: Math.round(scale * TREE_H * 10) / 10 });
  }
  if (!meadow) {
    plant(0, 0, 3.6, 'tree-decorated-snow');
    trees.push({ x: 0, z: 0, r: 1.5, h: 7 });
  }
  // Der Wald auf der Hochfläche ringsum ist nur Kulisse: Dorthin kommt niemand.
  for (let i = 0; i < 150; i += 1) {
    const a = ((i + rng.next() * 0.8) / 150) * Math.PI * 2;
    const d = rimAt(a) + 14 + rng.next() ** 1.6 * 46;
    plant(Math.cos(a) * d, Math.sin(a) * d, 2.8 + rng.next() * 2.2, TREE_MODELS[rng.int(3)]!);
  }

  const map: MapSpec = {
    id,
    name: 'Schneekessel',
    size: SIZE,
    relief: id,
    paths: meadow ? [] : [
      [0, 34, 0, 22, 1, 12, 5, 6, 6, 0, 4, -6, 0, -12, 0, -19],
      [-26, -2, -18, -2, -11, -1, -6, -4, 0, -6, 4, -6],
      [4, -6, 7, -3, 13, 0, 20, 5, 25, 5],
      [-6, -4, -6, 3, -2, 7, 1, 12],
    ],
    places: [],
    obstacles: [],
    trees,
    campfires: [],
    sites: {},
    clearings: [{ x: 0, z: 0, r: 135 }],
    rules: { slots: [8, 16] },
    arena: {
      spawns: SPAWNS.map(([x, z]) => ({ x, z })),
      loot: meadow ? [] : [...courses.flatMap((c) => c.loot.map((l) => ({ ...l, fine: true }))), ...LOOT.map(({ at, x, z, y, fine }) => {
        const p = at ? new KenneyBau(at.x, at.z, 0, TURNS.get(at) ?? 0).at(x, z) : { x, z };
        return { ...p, y: at ? BASE + at.y + y : ground(x, z), ...(fine ? { fine } : {}) };
      })],
    },
  };
  setBuildings(map, buildings, SIZE / 2);
  return { map, buildings, placements, trees: treePlacements };
}
