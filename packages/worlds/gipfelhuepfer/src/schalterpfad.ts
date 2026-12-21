import type { MechanismSpec } from '@brett-und-blatt/physik3d/mechanism';
import { voxelCloud, voxelFence, voxelFlower, voxelHouse, voxelRock, voxelTree, type VoxelPlatformTheme } from '@brett-und-blatt/welt3d/light';
import type { GipfelCourseSpec, GipfelStaticBlock } from './courses';

/*
 * Kurs 9 „Schalterpfad“ (#2109, A2 aus #2107): der Pilot der Level-Mechanik (`@brett-und-blatt/physik3d/mechanism`).
 * Seitenansicht von links nach rechts mit drei Aufgaben: ein Hebel (Wechselschalter) öffnet die erste Tür, die
 * Fahrstuhl-Fläche (Druckplatte mit Nachlauf) fährt den Aufzug zur Hochfläche, ein Knopf (Zeitschalter, 4 s) hält das
 * Fallgitter nur kurz offen (Wettlauf zur Tür).
 * Türen und Aufzug sind Plattformen, deren Lage aus dem Ereignisprotokoll der Schalter und der gemeinsamen Zeit folgt
 * (online dieselbe Lage auf jedem Gerät). Kinderregeln: nichts schadet, alles lässt sich wiederholen, Sturz = sanfter Rücksprung.
 */

export const SP_DEPTH = 4;
export const SP_FALL_Y = -6;
/** Oberkante der Hochfläche (Aufzug fährt bis hierher). */
export const SP_UPPER = 5;
const D = SP_DEPTH;

function slab(id: string, x0: number, x1: number, top: number, theme: VoxelPlatformTheme, thick = 2): GipfelStaticBlock {
  return { id, center: [(x0 + x1) / 2, top - thick / 2, 0], size: [x1 - x0, thick, D], theme };
}

export const SP_MECHANISM: MechanismSpec = {
  switches: [
    // Hebel vor der ersten Tür: einmal drauftreten schaltet um (Prellschutz 0,5 s).
    { id: 'sp-hebel', pos: [0.5, 0, 0], half: [0.6, 0.5, 1.2], mode: 'toggle', label: 'Hebel' },
    // Fahrstuhl-Fläche: wer draufsteht, ruft den Aufzug nach oben; er bleibt noch 6 s oben, auch wenn man ihn schon verlassen hat.
    { id: 'sp-fahrstuhl', pos: [22.5, 0, 0], half: [1.2, 0.3, 1.6], mode: 'hold', holdSec: 6, label: 'Fahrstuhl' },
    // Knopf vor dem Fallgitter: aktiv für 4 Sekunden (Wettlauf zum Gitter).
    { id: 'sp-knopf', pos: [44, SP_UPPER, 0], half: [0.6, 0.4, 1.2], mode: 'timer', holdSec: 4, label: 'Knopf' },
  ],
  movers: [
    { id: 'sp-tuer-1', kind: 'door', size: [1, 3.2, D], closed: [6.5, 1.6, 0], open: [6.5, -1.8, 0], moveSec: 1.2, switches: ['sp-hebel'] },
    { id: 'sp-aufzug', kind: 'lift', size: [3, 0.4, D], closed: [22.5, -0.2, 0], open: [22.5, SP_UPPER - 0.2, 0], moveSec: 2.5, switches: ['sp-fahrstuhl'] },
    { id: 'sp-gitter', kind: 'door', size: [1, 3.4, D], closed: [51.5, SP_UPPER + 1.7, 0], open: [51.5, SP_UPPER - 1.9, 0], moveSec: 0.8, switches: ['sp-knopf'] },
  ],
};

const blocks: GipfelStaticBlock[] = [
  // Boden bis unter den Aufzug (x 21 bis 24, der Schacht hat einen Boden).
  slab('sp-start', -16, 24, 0, 'wiese'),
  // Hochfläche mit Platte, Gitter und Ziel.
  slab('sp-hoch', 24, 70, SP_UPPER, 'stein', 5),
];

export const SCHALTERPFAD: GipfelCourseSpec = {
  id: 'schalterpfad',
  name: 'Schalterpfad',
  subtitle: 'Hebel, Knopf und Druckplatte öffnen Türen und rufen den Aufzug',
  difficulty: 'leicht',
  defaultCamera: 'side25d',
  skyColor: '#d9e8f2',
  fogColor: '#d9e8f2',
  spawn: [-14.5, 0.04, 0],
  fallY: SP_FALL_Y,
  goalPos: [64, SP_UPPER, 0],
  dioramaCenter: [27, 3, 0],
  dioramaDistance: 90,
  blocks,
  bridges: [],
  platforms: [],
  mechanism: SP_MECHANISM,
  springs: [{ id: 'sp-spring-1', pos: [-4, 0, 1.2], boost: 12.2 }],
  checkpoints: [
    { id: 'sp-cp-1', pos: [10, 0, 0] },
    { id: 'sp-cp-2', pos: [28, SP_UPPER, 0] },
  ],
  stars: [
    { id: 'sp-star-1', pos: [-7, 1.4, 0] },
    { id: 'sp-star-2', pos: [15.5, 1.4, 0] },
    { id: 'sp-star-3', pos: [22.5, 3.4, 0] },
    { id: 'sp-star-4', pos: [38, SP_UPPER + 1.4, 0] },
    { id: 'sp-star-5', pos: [60, SP_UPPER + 1.4, 0] },
  ],
  riddleGates: [],
  coopSwitches: [],
  signs: [
    { id: 'sp-sign-hebel', pos: [-2.5, 1.9, 0], text: 'Hebel: drauftreten' },
    { id: 'sp-sign-aufzug', pos: [18, 1.9, 0], text: 'Aufzug: einsteigen und warten' },
    { id: 'sp-sign-knopf', pos: [40, SP_UPPER + 1.9, 0], text: 'Knopf: schnell zum Gitter!' },
  ],
  checkpointMaxSkip: 0,
  deco: [
    { id: 'sp-tree-1', pos: [-15.5, 0, -1.6], blueprint: voxelTree({ style: 'obst', seed: 901, height: 2.8 }) },
    { id: 'sp-flower-1', pos: [-9, 0, 1.4], blueprint: voxelFlower({ seed: 902, cluster: 4 }) },
    { id: 'sp-fence-1', pos: [-12, 0, -1.9], blueprint: voxelFence({ style: 'holz', segments: 3, segmentLength: 1.1, seed: 903 }) },
    { id: 'sp-rock-1', pos: [6, 0, -1.7], blueprint: voxelRock({ style: 'rund', mossy: true, seed: 904, size: 1.0 }) },
    { id: 'sp-flower-2', pos: [31, SP_UPPER, 1.4], blueprint: voxelFlower({ seed: 905, cluster: 4, color: '#f2c144' }) },
    { id: 'sp-tree-2', pos: [56, SP_UPPER, -1.6], blueprint: voxelTree({ style: 'tanne', seed: 906, height: 2.7 }) },
    { id: 'sp-house', pos: [67, SP_UPPER, -1.1], yaw: Math.PI, blueprint: voxelHouse({ floors: 1, width: 3.0, depth: 2.2, warmWindows: true, chimney: true, seed: 907 }) },
    { id: 'sp-cloud-1', pos: [8, 8, -5.5], blueprint: voxelCloud({ seed: 908, width: 3.6 }) },
    { id: 'sp-cloud-2', pos: [46, 13, -5.8], blueprint: voxelCloud({ seed: 909, width: 3.9 }) },
  ],
};
