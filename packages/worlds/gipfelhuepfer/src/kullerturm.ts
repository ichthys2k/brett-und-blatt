/*
 * Kurs „Kullerturm“ (2.5D): fünf schräge Holzdecks im Zickzack nach oben, Sprungfedern an den Enden. Von der Turmspitze kullern
 * Kugeln Deck für Deck herunter der Figur entgegen: überspringen oder am Rand vorbeidrücken. Jedes Deck bringt etwas Neues
 * (Gegenband, Brummer, Eis, Mitband). Im Turm fällt niemand ins Wasser; ein Treffer wirft nur ein Stück zurück.
 */
import type { RollMesh, RollVec } from '@brett-und-blatt/physik3d/roll';
import type { SurfaceProps } from '@brett-und-blatt/physik3d/character';
import type { EnemySpec } from '@brett-und-blatt/physik3d/stomp';
import type { GipfelCourseSpec, GipfelRampSpec, GipfelStaticBlock } from './courses';
import type { GipfelKenneyPart } from './kenney';
import type { BallTrack } from './kugeln';

/** Turmwand (x), Deckanfang (x), halbe Tiefe (z), Anstieg je Deck, freie Höhe am Aufgang. */
const WALL = 15;
const EDGE = 11;
const HALF_Z = 1.7;
const RISE = 1.6;
const GAP = 3.3;
export const KT_DECKS = 5;
const THICK = 0.45;
/** Hier endet der Weg der Kugeln: im Ablauf vor dem Startplatz. */
const DRAIN_X = -10.2;

const deckDir = (i: number): 1 | -1 => (i % 2 === 0 ? 1 : -1);
const deckBase = (i: number): number => i * (RISE * ((EDGE + 13) / (EDGE + WALL)) + GAP);
/** Oberkante des Decks `i` bei `x`. */
export function deckY(i: number, x: number): number {
  return deckBase(i) + (RISE * (EDGE + x * deckDir(i))) / (EDGE + WALL);
}

const WOOD = '#c98f52';
/** Abschnitte mit eigener Oberfläche: Deck, von, bis (gemessen in Laufrichtung), Farbe. */
const SPECIAL: readonly { deck: number; from: number; to: number; color: string; surface: SurfaceProps }[] = [
  { deck: 1, from: -4, to: 5, color: '#7c8a99', surface: { conveyor: [1.6, 0] } },
  { deck: 3, from: -6, to: 6, color: '#bfe6f2', surface: { friction: 0.3 } },
  { deck: 4, from: -5, to: 4, color: '#7c8a99', surface: { conveyor: [1.6, 0] } },
];

const ramps: GipfelRampSpec[] = [];
for (let i = 0; i < KT_DECKS; i += 1) {
  const dir = deckDir(i);
  const cuts: { a: number; b: number; color: string; surface?: SurfaceProps }[] = [];
  const special = SPECIAL.find((s) => s.deck === i);
  if (special) {
    cuts.push({ a: -EDGE, b: special.from, color: WOOD }, { a: special.from, b: special.to, color: special.color, surface: special.surface }, { a: special.to, b: WALL, color: WOOD });
  } else cuts.push({ a: -EDGE, b: WALL, color: WOOD });
  cuts.forEach((c, k) => {
    const x0 = Math.min(c.a * dir, c.b * dir);
    const x1 = Math.max(c.a * dir, c.b * dir);
    const y0 = deckY(i, x0);
    const y1 = deckY(i, x1);
    ramps.push({ id: `kt-deck-${i + 1}-${k + 1}`, x0, x1, y0, y1, z0: -HALF_Z, z1: HALF_Z, base: Math.min(y0, y1) - THICK, color: c.color, ...(c.surface ? { surface: c.surface } : {}) });
  });
}

const TOP_PAD = deckY(KT_DECKS - 1, 13);
/** Dach mit dem Ziel. */
export const KT_TOP = TOP_PAD + GAP;
const HEIGHT = KT_TOP + 6;
const noGrip = { noJump: true, noLedge: true } as const;
const hidden = (id: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): GipfelStaticBlock => ({
  id,
  center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
  size: [x1 - x0, y1 - y0, z1 - z0],
  theme: 'holz',
  hidden: true,
  wall: noGrip,
});

const blocks: GipfelStaticBlock[] = [
  { id: 'kt-start', center: [-13.25, -0.6, 0], size: [4.5, 1.2, 4.4], theme: 'wiese' },
  { id: 'kt-dach', center: [4.5, KT_TOP - 0.4, 0], size: [13, 0.8, 4.4], theme: 'wiese', wall: noGrip },
  { id: 'kt-wand-links', center: [-15.5, 10.5, 0], size: [1, 23, 4.4], theme: 'stein', wall: noGrip },
  { id: 'kt-wand-rechts', center: [15.5, HEIGHT / 2 - 3, 0], size: [1, HEIGHT, 4.4], theme: 'stein', wall: noGrip },
  // Unsichtbare Führung vorn und hinten, damit niemand seitlich vom Turm fällt.
  hidden('kt-rand-hinten', -16, 16, -1, HEIGHT, -HALF_Z - 0.6, -HALF_Z),
  hidden('kt-rand-vorn', -16, 16, -1, HEIGHT, HALF_Z, HALF_Z + 0.6),
];

const MAT_DECK = 0;
const MAT_WALL = 1;
const MAT_DRAIN = 2;

/** Decks und Wände als Dreiecke für die Kugeln. */
function towerMesh(): RollMesh {
  const points: number[] = [];
  const material: number[] = [];
  const quad = (a: RollVec, b: RollVec, c: RollVec, d: RollVec, mat: number) => {
    points.push(...a, ...b, ...c, ...a, ...c, ...d);
    material.push(mat, mat);
  };
  const z = HALF_Z;
  for (let i = 0; i < KT_DECKS; i += 1) {
    const x0 = deckDir(i) > 0 ? -EDGE : -WALL;
    const x1 = deckDir(i) > 0 ? WALL : EDGE;
    // In kurze Felder geteilt: Die Ballphysik sucht nur in der Nähe.
    for (let x = x0; x < x1; x += 2) {
      const e = Math.min(x1, x + 2);
      quad([x, deckY(i, x), -z], [x, deckY(i, x), z], [e, deckY(i, e), z], [e, deckY(i, e), -z], MAT_DECK);
    }
  }
  const top = HEIGHT + 4;
  for (const x of [-WALL, WALL]) quad([x, -2, -z], [x, top, -z], [x, top, z], [x, -2, z], MAT_WALL);
  for (const s of [-z, z]) quad([-WALL, -2, s], [-WALL, top, s], [WALL, top, s], [WALL, -2, s], MAT_WALL);
  quad([DRAIN_X, -2, -z], [DRAIN_X, 2.6, -z], [DRAIN_X, 2.6, z], [DRAIN_X, -2, z], MAT_DRAIN);
  return { points, material };
}

const BALLS: BallTrack = {
  id: 'kt-kugeln',
  look: 'fass',
  radius: 0.55,
  mesh: towerMesh,
  materials: [
    { bounce: 0.25, drag: 0.02, dragSpeed: 0.08 },
    { bounce: 0.35, drag: 0.02, dragSpeed: 0.05 },
    { bounce: 0, drag: 0, dragSpeed: 0 },
  ],
  endMaterial: MAT_DRAIN,
  outY: -4,
  launches: [
    { from: [14.2, TOP_PAD + 1.6, -0.7], vel: [-2.2, 0, 0.35] },
    { from: [14.2, TOP_PAD + 1.6, 0], vel: [-2.6, 0, 0.1] },
    { from: [14.2, TOP_PAD + 1.6, 0.7], vel: [-2.2, 0, -0.4] },
  ],
  pattern: [1, 0, 2, 1, 2, 0],
  intervalMs: 3800,
  limitSec: 60,
};

const onDeck = (i: number, along: number, up = 0): [number, number, number] => {
  const x = along * deckDir(i);
  return [x, deckY(i, x) + up, 0];
};

const ENEMIES: EnemySpec[] = [
  { id: 'kt-brummer-1', kind: 'walker', from: onDeck(2, -5), to: onDeck(2, 0), speed: 1.4, pauseMs: 400 },
  { id: 'kt-brummer-2', kind: 'walker', from: onDeck(2, 9), to: onDeck(2, 4), speed: 1.6, pauseMs: 400 },
];

const kit = (model: string, pos: [number, number, number], scale: number | [number, number, number], rotY = 0, name = 'platformer-kit'): GipfelKenneyPart => ({ kit: name, model, pos, scale, rotY });
const decor: GipfelKenneyPart[] = [];
// Rückwand: Fachwerkfassade aus dem Fantasy Town Kit mit Fenstern im Wechsel.
const PANEL = 32 / 12;
for (let ix = 0; ix < 12; ix += 1) {
  for (let iy = 0; iy < 9; iy += 1) {
    const model = iy === 0 ? 'wall' : (ix + iy * 2) % 4 === 0 ? 'wall-window-shutters' : (ix * 2 + iy) % 5 === 0 ? 'wall-detail-diagonal' : ix % 3 === 0 ? 'wall-detail-cross' : 'wall';
    decor.push(kit(model, [-16 + (ix + 0.5) * PANEL, -1.4 + iy * PANEL, -2.2 - PANEL / 2], PANEL, 270, 'fantasy-town-kit'));
  }
}
for (let i = 0; i < KT_DECKS; i += 1) {
  const dir = deckDir(i);
  decor.push(kit('flag-banner-short', [-7 * dir, deckY(i, -7 * dir) + 1.9, -2.1], 1.2, 90, 'castle-kit'));
  // Ein Geländer hinten, damit die Neigung sichtbar wird.
  for (let x = -10; x <= 10; x += 2) decor.push(kit('fence-low-straight', [x, deckY(i, x), -HALF_Z + 0.1], [2, 1.5, 1]));
}
decor.push(
  kit('pipe', [DRAIN_X - 0.4, -0.4, 0], [1.6, 1.4, 2.6]),
  kit('tree', [-1, KT_TOP, -1.4], 1.3),
  kit('flowers', [9.6, KT_TOP, 1.2], 1.4),
  kit('flowers-tall', [1.4, KT_TOP, -1.3], 1.3),
);

const starts = [1, 2, 3, 4].map((i) => ({ id: `kt-cp-${i}`, pos: onDeck(i, -8.6) }));

export const KULLERTURM: GipfelCourseSpec = {
  id: 'kullerturm',
  parMs: 55_000,
  name: 'Kullerturm',
  subtitle: 'Fünf schräge Decks hinauf, während dir Kugeln entgegenrollen',
  difficulty: 'mittel',
  defaultCamera: 'side25d',
  skyColor: '#d6e6f5',
  fogColor: '#dbe7f0',
  spawn: [-13.4, 0.04, 0],
  fallY: -5,
  goalPos: [2.4, KT_TOP, 0],
  dioramaCenter: [0, 12, 0],
  dioramaDistance: 46,
  blocks,
  bridges: [],
  platforms: [],
  ramps,
  balls: [BALLS],
  enemies: ENEMIES,
  decor,
  springs: Array.from({ length: KT_DECKS }, (_, i) => ({ id: `kt-spring-${i + 1}`, pos: onDeck(i, 13.1), boost: 15.2 })),
  checkpoints: starts,
  stars: [
    { id: 'kt-star-1', pos: onDeck(0, 2, 2.3) },
    { id: 'kt-star-2', pos: onDeck(1, 1, 1.4) },
    { id: 'kt-star-3', pos: onDeck(2, -2.5, 2.4) },
    { id: 'kt-star-4', pos: onDeck(2, 11.6, 1.2) },
    { id: 'kt-star-5', pos: onDeck(3, 0, 2.2) },
    { id: 'kt-star-6', pos: onDeck(4, -0.5, 1.4) },
    { id: 'kt-star-7', pos: [8, KT_TOP + 1.2, 0] },
  ],
  riddleGates: [],
  coopSwitches: [],
  signs: [
    { id: 'kt-sign-start', pos: [-12.6, 2.6, -1.2], text: 'Kugeln überspringen!' },
    { id: 'kt-sign-band', pos: [2, deckY(1, 2) + 2.6, -1.4], text: 'Gegenband' },
    { id: 'kt-sign-eis', pos: [3, deckY(3, 3) + 2.6, -1.4], text: 'Glatteis' },
  ],
  checkpointMaxSkip: 0,
  deco: [],
};
