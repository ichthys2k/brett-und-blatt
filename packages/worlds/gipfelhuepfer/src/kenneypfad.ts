import type { KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import type { GipfelCourseSpec } from './courses';
import { kenneySolidBlocks, type GipfelKenneyPart } from './kenney';

/*
 * Kurs 7 „Bunter Pfad“ (#1851, Etappe A des Kenney-Umbaus): ein leichter Hüpf-Parcours in der Seitenansicht, ganz aus
 * Teilen des Kenney Platformer Kit (CC0, `packages/kenney3d`). Die Strecke ist eine Liste von Platzierungen; tragende
 * Teile (Grasblöcke, Steg, Trittsteine, Kisten) liefern über ihre Manifest-Boxen die Kollision, Bäume, Blumen, Zäune und
 * Fahne sind Deko ohne Kollision. Kinderregeln wie überall: kleine Lücken (unter 2,2 m, gehend zu schaffen), Stufen
 * höchstens 1 m, kein Schaden, Sturz = sanfter Rücksprung zur letzten Fahne. `test/kenneypfad.test.ts` läuft die Strecke
 * mit Rapier ab.
 */

const KIT = 'platformer-kit';
/** Alle Teile doppelt so groß wie im Kit: ein großer Grasblock ist dann gut 4 m breit und 2 m hoch. */
const S = 2;

/** Oberkanten der Abschnitte. */
export const KP_LEVEL = { wiese: 0, steg: 2, hoch: 4, ziel: 3 } as const;
export const KP_FALL_Y = -6;

function solid(model: string, x: number, y: number, z = 0, scale: number | readonly [number, number, number] = S): GipfelKenneyPart {
  return { kit: KIT, model, pos: [x, y, z], scale, solid: true };
}

function deco(model: string, x: number, y: number, z: number, rotY: KenneyRotY = 0, scale = S): GipfelKenneyPart {
  return { kit: KIT, model, pos: [x, y, z], rotY, scale };
}

/** Großer Grasblock mit Oberkante `top`; hohe Blöcke (4 m) reichen tiefer und wirken weniger schwebend. */
function ground(x: number, top: number, tall = top > 0): GipfelKenneyPart {
  return tall ? solid('block-grass-large-tall', x, top - 4) : solid('block-grass-large', x, top - 2);
}

const parts: GipfelKenneyPart[] = [
  // 1) Startwiese (Oberkante 0).
  ground(-16, KP_LEVEL.wiese),
  ground(-12, KP_LEVEL.wiese),
  ground(-8, KP_LEVEL.wiese),
  ground(-4, KP_LEVEL.wiese),
  // Kleine Lücke (1,8 m), dann Wiese mit der ersten Fahne.
  ground(2, KP_LEVEL.wiese),
  ground(6, KP_LEVEL.wiese),
  // 2) Treppe aus Grasblöcken: je 1 m höher.
  ground(10, 1),
  ground(14, KP_LEVEL.steg),
  ground(18, KP_LEVEL.steg),
  // 3) Holzsteg über die Schlucht (Plattform-Teile, 2 m breit, 4 m tief).
  solid('platform', 21.1, KP_LEVEL.steg - 0.4, 0, [S, S, 4]),
  solid('platform', 23.1, KP_LEVEL.steg - 0.4, 0, [S, S, 4]),
  solid('platform', 25.1, KP_LEVEL.steg - 0.4, 0, [S, S, 4]),
  // 4) Wiese mit Kisten zum Drüberhüpfen und der zweiten Fahne.
  ground(28.2, KP_LEVEL.steg),
  ground(32.2, KP_LEVEL.steg),
  ground(36.3, KP_LEVEL.steg),
  solid('crate', 32.6, KP_LEVEL.steg),
  // 5) Zwei Stufen hinauf zur Hochwiese (+1 m, +1 m); die Feder davor schießt zu einem Stern hoch hinauf.
  ground(40.4, 3),
  ground(44.5, KP_LEVEL.hoch),
  // 6) Zwei Trittsteine (Grassäulen, gut 2 m breit) über die zweite Schlucht.
  solid('block-grass', 49.0, KP_LEVEL.hoch - 2),
  solid('block-grass', 52.4, KP_LEVEL.hoch - 2),
  // 7) Hochwiese mit der dritten Fahne.
  ground(56.2, KP_LEVEL.hoch),
  ground(60.3, KP_LEVEL.hoch),
  ground(64.4, KP_LEVEL.hoch),
  // 8) Ein Hüpfer hinunter (−1 m) und das Ziel.
  ground(70.6, KP_LEVEL.ziel),
  ground(74.7, KP_LEVEL.ziel),
  ground(78.8, KP_LEVEL.ziel),
  ground(82.9, KP_LEVEL.ziel),

  // Deko ohne Kollision (hinten bei z < 0 oder vorn am Rand, damit der Weg frei bleibt).
  deco('tree', -17.4, KP_LEVEL.wiese, -1.4),
  deco('tree-pine', -9.5, KP_LEVEL.wiese, -1.5),
  deco('flowers', -12.5, KP_LEVEL.wiese, 1.3),
  deco('flowers-tall', -5.5, KP_LEVEL.wiese, 1.4),
  deco('fence-straight', -13, KP_LEVEL.wiese, -2.4),
  deco('fence-straight', -11, KP_LEVEL.wiese, -2.4),
  deco('sign', -14, KP_LEVEL.wiese, -0.9),
  deco('grass', 1, KP_LEVEL.wiese, 1.4),
  deco('mushrooms', 7, KP_LEVEL.wiese, -1.4),
  deco('flowers', 14.5, KP_LEVEL.steg, 1.3),
  deco('tree-pine-small', 18.6, KP_LEVEL.steg, -1.5),
  deco('poles', 23.1, KP_LEVEL.steg, -1.85),
  deco('fence-rope', 22.1, KP_LEVEL.steg, 1.85),
  deco('fence-rope', 24.1, KP_LEVEL.steg, 1.85),
  deco('rocks', 29, KP_LEVEL.steg, -1.4),
  deco('barrel', 37.2, KP_LEVEL.steg, -1.4),
  deco('plant', 40.4, 3, 1.3),
  deco('tree', 45.5, KP_LEVEL.hoch, -1.5),
  deco('hedge', 57.5, KP_LEVEL.hoch, -2.4),
  deco('hedge', 59.5, KP_LEVEL.hoch, -2.4),
  deco('mushrooms', 61, KP_LEVEL.hoch, 1.3),
  deco('tree-pine', 64.4, KP_LEVEL.hoch, -1.5),
  deco('flowers-tall', 72, KP_LEVEL.ziel, 1.3),
  deco('chest', 78, KP_LEVEL.ziel, -1.3, 270),
  deco('flag', 83.4, KP_LEVEL.ziel, -1.2),
  deco('tree', 84.3, KP_LEVEL.ziel, -1.5),
];

export const KENNEYPFAD: GipfelCourseSpec = {
  id: 'kenneypfad',
  parMs: 35_000,
  name: 'Bunter Pfad',
  subtitle: 'Grasblöcke, Holzsteg, Kisten und Trittsteine aus dem Kenney-Baukasten',
  difficulty: 'leicht',
  defaultCamera: 'side25d',
  skyColor: '#cfe9fb',
  fogColor: '#cfe9fb',
  spawn: [-16, 0.04, 0],
  fallY: KP_FALL_Y,
  goalPos: [80.4, KP_LEVEL.ziel, 0],
  dioramaCenter: [33, 2, 0],
  dioramaDistance: 62,
  kenney: parts,
  blocks: kenneySolidBlocks(parts, 'kp-boden'),
  bridges: [],
  platforms: [],
  springs: [{ id: 'kp-spring-1', pos: [36.3, KP_LEVEL.steg, 0], boost: 12.6 }],
  checkpoints: [
    { id: 'kp-cp-1', pos: [4, KP_LEVEL.wiese, 0] },
    { id: 'kp-cp-2', pos: [29.2, KP_LEVEL.steg, 0] },
    { id: 'kp-cp-3', pos: [56.2, KP_LEVEL.hoch, 0] },
  ],
  stars: [
    { id: 'kp-star-1', pos: [-6, 1.4, 0] },
    { id: 'kp-star-2', pos: [14, 3.4, 0] },
    { id: 'kp-star-3', pos: [23.1, 3.3, 0] },
    { id: 'kp-star-4', pos: [32.6, 4.4, 0] },
    { id: 'kp-star-5', pos: [36.3, 5.6, 0] },
    { id: 'kp-star-6', pos: [50.7, 5.5, 0] },
    { id: 'kp-star-7', pos: [67.6, 5.0, 0] },
  ],
  riddleGates: [],
  coopSwitches: [],
  signs: [{ id: 'kp-sign-start', pos: [-14, 2.2, -0.9], text: 'Bunter Pfad' }],
  checkpointMaxSkip: 0,
  deco: [],
};
