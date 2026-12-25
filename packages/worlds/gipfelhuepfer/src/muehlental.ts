/*
 * Kurs „Mühlental“ (2.5D): Wasserräder tragen die Figur auf Gondeln nach oben, dazwischen schwingen Schaukeln über dem Fluss.
 * Alle Fahrten sind reine Funktionen der gemeinsamen Zeit (`WorldPlatformSpec.positionAt`).
 */
import type { WorldPlatformSpec } from '@brett-und-blatt/physik3d/character';
import type { GipfelCourseSpec, GipfelPendulumSpec, GipfelStaticBlock, GipfelWheelSpec } from './courses';

type Vec3 = WorldPlatformSpec['start'];
const TAU = Math.PI * 2;

export const MT_WHEELS: readonly GipfelWheelSpec[] = [
  { id: 'mt-rad-1', center: [-1.4, 2.4, 0], radius: 3.8, periodSec: 15, gondolas: 4 },
  { id: 'mt-rad-2', center: [32.4, 6.4, 0], radius: 4.6, periodSec: 17, gondolas: 5 },
];
export const MT_PENDULUMS: readonly GipfelPendulumSpec[] = [
  { id: 'mt-schaukel-1', pivot: [15.4, 11, 0], length: 8.2, swing: 0.44, periodSec: 7.5, phase: 0 },
  { id: 'mt-schaukel-2', pivot: [49.6, 17.4, 0], length: 8.4, swing: 0.42, periodSec: 7, phase: 0 },
  { id: 'mt-schaukel-3', pivot: [59, 17.4, 0], length: 8.4, swing: 0.42, periodSec: 7, phase: 0.5 },
];

/** Drehwinkel eines Rads (von vorn im Uhrzeigersinn: links geht es aufwärts). */
export const wheelAngle = (w: GipfelWheelSpec, sec: number): number => (-TAU * sec) / w.periodSec;

export function gondolaAt(w: GipfelWheelSpec, index: number, sec: number): Vec3 {
  const a = wheelAngle(w, sec) + (TAU * index) / w.gondolas;
  return [w.center[0] + Math.cos(a) * w.radius, w.center[1] + Math.sin(a) * w.radius, 0];
}

export const pendulumAngle = (p: GipfelPendulumSpec, sec: number): number => p.swing * Math.sin(TAU * (sec / p.periodSec + p.phase));

export function pendulumAt(p: GipfelPendulumSpec, sec: number): Vec3 {
  const a = pendulumAngle(p, sec);
  return [p.pivot[0] + Math.sin(a) * p.length, p.pivot[1] - Math.cos(a) * p.length, 0];
}

const moving = (id: string, size: Vec3, positionAt: (sec: number) => Vec3): WorldPlatformSpec => ({ id, size, start: positionAt(0), end: positionAt(0), speed: 1, positionAt });

const platforms: WorldPlatformSpec[] = [
  ...MT_WHEELS.flatMap((w) => Array.from({ length: w.gondolas }, (_, i) => moving(`${w.id}-gondel-${i + 1}`, [2.2, 0.36, 2.8], (sec) => gondolaAt(w, i, sec)))),
  ...MT_PENDULUMS.map((p) => moving(p.id, [2.8, 0.36, 2.8], (sec) => pendulumAt(p, sec))),
];

const slab = (id: string, x0: number, x1: number, top: number, theme: GipfelStaticBlock['theme'], thick = 1.3): GipfelStaticBlock => ({
  id,
  center: [(x0 + x1) / 2, top - thick / 2, 0],
  size: [x1 - x0, thick, 4.2],
  theme,
});

/** Höhen der Ufer. */
export const MT_LEVEL = { start: 1.4, ufer: 2.6, hof: 3.2, speicher: 8.8, muehle: 9.4 } as const;

export const MUEHLENTAL: GipfelCourseSpec = {
  id: 'muehlental',
  parMs: 48_000,
  name: 'Mühlental',
  subtitle: 'Auf Mühlrädern nach oben und mit Schaukeln über den Fluss',
  difficulty: 'mittel',
  defaultCamera: 'side25d',
  skyColor: '#cfe7f7',
  fogColor: '#d6e9f2',
  spawn: [-14.6, MT_LEVEL.start + 0.04, 0],
  fallY: -4.2,
  goalPos: [73, MT_LEVEL.muehle, 0],
  dioramaCenter: [29, 6, 0],
  dioramaDistance: 90,
  blocks: [
    slab('mt-start', -17, -6.9, MT_LEVEL.start, 'wiese'),
    slab('mt-ufer', 4, 10, MT_LEVEL.ufer, 'wiese'),
    slab('mt-hof', 20.6, 26.2, MT_LEVEL.hof, 'holz'),
    slab('mt-speicher', 37.6, 44.6, MT_LEVEL.speicher, 'stein'),
    slab('mt-muehle', 64, 77, MT_LEVEL.muehle, 'wiese'),
  ],
  bridges: [],
  platforms,
  wheels: MT_WHEELS,
  pendulums: MT_PENDULUMS,
  springs: [{ id: 'mt-spring-1', pos: [42.8, MT_LEVEL.speicher, 1.1], boost: 12.4 }],
  checkpoints: [
    { id: 'mt-cp-1', pos: [6, MT_LEVEL.ufer, 0] },
    { id: 'mt-cp-2', pos: [22.6, MT_LEVEL.hof, 0] },
    { id: 'mt-cp-3', pos: [39.6, MT_LEVEL.speicher, 0] },
    { id: 'mt-cp-4', pos: [65.8, MT_LEVEL.muehle, 0] },
  ],
  stars: [
    { id: 'mt-star-1', pos: [-9.6, MT_LEVEL.start + 1.3, 0] },
    // Über den Rädern: nur wer bis zum Scheitel mitfährt und springt, kommt heran.
    { id: 'mt-star-2', pos: [-1.4, 8, 0] },
    { id: 'mt-star-3', pos: [15.4, 5, 0] },
    { id: 'mt-star-4', pos: [32.4, 12.8, 0] },
    { id: 'mt-star-5', pos: [42.8, MT_LEVEL.speicher + 3.2, 0.8] },
    { id: 'mt-star-6', pos: [54.3, 11.6, 0] },
    { id: 'mt-star-7', pos: [69.6, MT_LEVEL.muehle + 1.2, 0] },
  ],
  riddleGates: [],
  coopSwitches: [],
  enemies: [{ id: 'mt-brummer', kind: 'walker', from: [40.6, MT_LEVEL.speicher, 0], to: [43.8, MT_LEVEL.speicher, 0], speed: 1.3, pauseMs: 500 }],
  signs: [
    { id: 'mt-sign-rad', pos: [-8.4, MT_LEVEL.start + 2.5, -1.4], text: 'Auf die Gondel!' },
    { id: 'mt-sign-schaukel', pos: [8.8, MT_LEVEL.ufer + 2.5, -1.4], text: 'Schaukel abwarten' },
  ],
  checkpointMaxSkip: 0,
  deco: [
    { id: 'mt-tree-1', pos: [-15.8, MT_LEVEL.start, -1.6], kind: 'laubbaum' },
    { id: 'mt-flower-1', pos: [-11.8, MT_LEVEL.start, 1.5], kind: 'blumen' },
    { id: 'mt-fence-1', pos: [-12.4, MT_LEVEL.start, -1.9], kind: 'zaun' },
    { id: 'mt-tree-2', pos: [8.6, MT_LEVEL.ufer, -1.6], kind: 'laubbaum' },
    { id: 'mt-rock-1', pos: [25.2, MT_LEVEL.hof, -1.5], kind: 'fels' },
    { id: 'mt-house', pos: [75, MT_LEVEL.muehle, -1.2], yaw: Math.PI, kind: 'haus' },
    { id: 'mt-tree-3', pos: [68, MT_LEVEL.muehle, -1.7], kind: 'tanne' },
    { id: 'mt-flower-2', pos: [70.4, MT_LEVEL.muehle, 1.5], kind: 'blumen' },
  ],
};
