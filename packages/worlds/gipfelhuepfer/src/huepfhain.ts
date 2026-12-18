import type { EnemySpec } from '@brett-und-blatt/physik3d/stomp';
import type { SurfaceProps } from '@brett-und-blatt/physik3d/character';
import {
  voxelCloud,
  voxelFence,
  voxelFlower,
  voxelHouse,
  voxelRock,
  voxelTree,
  type VoxelPlatformTheme,
} from '@brett-und-blatt/welt3d/light';
import type { GipfelCourseSpec, GipfelStaticBlock } from './courses';

/*
 * Kurs 6 „Hüpfhain“: ein Level in der Seitenansicht (2.5D) von links nach rechts mit Lücken, Stufen, Federn, bewegten
 * Plattformen, einem Drehbalken und Gegnern, auf die man draufspringen kann. Eigene Figuren: der Moosbrummer (läuft hin und
 * her, platt beim Draufspringen), der Flatterkäfer (schwebt, dient auch als Trittstein) und die Igelbürste (stachelig, nicht
 * betretbar – darüber hüpfen). Rein Daten, ohne three, React oder Rapier. `test/huepfhain.test.ts` läuft die Stationen mit
 * Rapier ab. Kinderregeln: kein Schaden, besiegte Gegner kommen nach einer Weile wieder, Sturz = sanfter Rücksprung.
 */

/** Tiefe aller Blöcke (z von -2 bis 2): schmal, damit die Seitenansicht klar bleibt. */
export const HH_DEPTH = 4;
export const HH_FALL_Y = -6;
const D = HH_DEPTH;

function slab(
  id: string,
  x0: number,
  x1: number,
  top: number,
  theme: VoxelPlatformTheme,
  opts: { thick?: number; look?: string; surface?: SurfaceProps } = {},
): GipfelStaticBlock {
  const thick = opts.thick ?? 2;
  return {
    id,
    center: [(x0 + x1) / 2, top - thick / 2, 0],
    size: [x1 - x0, thick, D],
    theme,
    ...(opts.look ? { look: opts.look } : {}),
    ...(opts.surface ? { surface: opts.surface } : {}),
  };
}

/** Ebenen (Oberkanten) der Abschnitte. */
export const HH_LEVEL = { start: 0, stufe1: 1, stufe2: 2, hoch: 4.2 } as const;

const blocks: GipfelStaticBlock[] = [
  slab('hh-start', -18, 12, HH_LEVEL.start, 'wiese'),
  // Nach der ersten Lücke: Wiese mit Igelbürste, dann zwei Stufen.
  slab('hh-wiese-2', 16, 30, HH_LEVEL.start, 'wiese'),
  slab('hh-stufe-1', 30, 33, HH_LEVEL.stufe1, 'stein', { thick: 3 }),
  slab('hh-stufe-2', 33, 36, HH_LEVEL.stufe2, 'stein', { thick: 4 }),
  slab('hh-plateau-1', 36, 50, HH_LEVEL.stufe2, 'holz', { thick: 4 }),
  // Große Lücke 50 bis 64: bewegte Plattform und Flatterkäfer als Trittsteine.
  slab('hh-plateau-2', 64, 82, HH_LEVEL.stufe2, 'wiese', { thick: 4 }),
  // Mooshügel mit Feder zur Hochkante.
  slab('hh-hoch', 88, 100, HH_LEVEL.hoch, 'stein', { thick: 4 }),
  slab('hh-balken-insel', 100, 116, HH_LEVEL.hoch, 'schnee', { thick: 4 }),
  slab('hh-ziel', 122, 136, HH_LEVEL.hoch, 'wiese', { thick: 4 }),
];

const ENEMIES: readonly EnemySpec[] = [
  // Wiese: zwei Moosbrummer, der zweite etwas schneller.
  { id: 'hh-brummer-1', kind: 'walker', from: [-6, 0, 0], to: [-1, 0, 0], speed: 1.2, pauseMs: 600 },
  { id: 'hh-brummer-2', kind: 'walker', from: [4, 0, 0], to: [9.5, 0, 0], speed: 1.6, pauseMs: 400, offsetMs: 1500 },
  // Hinter der Lücke: eine Igelbürste (nicht betretbar), davor und dahinter Platz zum Hüpfen.
  { id: 'hh-igel-1', kind: 'spiky', from: [20, 0, 0], to: [25, 0, 0], speed: 1.4, pauseMs: 300 },
  // Hochfläche: Brummer-Paar und ein Brummer auf der Brücke zur Lücke.
  { id: 'hh-brummer-3', kind: 'walker', from: [38.5, HH_LEVEL.stufe2, 0], to: [43, HH_LEVEL.stufe2, 0], speed: 1.5, pauseMs: 300 },
  { id: 'hh-brummer-4', kind: 'walker', from: [44, HH_LEVEL.stufe2, 0], to: [48, HH_LEVEL.stufe2, 0], speed: 1.9, pauseMs: 200, offsetMs: 900 },
  // Lücke: zwei Flatterkäfer in Reichweite der bewegten Plattform (optional zum Abfedern, Sterne darüber).
  { id: 'hh-kaefer-1', kind: 'flyer', from: [54, 3.4, 0], to: [58, 3.4, 0], speed: 1.1, bobHeight: 0.35, bobPeriodMs: 2400 },
  { id: 'hh-kaefer-2', kind: 'flyer', from: [58.5, 4.4, 0], to: [62, 4.4, 0], speed: 1.3, bobHeight: 0.3, bobPeriodMs: 2000, offsetMs: 800 },
  // Zweite Hochfläche: Brummer, Igelbürste, Brummer.
  { id: 'hh-brummer-5', kind: 'walker', from: [67, HH_LEVEL.stufe2, 0], to: [72, HH_LEVEL.stufe2, 0], speed: 1.6, pauseMs: 300 },
  { id: 'hh-igel-2', kind: 'spiky', from: [74, HH_LEVEL.stufe2, 0], to: [79, HH_LEVEL.stufe2, 0], speed: 1.5, pauseMs: 300, offsetMs: 700 },
  // Hochkante und Balkeninsel.
  { id: 'hh-brummer-6', kind: 'walker', from: [90, HH_LEVEL.hoch, 0], to: [97, HH_LEVEL.hoch, 0], speed: 1.7, pauseMs: 300 },
  { id: 'hh-igel-3', kind: 'spiky', from: [102, HH_LEVEL.hoch, 0], to: [105.5, HH_LEVEL.hoch, 0], speed: 1.2, pauseMs: 400 },
  { id: 'hh-brummer-7', kind: 'walker', from: [124, HH_LEVEL.hoch, 0], to: [130, HH_LEVEL.hoch, 0], speed: 1.4, pauseMs: 500 },
];

export const HUEPFHAIN: GipfelCourseSpec = {
  id: 'huepfhain',
  name: 'Hüpfhain',
  subtitle: 'Seitenansicht mit Gegnern zum Draufspringen: Moosbrummer, Flatterkäfer und Igelbürsten',
  difficulty: 'mittel',
  defaultCamera: 'side25d',
  skyColor: '#d6ecdc',
  fogColor: '#d6ecdc',
  spawn: [-15.5, 0.04, 0],
  fallY: HH_FALL_Y,
  goalPos: [132, HH_LEVEL.hoch, 0],
  dioramaCenter: [58, 3, 0],
  dioramaDistance: 120,
  blocks,
  bridges: [],
  platforms: [
    // Fahrende Plattform über die große Lücke (Lage = Funktion der Zeit).
    { id: 'hh-plat-1', size: [3, 0.4, 3], start: [51.5, HH_LEVEL.stufe2 - 0.2, 0], end: [62.5, HH_LEVEL.stufe2 - 0.2, 0], speed: 2.2, pauseSec: 0.7, phase: 0 },
    // Kurze Brücke über die zweite Lücke vor der Hochkante.
    { id: 'hh-plat-2', size: [3, 0.4, 3], start: [83, HH_LEVEL.stufe2 - 0.2, 0], end: [87.2, HH_LEVEL.hoch - 0.2, 0], speed: 1.6, pauseSec: 0.6, phase: 0.3 },
    { id: 'hh-plat-3', size: [3, 0.4, 3], start: [117, HH_LEVEL.hoch - 0.2, 0], end: [121.5, HH_LEVEL.hoch - 0.2, 0], speed: 1.8, pauseSec: 0.6, phase: 0.1 },
  ],
  springs: [
    // Feder am Ende der ersten Hochfläche: trägt auf die Mooshöhe mit dem Stern.
    { id: 'hh-spring-1', pos: [79.2, HH_LEVEL.stufe2, 1.2], boost: 12.2 },
  ],
  checkpoints: [
    { id: 'hh-cp-1', pos: [17.5, 0, 0] },
    { id: 'hh-cp-2', pos: [37, HH_LEVEL.stufe2, 0] },
    { id: 'hh-cp-3', pos: [66, HH_LEVEL.stufe2, 0] },
    { id: 'hh-cp-4', pos: [90, HH_LEVEL.hoch, 0] },
  ],
  stars: [
    { id: 'hh-star-1', pos: [-3.5, 1.4, 0] },
    { id: 'hh-star-2', pos: [22.5, 1.5, 0] },
    { id: 'hh-star-3', pos: [31.5, 2.6, 0] },
    { id: 'hh-star-4', pos: [56, 5.5, 0] },
    { id: 'hh-star-5', pos: [60.2, 6.5, 0] },
    { id: 'hh-star-6', pos: [79.2, 5.6, 0] },
    { id: 'hh-star-7', pos: [85.2, 5.8, 0] },
    { id: 'hh-star-8', pos: [94, 5.9, 0] },
    { id: 'hh-star-9', pos: [108, 5.7, 0] },
    { id: 'hh-star-10', pos: [127, 5.8, 0] },
  ],
  riddleGates: [],
  coopSwitches: [],
  bars: [
    // Drehbalken auf der Balkeninsel, ein Umlauf in 4,5 s; niedrig genug zum Überspringen.
    { id: 'hh-balken', pos: [110, HH_LEVEL.hoch, 0], half: 2.2, periodMs: 4500, dir: -1 },
  ],
  enemies: ENEMIES,
  signs: [
    { id: 'hh-sign-start', pos: [-12, 1.9, 0], text: 'Auf Brummer springen!' },
    { id: 'hh-sign-igel', pos: [18.5, 1.9, 0], text: 'Igel: drüberhüpfen' },
    { id: 'hh-sign-kaefer', pos: [52.5, 6.2, 0], text: 'Käfer federn ab' },
    { id: 'hh-sign-balken', pos: [110, 6.1, 0], text: 'Drehbalken' },
  ],
  checkpointMaxSkip: 0,
  deco: [
    { id: 'hh-tree-1', pos: [-16.5, 0, -1.6], blueprint: voxelTree({ style: 'obst', seed: 601, height: 2.8 }) },
    { id: 'hh-flower-1', pos: [-9, 0, 1.4], blueprint: voxelFlower({ seed: 602, cluster: 4 }) },
    { id: 'hh-fence-1', pos: [-14, 0, -1.9], blueprint: voxelFence({ style: 'holz', segments: 3, segmentLength: 1.1, seed: 603 }) },
    { id: 'hh-rock-1', pos: [10, 0, -1.7], blueprint: voxelRock({ style: 'rund', mossy: true, seed: 604, size: 1.0 }) },
    { id: 'hh-tree-2', pos: [28, 0, -1.6], blueprint: voxelTree({ style: 'tanne', seed: 605, height: 2.7 }) },
    { id: 'hh-flower-2', pos: [46, HH_LEVEL.stufe2, 1.4], blueprint: voxelFlower({ seed: 606, cluster: 4, color: '#f2c144' }) },
    { id: 'hh-tree-3', pos: [80, HH_LEVEL.stufe2, -1.6], blueprint: voxelTree({ style: 'tanne', seed: 607, height: 2.6 }) },
    { id: 'hh-rock-2', pos: [98, HH_LEVEL.hoch, -1.7], blueprint: voxelRock({ style: 'klippe', mossy: true, seed: 608, size: 1.0 }) },
    { id: 'hh-house', pos: [134, HH_LEVEL.hoch, -1.1], yaw: Math.PI, blueprint: voxelHouse({ floors: 1, width: 3.0, depth: 2.2, warmWindows: true, chimney: true, seed: 609 }) },
    { id: 'hh-cloud-1', pos: [4, 7, -5.5], blueprint: voxelCloud({ seed: 610, width: 3.6 }) },
    { id: 'hh-cloud-2', pos: [58, 11, -5.8], blueprint: voxelCloud({ seed: 611, width: 3.9 }) },
    { id: 'hh-cloud-3', pos: [112, 13, -5.6], blueprint: voxelCloud({ seed: 612, width: 3.7 }) },
  ],
};
