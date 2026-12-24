import type { MechanismSpec } from '@brett-und-blatt/physik3d/mechanism';
import type { KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import type { GipfelBridgeBlock, GipfelCourseSpec } from './courses';
import { kenneySolidBlocks, type GipfelKenneyPart } from './kenney';

/*
 * Kurs 10 „Fluchtraum“ (#2113, B2 aus #2107): ein kooperatives Rätsel-Abenteuer in drei Räumen, gebaut aus der Level-Mechanik
 * (#2109) und den Rätseltoren, gezeichnet aus Teilen des Kenney Platformer Kit. Seitenansicht von links nach rechts, für
 * 1 bis 4 Spieler; allein ist alles schaffbar, zu mehreren geht es leichter.
 *
 *   Raum 1 „Eingangshalle“: Das Rätseltor schlägt eine Brücke über die Grube (Rechenaufgabe), dahinter schaltet der Hebel
 *     die erste Tür auf.
 *   Raum 2 „Kellerhalle“: Wieder ein Rätseltor mit Brücke; die Tür zum dritten Raum öffnet sich nur, wenn zwei
 *     Druckplatten gleichzeitig gedrückt sind (zu zweit einfach: einer steht links, einer rechts; allein hält jede Platte
 *     10 Sekunden nach, man läuft von der einen zur anderen).
 *   Raum 3 „Turmzimmer“: Fahrstuhl zur Empore, drittes Rätseltor mit Brücke, der Knopf hält das Fallgitter vier Sekunden offen.
 *
 * Die Rätseltore sind hier Pflicht (`riddlesRequired`): das Schalter-Häkchen „Rätseltore“ gilt für diesen Kurs nicht.
 * Kinderregeln wie überall: nichts schadet, alles lässt sich wiederholen, Sturz = sanfter Rücksprung zur letzten Fahne.
 * `test/fluchtraum.test.ts` läuft die ganze Strecke mit Rapier ab.
 */

const KIT = 'platformer-kit';
const S = 2;
const D = 4;

export const FR_UPPER = 5;
export const FR_FALL_Y = -6;

function solid(model: string, x: number, y: number): GipfelKenneyPart {
  return { kit: KIT, model, pos: [x, y, 0], scale: S, solid: true };
}
function deco(model: string, x: number, y: number, z: number, rotY: KenneyRotY = 0): GipfelKenneyPart {
  return { kit: KIT, model, pos: [x, y, z], rotY, scale: S };
}
/** Bodenblock (4 m breit) mit Oberkante `top`, Mitte bei `x`. */
function ground(x: number, top: number): GipfelKenneyPart {
  return top > 0 ? solid('block-grass-large-tall', x, top - 4) : solid('block-grass-large', x, top - 2);
}
/** Sockel unter der Empore (Oberkante 1), damit die Wand bis zum Boden reicht. */
function base(x: number): GipfelKenneyPart {
  return solid('block-grass-large', x, -1);
}

export const FR_MECHANISM: MechanismSpec = {
  switches: [
    // Raum 1: der Hebel hinter der Brücke öffnet Tür 1 (Wechselschalter).
    { id: 'fr-hebel', pos: [24, 0, 0], half: [0.6, 0.5, 1.2], mode: 'toggle', label: 'Hebel' },
    // Raum 2: zwei Druckplatten, beide gleichzeitig; Nachlauf 10 s, damit es auch allein geht.
    { id: 'fr-platte-a', pos: [36, 0, 0], half: [1.2, 0.3, 1.6], mode: 'hold', holdSec: 10, label: 'Platte links' },
    { id: 'fr-platte-b', pos: [56, 0, 0], half: [1.2, 0.3, 1.6], mode: 'hold', holdSec: 10, label: 'Platte rechts' },
    // Raum 3: Fahrstuhl-Fläche (auf dem Aufzug selbst) und Knopf vor dem Fallgitter.
    { id: 'fr-fahrstuhl', pos: [84.5, 0, 0], half: [1.2, 0.3, 1.6], mode: 'hold', holdSec: 6, label: 'Fahrstuhl' },
    { id: 'fr-knopf', pos: [106, FR_UPPER, 0], half: [0.6, 0.4, 1.2], mode: 'timer', holdSec: 4, label: 'Knopf' },
  ],
  movers: [
    { id: 'fr-tuer-1', kind: 'door', size: [1, 3.2, D], closed: [30.5, 1.6, 0], open: [30.5, -1.8, 0], moveSec: 1.2, switches: ['fr-hebel'] },
    { id: 'fr-tuer-2', kind: 'door', size: [1, 3.2, D], closed: [66.5, 1.6, 0], open: [66.5, -1.8, 0], moveSec: 1.2, switches: ['fr-platte-a', 'fr-platte-b'], logic: 'all' },
    { id: 'fr-aufzug', kind: 'lift', size: [3, 0.4, D], closed: [84.5, -0.2, 0], open: [84.5, FR_UPPER - 0.2, 0], moveSec: 2.5, switches: ['fr-fahrstuhl'] },
    { id: 'fr-gitter', kind: 'door', size: [1, 3.4, D], closed: [112.5, FR_UPPER + 1.7, 0], open: [112.5, FR_UPPER - 1.9, 0], moveSec: 0.8, switches: ['fr-knopf'] },
  ],
};

const parts: GipfelKenneyPart[] = [
  // Raum 1 (x −18 bis 30): Boden bis zur Grube (10 bis 18), dahinter weiter bis zur Tür.
  ...[-16, -12, -8, -4, 0, 4, 8].map((x) => ground(x, 0)),
  ...[20, 24, 28].map((x) => ground(x, 0)),
  // Raum 2 (30 bis 66): Boden bis zur Grube (42 bis 50), dahinter bis zur zweiten Tür.
  ...[32, 36, 40].map((x) => ground(x, 0)),
  ...[52, 56, 60, 64].map((x) => ground(x, 0)),
  // Raum 3 (66 bis 122): unten bis zum Aufzug (bis 86), oben die Empore mit Grube (94 bis 102), Knopf und Ziel.
  ...[68, 72, 76, 80, 84].map((x) => ground(x, 0)),
  ...[88, 92].map((x) => ground(x, FR_UPPER)),
  ...[88, 92].map(base),
  ...[104, 108, 112, 116, 120].map((x) => ground(x, FR_UPPER)),

  // Deko ohne Kollision, hinten (z < 0) oder vorn am Rand.
  deco('sign', -14, 0, -0.9),
  deco('plant', -12, 0, 1.4),
  deco('barrel', -5, 0, -1.4),
  deco('crate', 3, 0, -1.4),
  deco('flowers', 22, 0, 1.4),
  deco('lever', 24, 0, -1.2),
  deco('fence-rope', 27, 0, 1.85),
  deco('lock', 29, 0, -1.4),
  deco('hedge', 33, 0, -2.4),
  deco('button-round', 36, 0, 0),
  deco('crate', 39.5, 0, -1.4),
  deco('barrel', 53, 0, -1.4),
  deco('button-round', 56, 0, 0),
  deco('mushrooms', 62, 0, 1.4),
  deco('chest', 70, 0, -1.4, 270),
  deco('plant', 74, 0, 1.4),
  deco('barrel', 78, 0, -1.4),
  deco('hedge', 89, FR_UPPER, -2.4),
  deco('flowers-tall', 91, FR_UPPER, 1.4),
  deco('crate', 104, FR_UPPER, -1.4),
  deco('button-round', 106, FR_UPPER, 0),
  deco('key', 108.5, FR_UPPER, -1.4),
  deco('flag', 117.5, FR_UPPER, -1.2),
  deco('tree', 120, FR_UPPER, -1.5),
];

// Rückwand hinter allen drei Räumen: Eingangshalle verputzt, Kellerhalle aus Holz, Turmzimmer verputzt; reine Zierde.
const decor: GipfelKenneyPart[] = [];
for (let ix = 0; ix < 38; ix += 1) {
  const x = -22 + ix * 4;
  const wood = x > 30 && x < 66 ? 'wall-wood' : 'wall';
  for (let iy = 0; iy < 6; iy += 1) {
    const kind = iy < 2 ? '' : (ix + iy * 2) % 5 === 0 ? '-window-small' : (ix * 2 + iy) % 5 === 0 ? '-detail-diagonal' : ix % 3 === 0 ? '-detail-cross' : '';
    decor.push({ kit: 'fantasy-town-kit', model: `${wood}${kind}`, pos: [x, -6 + iy * 4, -5.8], rotY: 270, scale: 4 });
  }
}

const bridges: GipfelBridgeBlock[] = [
  { id: 'fr-bruecke-1', unlockKey: 'fr-gate-1', center: [14, -0.18, 0], size: [8, 0.36, D], theme: 'holz' },
  { id: 'fr-bruecke-2', unlockKey: 'fr-gate-2', center: [46, -0.18, 0], size: [8, 0.36, D], theme: 'holz' },
  { id: 'fr-bruecke-3', unlockKey: 'fr-gate-3', center: [98, FR_UPPER - 0.18, 0], size: [8, 0.36, D], theme: 'holz' },
];

export const FLUCHTRAUM: GipfelCourseSpec = {
  id: 'fluchtraum',
  parMs: 120_000,
  surround: 'keine',
  name: 'Fluchtraum',
  subtitle: 'Drei Räume: Rechenrätsel schlagen Brücken, Hebel, Platten und Knöpfe öffnen die Türen',
  difficulty: 'mittel',
  defaultCamera: 'side25d',
  skyColor: '#e4dccb',
  fogColor: '#e4dccb',
  spawn: [-14.5, 0.04, 0],
  fallY: FR_FALL_Y,
  goalPos: [117, FR_UPPER, 0],
  dioramaCenter: [51, 3, 0],
  dioramaDistance: 120,
  kenney: parts,
  decor,
  blocks: kenneySolidBlocks(parts, 'fr-boden'),
  bridges,
  platforms: [],
  mechanism: FR_MECHANISM,
  riddlesRequired: true,
  springs: [{ id: 'fr-spring-1', pos: [-8, 0, 1.2], boost: 12.2 }],
  checkpoints: [
    { id: 'fr-cp-1', pos: [22, 0, 0] },
    { id: 'fr-cp-2', pos: [33, 0, 0] },
    { id: 'fr-cp-3', pos: [69, 0, 0] },
    { id: 'fr-cp-4', pos: [89, FR_UPPER, 0] },
  ],
  stars: [
    { id: 'fr-star-1', pos: [-6, 1.4, 0] },
    { id: 'fr-star-2', pos: [14, 1.4, 0] },
    { id: 'fr-star-3', pos: [46, 1.4, 0] },
    { id: 'fr-star-4', pos: [60, 1.4, 0] },
    { id: 'fr-star-5', pos: [84.5, 3.4, 0] },
    { id: 'fr-star-6', pos: [98, FR_UPPER + 1.4, 0] },
  ],
  riddleGates: [
    { id: 'fr-gate-1', label: 'Rätseltor Eingangshalle', gatePos: [8, 1.4, 0], gateHalf: [1.1, 1.2, 1.6], bridgeBlockId: 'fr-bruecke-1', shortcutTarget: [20, 0, 0] },
    { id: 'fr-gate-2', label: 'Rätseltor Kellerhalle', gatePos: [40, 1.4, 0], gateHalf: [1.1, 1.2, 1.6], bridgeBlockId: 'fr-bruecke-2', shortcutTarget: [52, 0, 0] },
    { id: 'fr-gate-3', label: 'Rätseltor Turmzimmer', gatePos: [92, FR_UPPER + 1.4, 0], gateHalf: [1.1, 1.2, 1.6], bridgeBlockId: 'fr-bruecke-3', shortcutTarget: [104, FR_UPPER, 0] },
  ],
  coopSwitches: [],
  signs: [
    { id: 'fr-sign-start', pos: [-14, 2.2, -0.9], text: 'Fluchtraum: findet den Ausgang' },
    { id: 'fr-sign-tor', pos: [5, 2.4, -0.9], text: 'Rätseltor: löse die Aufgabe, dann baut sich die Brücke' },
    { id: 'fr-sign-platten', pos: [46, 2.4, -0.9], text: 'Zwei Platten gleichzeitig: zu zweit oder schnell nacheinander' },
    { id: 'fr-sign-knopf', pos: [102, FR_UPPER + 2.2, -0.9], text: 'Knopf: schnell zum Gitter!' },
  ],
  checkpointMaxSkip: 0,
  deco: [],
};
