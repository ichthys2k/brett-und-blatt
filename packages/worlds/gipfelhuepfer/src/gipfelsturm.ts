/*
 * Kurs „Gipfelsturm“ (3D-Verfolger): Ein Weg windet sich um einen verschneiten Berg. Durch drei Schneisen rollen Schneekugeln
 * quer über alle Windungen zu Tal; dazwischen liegen Baumstämme, Eis und Drehbalken. Wer außen abrutscht, steht nach kurzem Fall
 * wieder an der letzten Fahne.
 */
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { turnCos, turnSin, type RollVec } from '@brett-und-blatt/physik3d/roll';
import type { GipfelCourseSpec } from './courses';
import { pathPoint, spiralPoint, spiralRollMesh, type SpiralSpec } from './gelaende';
import type { GipfelKenneyPart } from './kenney';
import type { BallTrack } from './kugeln';

export const GS_SPIRAL: SpiralSpec = { center: [0, 0, 0], r0: 30, width: 8, pitch: 7, turns: 2.6, path: 0.62 };
const TOP = GS_SPIRAL.pitch * GS_SPIRAL.turns;
const TAU = Math.PI * 2;

/** Schneisen der Schneekugeln (Anteil einer Drehung). */
export const GS_GULLIES = [0.3, 0.62, 0.9] as const;
/** Liegt `t` in einer Schneise? Der geneigte Weg lenkt die Kugeln je Windung ein Stück talwärts (bergab gegen die Laufrichtung). */
export function inGully(t: number): boolean {
  return GS_GULLIES.some((g) => {
    const below = Math.floor(GS_SPIRAL.turns - g) - Math.floor(t);
    return Math.abs(t - Math.floor(t) - (g - 0.008 - 0.019 * below)) < 0.024;
  });
}

/** Drehung (Grad) eines Teils, dessen lange Seite (Modell-x) quer zum Weg liegen soll: vom Berg weg nach außen. */
const outward = (t: number): number => ((-t * 360) % 360 + 360) % 360;
const yawOf = (deg: number): number => (deg * Math.PI) / 180;

const extra: WorldStaticColliderSpec[] = [];
const kenney: GipfelKenneyPart[] = [];
const noGrip = { noJump: true, noLedge: true } as const;

/** Baumstamm quer über den Weg: niedrig genug zum Überspringen. */
function log(id: string, t: number): void {
  const [x, y, z] = pathPoint(GS_SPIRAL, t);
  const rotY = outward(t);
  extra.push({ kind: 'cuboid', id, position: [x, y + 0.42, z], half: [2.5, 0.46, 0.4], yaw: yawOf(rotY), wall: noGrip });
  kenney.push({ kit: 'nature-kit', model: 'log_large', pos: [x, y - 0.05, z], rotY, scale: [5, 2.1, 1.7] });
}
[0.14, 0.47, 0.8, 1.13, 1.48, 1.86, 2.21].forEach((t, i) => log(`gs-stamm-${i + 1}`, t));

// Zaun an der Außenkante (mit Lücken an den Schneisen), alle paar Meter ein Feld.
let posts = 0;
for (let t = 0.035; t < GS_SPIRAL.turns - 0.03; ) {
  const r = GS_SPIRAL.r0 - GS_SPIRAL.width * t;
  const step = 2 / (TAU * r);
  const mid = t + step / 2;
  if (!inGully(mid)) {
    const [x, y, z] = spiralPoint(GS_SPIRAL, mid, 0.025);
    const rotY = (outward(mid) + 90) % 360;
    extra.push({ kind: 'cuboid', id: `gs-zaun-${(posts += 1)}`, position: [x, y + 0.45, z], half: [1.02, 0.55, 0.08], yaw: yawOf(rotY), wall: noGrip });
    kenney.push({ kit: 'platformer-kit', model: 'fence-low-straight', pos: [x, y - 0.05, z], rotY, scale: [2, 2, 1.4] });
  }
  t += step;
}

/** Größter Maßstab eines Felsens beim Anteil `f` der Windungsbreite, der nicht in den Weg ragt (Modelle bis 0,75 m um die Mitte). */
const rockMax = (f: number): number => ((f - GS_SPIRAL.path) * GS_SPIRAL.width) / 0.75;

// Bäume und Felsen an der Felswand und am Fuß; reine Zierde.
for (let i = 0; i < 70; i += 1) {
  const t = 0.06 + (i * (GS_SPIRAL.turns - 0.75)) / 70;
  if (inGully(t)) continue;
  const f = 0.76 + ((i * 7) % 5) * 0.035;
  const [x, y, z] = spiralPoint(GS_SPIRAL, t, f);
  const snowy = y > 9;
  const big = 1.1 + ((i * 5) % 4) * 0.16;
  if (i % 4 === 0) kenney.push({ kit: 'nature-kit', model: i % 8 ? 'rock_largeD' : 'rock_tallB', pos: [x, y - 0.5, z], rotY: (i * 53) % 360, scale: Math.min(big * 1.7, rockMax(f)) });
  else kenney.push({ kit: 'platformer-kit', model: snowy ? 'tree-pine-snow' : i % 3 ? 'tree-pine' : 'tree', pos: [x, y - 0.35, z], rotY: (i * 71) % 360, scale: big });
}

// Felsen brechen die Wand auf; sie sitzen tief im Hang und ragen nicht in den Weg.
for (let i = 0; i < 120; i += 1) {
  const t = 0.03 + (i * (GS_SPIRAL.turns - 0.5)) / 120;
  if (inGully(t)) continue;
  const f = 0.79 + ((i * 11) % 6) * 0.026;
  const [x, y, z] = spiralPoint(GS_SPIRAL, t, f);
  const size = Math.min(2.6 + ((i * 7) % 5) * 0.4, rockMax(f));
  const light = Math.min(1, y / 14);
  kenney.push({
    kit: 'nature-kit',
    model: (['rock_largeD', 'rock_tallA', 'rock_largeF', 'rock_tallB'] as const)[i % 4]!,
    pos: [x, y - size * 0.4, z],
    rotY: (i * 47) % 360,
    scale: size,
    farbe: [Math.round(132 + 50 * light), Math.round(134 + 58 * light), Math.round(144 + 62 * light)],
  });
}

const outwardLaunch = (g: number, speed: number): RollVec => [turnCos(g) * speed, 0, turnSin(g) * speed];
/** Startpunkt einer Schneekugel: am Rand der Gipfelplatte, wo die Schneise beginnt. */
function gullyTop(g: number): RollVec {
  // Letzte Windung, deren Felswand unter der Gipfelplatte endet.
  let t = g;
  while (t + 1 <= GS_SPIRAL.turns) t += 1;
  const [x, y, z] = spiralPoint(GS_SPIRAL, t, 1);
  return [x - turnCos(g) * 0.6, y + 1.3, z - turnSin(g) * 0.6];
}

const snow = (g: number, i: number): BallTrack => ({
  id: `gs-schnee-${i + 1}`,
  look: 'schnee',
  radius: 0.8,
  mesh: () => spiralRollMesh(GS_SPIRAL, 60),
  materials: [
    { bounce: 0.3, drag: 0.35, dragSpeed: 0.22 },
    { bounce: 0.2, drag: 1.2, dragSpeed: 0.5 },
  ],
  outY: -6,
  launches: [
    { from: gullyTop(g), vel: outwardLaunch(g, 1.6) },
    { from: gullyTop(g), vel: outwardLaunch(g, 2.4) },
  ],
  pattern: [0, 1, 1, 0, 1],
  intervalMs: 4600,
  offsetMs: i * 1500,
  limitSec: 14,
});

const at = (t: number, side = 0, up = 0): [number, number, number] => {
  const [x, y, z] = pathPoint(GS_SPIRAL, t, side);
  return [x, y + up, z];
};

const checkpoints = [0.38, 0.72, 1.02, 1.4, 1.74, 2.06, 2.42].map((t, i) => ({ id: `gs-cp-${i + 1}`, pos: at(t), half: [2.7, 1.4, 2.7] as const }));

kenney.push(
  { kit: 'holiday-kit', model: 'snowman-hat', pos: [2.6, TOP, 2.2], rotY: 200, scale: 1.3 },
  { kit: 'holiday-kit', model: 'tree-decorated-snow', pos: [-2.4, TOP, 2.6], scale: 1.3 },
  { kit: 'platformer-kit', model: 'tree-pine-snow', pos: [3.4, TOP, -2.2], scale: 1.2 },
);

export const GIPFELSTURM: GipfelCourseSpec = {
  id: 'gipfelsturm',
  parMs: 75_000,
  name: 'Gipfelsturm',
  subtitle: 'Rund um den Schneeberg nach oben, quer durch rollende Schneekugeln',
  difficulty: 'anspruchsvoll',
  defaultCamera: 'third',
  skyColor: '#cfe4f7',
  fogColor: '#dbe9f5',
  spawn: [pathPoint(GS_SPIRAL, 0)[0], 0.04, -5],
  startYaw: Math.PI,
  fallY: -5,
  fallBelow: 3,
  goalPos: [0, TOP, 0],
  dioramaCenter: [0, 8, 0],
  dioramaDistance: 74,
  surround: 'wiese',
  spiral: GS_SPIRAL,
  extraColliders: extra,
  decor: kenney,
  balls: GS_GULLIES.map(snow),
  blocks: [{ id: 'gs-wiese', center: [0, -1.03, 0], size: [100, 2, 100], theme: 'wiese', hidden: true }],
  bridges: [],
  platforms: [],
  bars: [
    { id: 'gs-balken-1', pos: at(0.55), half: 2.1, periodMs: 4600, dir: 1 },
    { id: 'gs-balken-2', pos: at(1.2), half: 2.1, periodMs: 4200, dir: -1 },
    { id: 'gs-balken-3', pos: at(1.98), half: 2.1, periodMs: 3900, dir: 1 },
  ],
  springs: [
    { id: 'gs-spring-1', pos: at(0.2, 0.5), boost: 12.4 },
    { id: 'gs-spring-2', pos: at(1.54, 0.5), boost: 12.4 },
  ],
  windZones: [],
  checkpoints,
  stars: [
    { id: 'gs-star-1', pos: at(0.08, 0, 1.1) },
    { id: 'gs-star-2', pos: at(0.2, 0.5, 3.6) },
    { id: 'gs-star-3', pos: at(0.59, 0.4, 1.1) },
    { id: 'gs-star-4', pos: at(0.95, -0.4, 1.1) },
    { id: 'gs-star-5', pos: at(1.3, 0.4, 1.1) },
    { id: 'gs-star-6', pos: at(1.54, 0.5, 3.6) },
    { id: 'gs-star-7', pos: at(1.9, 0, 1.1) },
    { id: 'gs-star-8', pos: at(2.3, -0.4, 1.1) },
  ],
  riddleGates: [],
  coopSwitches: [],
  signs: [
    { id: 'gs-sign-start', pos: at(0.05, -0.6, 2.4), text: 'Hinauf zum Gipfel!' },
    { id: 'gs-sign-schnee', pos: at(0.225, 0.8, 2.6), text: 'Achtung, Schneekugeln!' },
  ],
  checkpointMaxSkip: 0,
  deco: [],
};
