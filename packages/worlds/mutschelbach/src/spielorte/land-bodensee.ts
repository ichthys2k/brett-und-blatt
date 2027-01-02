/*
 * Spiel-Schauplätze am Bodensee und am Schwarzwaldrand: Hafen, Pfahlbauten, Blumeninsel und Uhrmacherhof. Alpen und
 * Westschlucht gehören zur Landschaft der Welt; ihre Nachbildungen stehen nur in der Miniaturwelt.
 */
import type { KenneyRotY, KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import { landOrt, type Deko } from './land';
import { KACHEL, NATUR, TOWN, teil, type Bauwerk, type OrtTeil, type SpielOrt } from './teile';

type Farbe = readonly [number, number, number];
const CASTLE = 'castle-kit';
const BOOTE = 'watercraft-kit';

const WASSER: Farbe = [80, 148, 196];
const MAUER: Farbe = [166, 160, 150];
const WEISS: Farbe = [244, 240, 230];
const ROT: Farbe = [196, 66, 54];
const HOLZ: Farbe = [128, 90, 58];
const HOLZ_HELL: Farbe = [176, 134, 86];
const HOLZ_DUNKEL: Farbe = [92, 60, 40];
const STROH: Farbe = [202, 168, 96];
const GOLD: Farbe = [232, 190, 74];
const DUNKEL: Farbe = [52, 44, 46];
const ZIEGEL: Farbe = [168, 74, 54];

const bunt = (t: OrtTeil, farbe: Farbe): OrtTeil => ({ ...t, farbe });
/** Quader: Mitte (x, z), Unterkante y, Kanten w × h × d. */
const klotz = (x: number, y: number, z: number, w: number, h: number, d: number, farbe: Farbe, solid = false): OrtTeil => bunt(teil(TOWN, 'wall-block', x, y, z, [w, h, d], 0, solid), farbe);
/** Spitzes Dach über einem Grundriss von w × d. */
const dach = (x: number, y: number, z: number, w: number, h: number, d: number, farbe: Farbe): OrtTeil => bunt(teil(TOWN, 'roof-high-point', x, y, z, [w / 1.1, h, d / 1.1]), farbe);
const ding = (kit: string, model: string, x: number, y: number, z: number, scale: number | KenneyVec3, farbe?: Farbe, rotY: KenneyRotY = 0, solid = false): OrtTeil => {
  const t = teil(kit, model, x, y, z, scale, rotY, solid);
  return farbe ? bunt(t, farbe) : t;
};

/* ---------- Hafen von Friedrichshafen ---------- */

function hafenbecken(): Bauwerk {
  const teile: OrtTeil[] = [klotz(0, 0, -14.5, 54, 0.14, 13, WASSER)];
  // Kaimauer mit Pollern; zwei Lücken für die Stege.
  for (let x = -25.5; x <= 25.5; x += 3) {
    if (Math.abs(x) === 7.5) teile.push(klotz(x, 0.1, -10.6, 2, 0.16, 6, HOLZ_HELL));
    else teile.push(klotz(x, 0, -7.6, 3, 0.7, 0.9, MAUER, true), klotz(x, 0.7, -7.6, 0.3, 0.45, 0.3, DUNKEL));
  }
  teile.push(
    ding(BOOTE, 'ship-small', -13, 0, -16, 1, undefined, 90),
    ding(BOOTE, 'boat-sail-a', -2, 0.1, -17, 1.3),
    ding(BOOTE, 'boat-sail-a', 13, 0.1, -13.5, 1, undefined, 90),
    ding(BOOTE, 'boat-tug-a', 4, 0.1, -12, 1.2, undefined, 270),
    ding('pirate-kit', 'boat-row-small', -6, 0.1, -10.5, 0.8),
    ding('pirate-kit', 'boat-row-small', 10.5, 0.1, -10.5, 0.8, undefined, 180),
    ding(BOOTE, 'buoy', 1, 0, -20, 1.2),
    ding(BOOTE, 'buoy-flag', 18, 0, -19, 1.2),
  );
  return { name: 'becken', teile };
}

/** Rot-weißer Leuchtturm an der Ostmole. */
function leuchtturm(x: number, z: number): Bauwerk {
  const teile: OrtTeil[] = [klotz(x, 0, z, 5, 0.9, 5, MAUER, true)];
  for (let i = 0; i < 6; i += 1) teile.push(ding(CASTLE, 'tower-hexagon-mid', x, 0.9 + i * 1.7, z, [3.6 - i * 0.2, 3.7, 3.6 - i * 0.2], i % 2 ? WEISS : ROT));
  teile.push(klotz(x, 11.1, z, 2.8, 0.25, 2.8, DUNKEL), klotz(x, 11.35, z, 1.4, 1.5, 1.4, [255, 222, 120]), dach(x, 12.85, z, 2.6, 2, 2.6, ROT));
  return { name: 'leuchtturm', teile };
}

/** Die Schlosskirche mit ihren zwei Zwiebeltürmen. */
function schlosskirche(): Bauwerk {
  const teile: OrtTeil[] = [klotz(-19, 0, -25.5, 5, 7, 4, WEISS, true), dach(-19, 7, -25.5, 5.4, 3, 4.4, ZIEGEL)];
  for (const x of [-23, -15]) {
    teile.push(klotz(x, 0, -25, 3, 12, 3, WEISS, true), klotz(x, 12, -25, 3.4, 0.4, 3.4, MAUER));
    teile.push(klotz(x, 12.4, -25, 2.2, 1.1, 2.2, [108, 140, 120]), klotz(x, 13.5, -25, 3, 1.2, 3, [108, 140, 120]), dach(x, 14.7, -25, 2.8, 2.6, 2.8, [96, 128, 108]), klotz(x, 17.2, -25, 0.25, 1.2, 0.25, GOLD));
    for (const y of [4, 8.5]) teile.push(klotz(x, y, -23.45, 0.9, 1.6, 0.12, DUNKEL));
  }
  return { name: 'schlosskirche', teile };
}

/** Schneeberge jenseits des Wassers (die echten Alpen liegen in der Welt im Süden). */
function alpen(): Bauwerk {
  const berge: readonly [x: number, z: number, breit: number, hoch: number][] = [
    [-9, -26, 8, 11], [-3, -27, 7, 8], [3, -25.5, 9, 14], [10, -27, 7, 10], [16, -26, 8, 12], [22, -27, 7, 8], [27, -26, 6, 10], [-27.5, -27, 5, 9],
  ];
  return {
    name: 'alpen',
    nurMiniatur: true,
    teile: berge.flatMap(([x, z, b, h]) => [dach(x, 0, z, b, h, 6, [112, 132, 158]), dach(x, h * 0.62, z, b * 0.4, h * 0.39, 6 * 0.4, [248, 250, 255])]),
  };
}

const HAFEN = landOrt({
  id: 'bodenseehafen',
  name: 'Hafen von Friedrichshafen',
  text: 'Auf der Kaimauer, mit Booten und Blick auf die Alpen.',
  tisch: [0, 6],
  spiele: [
    { id: 'battleship', knopf: 'Schiffe versenken spielen' },
    { id: 'hangman', knopf: 'Galgenmännchen spielen' },
  ],
  schmuck: [
    [BOOTE, 'buoy', -4.6, -1.6, 1.2, 0, true],
    [BOOTE, 'buoy', 4.6, -1.6, 1.2, 0, true],
    ['survival-kit', 'barrel', -4.8, 1, KACHEL * 1.2, 0, true],
    ['survival-kit', 'box', -4.8, 2.2, KACHEL, 0, true],
    ['pirate-kit', 'crate', 4.8, 1.2, 0.8, 0, true],
    ['survival-kit', 'fish', 4.8, 1.2, KACHEL, 0, false, 0.65],
    [TOWN, 'lantern', -3.4, -3.8, KACHEL * 0.9, 0, true],
    [TOWN, 'lantern', 3.4, -3.8, KACHEL * 0.9, 0, true],
    ['survival-kit', 'signpost', 5.2, -3.6, KACHEL, 0, true],
  ],
  bauten: () => {
    // Hafenkran und Ladung am Kai.
    const kran: OrtTeil[] = [klotz(20, 0, -3, 2.4, 0.8, 2.4, MAUER, true), klotz(20, 0.8, -3, 0.7, 7, 0.7, GOLD, true), klotz(18, 7.4, -3, 5.4, 0.5, 0.5, GOLD), klotz(15.6, 4.4, -3, 0.08, 3, 0.08, DUNKEL), klotz(15.6, 3.4, -3, 1.2, 1, 1.2, HOLZ), klotz(21, 6.2, -3, 1.6, 1.4, 1.4, ROT)];
    const ladung: OrtTeil[] = [ding(BOOTE, 'cargo-container-a', -20, 0, -3, 1.3, undefined, 90, true), ding(BOOTE, 'cargo-container-b', -20, 1.43, -3, 1.3, undefined, 90), ding(BOOTE, 'cargo-container-c', -20, 0, 0, 1.3, undefined, 90, true), ding(BOOTE, 'cargo-pile-a', -25, 0, -2, 1.2, undefined, 0, true)];
    return [hafenbecken(), leuchtturm(23, -18), schlosskirche(), alpen(), { name: 'kran', teile: kran }, { name: 'ladung', teile: ladung }];
  },
  boden: '#b2a88e',
  streu: [{ modelle: ['nature-kit/tree_default', 'nature-kit/tree_oak'], anzahl: 35, groesse: [3.5, 5], saat: 41, ring: [36, 60] }],
});

/* ---------- Pfahlbauten ---------- */

/** Haus auf Pfählen mit Schilfdach; der Boden liegt 1,6 m über dem Wasser. */
function pfahlhaus(x: number, z: number, w: number, d: number): OrtTeil[] {
  const out: OrtTeil[] = [];
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) out.push(ding(TOWN, 'pillar-wood', x + sx * (w / 2 + 0.2), 0, z + sz * (d / 2 + 0.2), [1.6, 1.6, 1.6], HOLZ_DUNKEL, 0, true));
  out.push(klotz(x, 1.6, z, w + 1, 0.22, d + 1, HOLZ_HELL), klotz(x, 1.82, z, w, 1.9, d, HOLZ), klotz(x, 1.82, z + d / 2 + 0.03, 0.9, 1.3, 0.1, DUNKEL));
  out.push(dach(x, 3.72, z, w + 1.2, 3.2, d + 1.2, STROH), klotz(x, 6.6, z, 0.16, 0.9, 0.16, HOLZ_DUNKEL));
  return out;
}

function pfahldorf(): Bauwerk {
  const teile: OrtTeil[] = [klotz(0, 0, -15.5, 48, 0.14, 17, WASSER)];
  const haeuser: readonly [x: number, z: number, w: number, d: number][] = [[-17, -13, 4, 3.4], [-9, -19, 4.4, 3.6], [0, -14, 5, 4], [9, -19.5, 4, 3.4], [17, -14, 4.4, 3.6]];
  for (const [x, z, w, d] of haeuser) teile.push(...pfahlhaus(x, z, w, d));
  // Stege: vom Ufer zum mittleren Haus und quer zwischen den Häusern.
  for (let z = -6.5; z >= -11; z -= 1.5) teile.push(klotz(0, 1.45 - (z === -6.5 ? 1 : 0), z, 1.6, 0.18, 1.4, HOLZ_HELL));
  for (let x = -16; x <= 16; x += 2) if (Math.abs(x) > 3) teile.push(klotz(x, 1.35, -13.4, 1.9, 0.18, 1.3, HOLZ_HELL));
  for (let x = -16; x <= 16; x += 4) teile.push(klotz(x, 0, -13.4, 0.3, 1.35, 0.3, HOLZ_DUNKEL));
  teile.push(ding(NATUR, 'canoe', -6, 0.12, -9, 4, HOLZ_DUNKEL, 90), ding(NATUR, 'canoe', 12, 0.12, -9.5, 3.6, HOLZ, 90));
  return { name: 'dorf', teile };
}

/** Schilf am Ufer und im flachen Wasser. */
function schilf(): Bauwerk {
  const orte: readonly (readonly [number, number])[] = [[-23, -7], [-20, -8], [-15, -7], [-11, -8.5], [7, -7], [15, -7.5], [20, -8], [23, -10], [-23, -20], [-14, -23], [4, -23], [14, -23.5]];
  return {
    name: 'schilf',
    teile: orte.flatMap(([x, z], i) => [ding(NATUR, 'crops_bambooStageA', x, 0, z, 2.6, [178, 160, 92]), ding(NATUR, 'crops_wheatStageB', x + 1.1, 0, z + 0.4 * (i % 3), 2.6, [150, 158, 78])]),
  };
}

const PFAHLBAUTEN = landOrt({
  id: 'pfahlbauten',
  name: 'Pfahlbauten',
  text: 'Stege, Schilfdächer und der Geruch von Lagerfeuer.',
  tisch: [0, 8],
  spiele: [{ id: 'mau-mau', knopf: 'Mau-Mau spielen' }],
  schmuck: [
    ['survival-kit', 'campfire-pit', -4.4, -0.4, KACHEL * 1.2, 0, true],
    ['survival-kit', 'campfire-stand', -4.4, -0.4, KACHEL * 1.2],
    [NATUR, 'log', -4.6, 2, 2.4, 90, true],
    [NATUR, 'pot_large', 4.4, -1.6, 2.4, 0, true],
    [NATUR, 'pot_large', 5, -0.4, 1.8, 0, true],
    ['survival-kit', 'fish', 4.4, -1.6, KACHEL, 0, false, 0.5],
    [NATUR, 'log_stack', 4.8, 1.8, 2.2, 0, true],
    [NATUR, 'crops_bambooStageA', -4.8, -3.8, 2.2],
    [NATUR, 'crops_bambooStageA', 4.8, -3.8, 2.2],
  ],
  bauten: () => {
    // Palisade als Rahmen.
    const zaun = (x: number): Bauwerk => ({ name: x < 0 ? 'palisade-west' : 'palisade-ost', teile: Array.from({ length: 10 }, (_, i) => ding(TOWN, 'pillar-wood', x, 0, -4 + i * 1.1, [2.2, 2 + (i % 3) * 0.35, 2.2], HOLZ_DUNKEL, 0, true)) });
    return [pfahldorf(), schilf(), zaun(-19), zaun(19)];
  },
  boden: '#9a9c68',
});

/* ---------- Blumeninsel ---------- */

const BLUETEN: readonly (readonly [model: string, farbe: Farbe])[] = [
  ['flower_redA', [206, 62, 66]],
  ['flower_yellowA', [242, 196, 60]],
  ['flower_purpleA', [140, 88, 176]],
  ['flower_redB', [236, 128, 166]],
  ['flower_yellowB', [238, 138, 52]],
];

/** Ein Beet als farbiger Streifen mit Blumen darauf, in x-Richtung (`laengs` false) oder z-Richtung. */
function beet(x: number, z: number, laenge: number, art: number, laengs = false): OrtTeil[] {
  const [model, farbe] = BLUETEN[art % BLUETEN.length]!;
  const out: OrtTeil[] = [klotz(x, 0, z, laengs ? 1.1 : laenge, 0.18, laengs ? laenge : 1.1, farbe)];
  for (let d = -laenge / 2 + 0.6; d < laenge / 2 - 0.3; d += 1.4) out.push(ding(NATUR, model, laengs ? x : x + d, 0.15, laengs ? z + d : z, 2.8));
  return out;
}

/** Das gelbe Schlösschen im Norden. */
function inselschloss(): Bauwerk {
  const gelb: Farbe = [240, 204, 128];
  const teile: OrtTeil[] = [klotz(0, 0, -11.8, 11, 4.4, 3, gelb, true), klotz(0, 4.4, -11.6, 3.4, 1.6, 3, gelb), dach(0, 6, -11.6, 3.8, 2.4, 3.4, ZIEGEL)];
  for (const s of [-1, 1]) teile.push(dach(s * 3.6, 4.4, -11.8, 4, 2.2, 3.4, ZIEGEL), klotz(s * 7, 0, -11.6, 3, 5.4, 3.2, gelb, true), dach(s * 7, 5.4, -11.6, 3.4, 2.6, 3.6, ZIEGEL));
  for (const x of [-7, -4.2, -2, 2, 4.2, 7]) for (const y of [0.9, 2.8]) teile.push(klotz(x, y, Math.abs(x) === 7 ? -9.95 : -10.25, 0.7, 1.1, 0.1, [90, 100, 130]));
  teile.push(klotz(0, 0, -10.25, 1.3, 2.4, 0.1, HOLZ));
  return { name: 'inselschloss', teile };
}

const BLUMENINSEL = landOrt({
  id: 'blumeninsel',
  name: 'Blumeninsel',
  text: 'Beete in bunten Reihen, Palmen und viel Duft.',
  tisch: [0, 6],
  spiele: [{ id: 'ligretto', knopf: 'Kartenblitz spielen' }],
  schmuck: [
    ...[0, 1, 2, 3].flatMap((i): Deko[] => [
      [NATUR, BLUETEN[i]![0], -4.4, -2 + i * 1.3, 2.8],
      [NATUR, BLUETEN[i + 1]![0], 4.4, -2 + i * 1.3, 2.8],
    ]),
    [NATUR, 'pot_large', -4.6, -3.6, 2.4, 0, true],
    [NATUR, 'pot_large', 4.6, -3.6, 2.4, 0, true],
    [NATUR, 'plant_bushDetailed', -4.6, -3.6, 1.8, 0, false, 0.4],
    [NATUR, 'plant_bushDetailed', 4.6, -3.6, 1.8, 0, false, 0.4],
  ],
  bauten: () => {
    const beete: OrtTeil[] = [];
    for (let i = 0; i < 5; i += 1) beete.push(...beet(-5.8, -8 + i * 1.3, 9, i), ...beet(5.8, -8 + i * 1.3, 9, i + 2));
    const raender: OrtTeil[] = [];
    for (let i = 0; i < 3; i += 1) raender.push(...beet(-12.4 + i * 1.3, 2, 9, i + 1, true), ...beet(12.4 - i * 1.3, 2, 9, i + 3, true));
    // Eine große Blüte als Blumenfigur auf der Mittelachse.
    const bluete: OrtTeil[] = [klotz(0, 0, -7, 0.4, 3, 0.4, [86, 140, 60], true)];
    for (let i = 0; i < 8; i += 1) {
      const w = (i / 8) * Math.PI * 2;
      bluete.push(klotz(Math.cos(w) * 1.4, 3.7 + Math.sin(w) * 1.4, -7, 0.95, 0.95, 0.5, BLUETEN[i % 2 ? 3 : 0]![1]));
    }
    bluete.push(klotz(0, 3.5, -6.8, 1.4, 1.4, 0.6, BLUETEN[1]![1]));
    const palmen: OrtTeil[] = ([[-11.5, -10, 'tree_palmDetailedTall'], [11.5, -10, 'tree_palmDetailedTall'], [-12, -4.5, 'tree_palmShort'], [12, -4.5, 'tree_palmShort']] as const).map(([x, z, m]) => teil(NATUR, m, x, 0, z, 3.4, 0, true));
    return [inselschloss(), // Als ein Bauwerk um den Tisch, damit die Beete in der Miniaturwelt nicht ins Schloss rücken.
      { name: 'beete', teile: [...beete, ...raender] }, { name: 'bluete', teile: bluete }, { name: 'palmen', teile: palmen }];
  },
  boden: '#78ac52',
  streu: [{ modelle: ['nature-kit/tree_default', 'nature-kit/tree_palmShort', 'nature-kit/tree_fat'], anzahl: 35, groesse: [3, 4.5], saat: 57, ring: [36, 60] }],
});

/* ---------- Uhrmacherhof ---------- */

/** Die riesige Kuckucksuhr: Gehäuse, Giebel, Zifferblatt, Kuckuckstür, Pendel und Gewichte. */
function kuckucksuhr(): Bauwerk {
  const z = -10;
  const vorn = z + 2;
  const teile: OrtTeil[] = [klotz(0, 0, z, 6, 2.6, 4, MAUER, true), klotz(0, 4.6, z, 10, 8, 4, HOLZ), klotz(0, 4.2, z, 11, 0.5, 4.6, HOLZ_DUNKEL)];
  for (const x of [-4.6, 4.6]) teile.push(klotz(x, 2.6, z, 0.8, 2, 3.6, HOLZ, true), klotz(x, 0, z, 1, 2.6, 4, HOLZ_DUNKEL, true));
  // Gestufter Giebel mit weit überstehendem Dach.
  for (let i = 0; i < 6; i += 1) {
    const b = 11 - i * 2;
    teile.push(klotz(0, 12.6 + i * 0.95, z, Math.max(0.8, b - 1), 0.95, 4, HOLZ));
    for (const s of [-1, 1]) teile.push(klotz(s * (b / 2 + 0.1), 12.7 + i * 0.95, z, 1.5, 0.55, 5, HOLZ_DUNKEL));
  }
  teile.push(klotz(0, 18.3, z, 0.6, 1.4, 5, HOLZ_DUNKEL));
  // Zifferblatt mit Strichen und Zeigern (zehn nach zehn).
  teile.push(klotz(0, 5.9, vorn + 0.15, 4.2, 5.4, 0.3, WEISS), klotz(0, 6.5, vorn + 0.16, 5.4, 4.2, 0.3, WEISS));
  for (let i = 0; i < 12; i += 1) {
    const w = (i / 12) * Math.PI * 2;
    teile.push(klotz(Math.sin(w) * 2.3, 8.4 + Math.cos(w) * 2.3, vorn + 0.35, 0.3, 0.4, 0.15, GOLD));
  }
  teile.push(klotz(0, 8.4, vorn + 0.45, 0.22, 2, 0.1, DUNKEL), klotz(-0.75, 8.5, vorn + 0.46, 1.5, 0.28, 0.1, DUNKEL), klotz(0, 8.35, vorn + 0.52, 0.55, 0.55, 0.12, GOLD));
  // Der Kuckuck vor seiner offenen Tür.
  teile.push(klotz(0, 12.2, vorn + 0.1, 2.2, 2.4, 0.15, DUNKEL), klotz(-1.5, 12.2, vorn + 0.4, 0.15, 2.4, 0.9, HOLZ_HELL), klotz(1.5, 12.2, vorn + 0.4, 0.15, 2.4, 0.9, HOLZ_HELL));
  teile.push(klotz(0, 12, vorn + 0.8, 1.6, 0.25, 1.6, HOLZ_HELL), ding('cube-pets', 'animal-parrot', 0, 12.25, vorn + 0.9, 0.9, [226, 148, 60]));
  // Geschnitzte Blätter.
  for (const s of [-1, 1]) for (const [x, y] of [[5, 5.4], [5.1, 7.6], [5, 9.8], [4.6, 12]] as const) teile.push(ding(NATUR, 'plant_bushLarge', s * x, y, vorn, 4.4, [88, 104, 52]));
  // Pendel und die zwei Tannenzapfen an ihren Ketten.
  teile.push(klotz(0, 1.4, vorn + 0.5, 0.25, 3, 0.15, HOLZ_DUNKEL), klotz(0, 0.5, vorn + 0.55, 1.6, 1.8, 0.25, GOLD), klotz(0, 0.8, vorn + 0.56, 2.1, 1.2, 0.25, GOLD));
  for (const s of [-1, 1]) {
    teile.push(klotz(s * 2.6, 2.4, vorn + 0.3, 0.1, 2.2, 0.1, MAUER), klotz(s * 2.6, 1.9, vorn + 0.3, 0.8, 0.6, 0.6, HOLZ_DUNKEL), klotz(s * 2.6, 1.2, vorn + 0.3, 1.1, 0.7, 0.8, HOLZ), klotz(s * 2.6, 0.6, vorn + 0.3, 0.7, 0.6, 0.55, HOLZ_DUNKEL));
  }
  return { name: 'kuckucksuhr', teile };
}

/** Werkstatt des Uhrmachers mit großen Zahnrädern. */
function werkstatt(): Bauwerk {
  const teile: OrtTeil[] = [klotz(16, 0, -1, 5, 3.6, 7, [236, 224, 200], true), klotz(16, 3.6, -1, 5.4, 0.3, 7.4, HOLZ_DUNKEL)];
  for (const z of [-2.8, 0.8]) teile.push(dach(16, 3.9, z, 5.8, 3.4, 3.8, [112, 58, 44]));
  teile.push(klotz(13.45, 0, -1, 0.12, 2.4, 1.2, HOLZ), klotz(13.45, 1.4, -3.2, 0.12, 1.1, 1, DUNKEL), klotz(13.45, 1.4, 1.2, 0.12, 1.1, 1, DUNKEL));
  teile.push(ding(TOWN, 'wheel', 12.4, 0.2, 3.4, 5, [196, 156, 72], 0, true), ding(TOWN, 'wheel', 12.5, 1.4, 4.8, 2.8, [150, 110, 70]));
  return { name: 'werkstatt', teile };
}

/** Tannen des Schwarzwalds. */
const tannen = (name: string, orte: readonly (readonly [number, number, number])[]): Bauwerk => ({ name, teile: orte.map(([x, z, g], i) => teil(NATUR, i % 2 ? 'tree_pineTallA' : 'tree_pineDefaultA', x, 0, z, g, 0, true)) });

/** Die Westschlucht mit Wasser auf dem Grund (in der Welt liegt sie westlich des Platzes). */
function schlucht(): Bauwerk {
  const teile: OrtTeil[] = [klotz(-20, 0, -4, 4, 0.14, 40, WASSER)];
  for (let i = 0; i < 9; i += 1) {
    const z = -22 + i * 4.5;
    teile.push(ding(NATUR, 'cliff_block_rock', -23.2, 0, z, [2.6, 2.5 + (i % 3), 4.5]), ding(NATUR, 'cliff_blockHalf_rock', -17, 0, z, [1.8, 1.6, 4.5]));
    teile.push(ding(NATUR, 'tree_pineRoundA', -23.2, 2.5 + (i % 3), z, 2.6));
  }
  return { name: 'westschlucht', teile, nurMiniatur: true };
}

const UHRMACHERHOF = landOrt({
  id: 'uhrmacherhof',
  name: 'Uhrmacherhof an der Westschlucht',
  text: 'Unter der riesigen Kuckucksuhr wird gerechnet.',
  tisch: [3, 10],
  spiele: [{ id: 'target-number', knopf: 'Zielzahl spielen' }],
  schmuck: [
    [TOWN, 'wheel', -4.4, -1, KACHEL * 1.8, 0, true],
    [TOWN, 'wheel', -4.4, 0.4, KACHEL * 1.2, 0, true],
    ['survival-kit', 'workbench', 4.6, -1, KACHEL * 1.2, 270, true],
    ['survival-kit', 'tool-hammer', 4.6, -1, KACHEL, 0, false, 0.9],
    ['survival-kit', 'resource-planks', -4.6, 2.4, KACHEL, 0, true],
    [NATUR, 'log_stack', 4.8, 1.4, 2.2, 0, true],
    [TOWN, 'lantern', -3.4, -3.6, KACHEL * 0.9, 0, true],
    [TOWN, 'lantern', 3.4, -3.6, KACHEL * 0.9, 0, true],
  ],
  bauten: () => [
    kuckucksuhr(),
    werkstatt(),
    tannen('tannen-nord', [[-11, -18, 6], [-7, -21, 5], [9, -19, 6.5], [14, -16, 5.5], [19, -20, 6], [21, -12, 5], [1, -22, 5.5]]),
    tannen('tannen-west', [[-13, -10, 5.5], [-14, -3, 4.5], [-12.5, 5, 5]]),
    tannen('tannen-ost', [[21.5, -5, 5], [22, 4, 4.5], [20.5, 10, 4]]),
    schlucht(),
  ],
  boden: '#6f8f4e',
  streu: [{ modelle: ['nature-kit/tree_pineTallA', 'nature-kit/tree_pineDefaultA', 'nature-kit/tree_pineRoundA'], anzahl: 60, groesse: [4, 6.5], saat: 73, ring: [34, 60] }],
});

export const BODENSEE_ORTE: readonly SpielOrt[] = [HAFEN, PFAHLBAUTEN, BLUMENINSEL, UHRMACHERHOF];
