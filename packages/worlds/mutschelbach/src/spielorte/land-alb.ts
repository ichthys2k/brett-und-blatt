/*
 * Spiel-Schauplätze auf der Alb, an Donau und Neckar: je ein Tisch mit etwas Schmuck und großen, von Süden gut
 * erkennbaren Wahrzeichen aus Kenney-Teilen. Reine Daten. Die Burg Achalm steht schon in der Welt (`wahrzeichen.ts`).
 */
import type { KenneyRotY, KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import { HIMMEL, landOrt } from './land';
import { KACHEL, NATUR, TOWN, teil, type Bauwerk, type OrtTeil, type SpielOrt } from './teile';

const CASTLE = 'castle-kit';
const SURVIVAL = 'survival-kit';
const HOLIDAY = 'holiday-kit';
const MOEBEL = 'furniture-kit';

type Farbe = readonly [number, number, number];
const KALK: Farbe = [226, 220, 200];
const KALK_DUNKEL: Farbe = [188, 180, 158];
const SANDSTEIN: Farbe = [204, 160, 112];
const SANDSTEIN_DUNKEL: Farbe = [170, 128, 92];
const WEISS: Farbe = [244, 242, 236];
const HOLZ: Farbe = [150, 106, 66];
const DUNKEL: Farbe = [66, 58, 56];
const ROT: Farbe = [200, 60, 50];
const BLAU: Farbe = [60, 100, 190];
const GELB: Farbe = [240, 196, 56];
const GRUEN: Farbe = [70, 150, 80];
const ORANGE: Farbe = [244, 130, 40];
const GOLD: Farbe = [236, 190, 70];
const WASSER: Farbe = [96, 158, 214];
const GISCHT: Farbe = [224, 242, 252];
const FEUER: Farbe = [255, 150, 40];
const DACH: Farbe = [170, 70, 50];
const STROH: Farbe = [206, 170, 90];

const werk = (name: string, ...teile: OrtTeil[]): Bauwerk => ({ name, teile });
const bunt = (t: OrtTeil, farbe: Farbe): OrtTeil => ({ ...t, farbe });
/** Gefärbter Quader: Mitte (x, z), Unterkante y, Kanten w × h × d. */
const q = (x: number, y: number, z: number, w: number, h: number, d: number, farbe: Farbe, solid = false): OrtTeil => bunt(teil(TOWN, 'wall-block', x, y, z, [w, h, d], 0, solid), farbe);

/** Viereckturm: Sockel, Geschosse und ein spitzes Dach (oder ein offener, abgebrochener Kranz). */
function turm(x: number, z: number, breite: number, geschosse: number, farbe: Farbe, dach: Farbe | null = DACH, y = 0, hoch = breite): OrtTeil[] {
  const teile = [bunt(teil(CASTLE, 'tower-square-base', x, y, z, [breite, hoch, breite], 0, y === 0), farbe)];
  for (let i = 1; i <= geschosse; i += 1) teile.push(bunt(teil(CASTLE, i === geschosse ? 'tower-square-mid-windows' : 'tower-square-mid', x, y + i * hoch, z, [breite, hoch, breite]), farbe));
  const oben = y + (geschosse + 1) * hoch;
  if (dach) teile.push(bunt(teil(CASTLE, 'tower-square-roof', x, oben, z, [breite * 1.1, hoch * 0.9, breite * 1.1]), dach));
  else {
    // Abgebrochene Mauerkrone: ungleich hohe Stümpfe an den Ecken.
    for (const [sx, sz, h] of [[-1, -1, 0.9], [1, -1, 0.5], [-1, 1, 0.3], [1, 1, 0.15]] as const) teile.push(q(x + sx * breite * 0.34, oben, z + sz * breite * 0.34, breite * 0.24, hoch * h, breite * 0.24, farbe));
  }
  return teile;
}

/** Mauer von West nach Ost mit Zinnen. */
function mauer(x0: number, x1: number, z: number, hoehe: number, farbe: Farbe, dicke = 1.6): OrtTeil[] {
  const n = Math.max(1, Math.round((x1 - x0) / 4));
  const b = (x1 - x0) / n;
  return Array.from({ length: n }, (_, i) => {
    const x = x0 + (i + 0.5) * b;
    return [q(x, 0, z, b, hoehe, dicke, farbe, true), q(x - b * 0.22, hoehe, z, b * 0.34, 0.7, dicke, farbe)];
  }).flat();
}

/** Satteldach-Haus: Wände und Dach, Tür und Fenster zum Süden. */
function haus(x: number, z: number, w: number, h: number, d: number, wand: Farbe, dach: Farbe = DACH, y = 0): OrtTeil[] {
  const teile = [q(x, y, z, w, h, d, wand, y === 0), bunt(teil(TOWN, 'roof-gable', x, y + h, z, [w, h * 1.1, d]), dach)];
  teile.push(q(x, y, z + d / 2 + 0.05, w * 0.16, Math.min(2.4, h * 0.6), 0.2, HOLZ));
  for (const s of [-1, 1]) teile.push(q(x + s * w * 0.3, y + h * 0.5, z + d / 2 + 0.05, w * 0.13, h * 0.22, 0.2, DUNKEL));
  return teile;
}

const mast = (x: number, z: number, hoehe: number, tuch: Farbe, rotY: KenneyRotY = 0, y = 0): OrtTeil[] => [
  teil(TOWN, 'pillar-wood', x, y, z, [1.6, hoehe, 1.6], 0, y === 0),
  bunt(teil(CASTLE, 'flag-wide', x, y + hoehe - 2.8, z, 3.2, rotY), tuch),
];

const natur = (model: string, x: number, z: number, scale: number | KenneyVec3, solid = false, y = 0): OrtTeil => teil(NATUR, model, x, y, z, scale, 0, solid);

// ---------- Achalm: zwei Turmruinen gegenüber (die Burg in der Mitte steht schon in der Welt) ----------
const ruine = (name: string, x: number, z: number, s: number, farbe: Farbe, banner: Farbe): Bauwerk =>
  werk(
    name,
    ...turm(x, z, 5.2, 2, farbe, null, 0, 4.2),
    q(x - s * 4.2, 0, z, 2.6, 2.4, 1.2, farbe, true),
    q(x, 0, z - 4.4, 1.2, 3.2, 2.8, farbe, true),
    q(x, 0, z - 7, 1.2, 1.4, 2, KALK_DUNKEL, true),
    ...mast(x + s * 4, z + 3, 9, banner),
    teil(NATUR, 'rock_largeD', x + s * 3.4, 0, z - 2, 2.6, 0, true),
    teil(NATUR, 'rock_smallA', x - s * 3, 0, z + 3.6, 4),
    teil(NATUR, 'rock_smallB', x - s * 1.4, 0, z + 4.2, 3),
    teil(NATUR, 'plant_bushLarge', x + s * 1.5, 0, z + 3.6, 4),
  );

// ---------- Georgenberg: Startwiese mit Windsäcken ----------
/** Windsack: Mast und ein nach Osten wehender, gestreifter Schlauch. */
const windsack = (name: string, x: number, z: number, hoehe: number): Bauwerk =>
  werk(
    name,
    teil(TOWN, 'pillar-wood', x, 0, z, [1.8, hoehe, 1.8], 0, true),
    ...[0, 1, 2, 3, 4].map((i) => q(x + 0.7 + i * 0.95, hoehe - 1.5 + i * 0.06, z, 0.95, 1.5 - i * 0.2, 1.5 - i * 0.2, i % 2 ? WEISS : ORANGE)),
    teil(NATUR, 'stone_smallA', x - 0.8, 0, z, 3),
  );
/** Hängegleiter von oben erkennbar: breite Flügel, Rumpf, Leitwerk. */
const gleiter = (name: string, x: number, y: number, z: number, farbe: Farbe): Bauwerk =>
  werk(
    name,
    q(x, y, z, 2.6, 0.25, 1.8, farbe),
    ...[-1, 1].flatMap((s) => [q(x + s * 2.2, y + 0.25, z + 0.4, 1.8, 0.22, 1.4, WEISS), q(x + s * 3.8, y + 0.5, z + 0.8, 1.4, 0.2, 1, farbe)]),
    q(x, y - 0.4, z + 0.6, 0.6, 0.5, 3.4, HOLZ),
    q(x, y - 0.2, z + 2.3, 2.2, 0.15, 0.6, farbe),
    q(x, y - 0.1, z + 2.3, 0.15, 1, 0.6, WEISS),
  );

// ---------- Hohenurach: Ritterruine und Wasserfall ----------
function wasserfall(x: number, z: number): Bauwerk {
  const teile: OrtTeil[] = [];
  // Kalkwand in Blöcken, in der Mitte eine Rinne.
  for (const [dx, h] of [[-10, 11], [-6, 14.5], [-2.4, 16], [2.4, 16], [6, 13.5], [10, 9]] as const) {
    teile.push(bunt(teil(NATUR, 'cliff_block_rock', x + dx, 0, z - 2, [4.4, h, 4.6], 0, true), KALK));
    teile.push(natur('plant_bushLarge', x + dx, z - 1.4, 6, false, h - 0.3));
  }
  teile.push(q(x, 15.6, z, 2.8, 0.6, 3, GISCHT), q(x, 0.4, z + 0.5, 2.4, 15.4, 0.4, WASSER));
  for (const [dx, y, h] of [[-0.6, 2, 5], [0.7, 6, 6], [-0.2, 11, 4]] as const) teile.push(q(x + dx, y, z + 0.8, 0.4, h, 0.2, GISCHT));
  teile.push(q(x, 0, z + 3.2, 9, 0.3, 5.4, WASSER));
  for (const [dx, dz, s] of [[-4.6, 2.4, 3], [4.8, 3, 2.6], [-3, 5.6, 2], [2.6, 6, 2.2], [0.4, 1.4, 1.8]] as const) teile.push(natur('rock_largeB', x + dx, z + dz, s));
  for (const dx of [-1.4, 0, 1.4]) teile.push(q(x + dx, 0.3, z + 1.4, 1.2, 0.7, 0.9, GISCHT));
  return werk('wasserfall', ...teile);
}

const rittertafelRuine = (): Bauwerk[] => [
  werk('bergfried', ...turm(-20, -18, 8, 2, KALK, null, 0, 6.5)),
  werk('westturm', ...turm(-27, 4, 5.4, 2, KALK_DUNKEL, null, 0, 4)),
  werk(
    'palas',
    // Hohe Palaswand mit Fensterlöchern.
    ...[-12, -9, -6, -3].map((x, i) => q(x, 0, -24, 1.8, [9, 11, 10, 7][i]!, 1.4, KALK, true)),
    ...[-10.5, -7.5, -4.5].flatMap((x) => [q(x, 0, -24, 1.2, 2.4, 1.4, KALK, true), q(x, 5.4, -24, 1.2, 2.2, 1.4, KALK)]),
    q(-15, 0, -20, 1.4, 5, 5, KALK_DUNKEL, true),
  ),
  werk('westmauer', ...[-10, -6, -2].map((z, i) => q(-26, 0, z, 1.4, [4, 2.6, 3.4][i]!, 3.6, KALK, true))),
];

// ---------- Schäferei ----------
/** Ein Schaf aus Quadern: Wolle, dunkler Kopf, vier Beine. `s` = Blickrichtung nach Westen (-1) oder Osten (1). */
const schaf = (name: string, x: number, z: number, s: 1 | -1, farbe: Farbe = WEISS): Bauwerk =>
  werk(
    name,
    ...[-0.4, 0.4].flatMap((dx) => [-0.25, 0.25].map((dz) => q(x + dx, 0, z + dz, 0.18, 0.5, 0.18, DUNKEL))),
    q(x, 0.45, z, 1.4, 0.8, 0.85, farbe),
    q(x - s * 0.1, 1.2, z, 0.9, 0.2, 0.65, farbe),
    q(x + s * 0.88, 0.9, z, 0.45, 0.5, 0.45, DUNKEL),
    q(x + s * 0.8, 1.38, z, 0.2, 0.12, 0.7, DUNKEL),
  );

function schaefereiBauten(): Bauwerk[] {
  const pferch: OrtTeil[] = [];
  for (let x = 4.5; x <= 24; x += 3) for (const z of [-24, -8]) pferch.push(natur('fence_simple', x + 0.5, z, 3));
  for (let z = -22.5; z <= -9; z += 3) for (const x of [3.5, 26]) pferch.push(teil(NATUR, 'fence_simple', x, 0, z, 3, 90));
  return [
    werk('schaeferhaus', ...haus(-16, -19, 10, 5, 7, [196, 170, 130], [140, 66, 50]), q(-19, 5.8, -20, 1.2, 3.2, 1.2, KALK_DUNKEL), teil(NATUR, 'log_stack', -9, 0, -17, 4, 0, true)),
    werk('stall', ...haus(-22, -4, 7, 3.2, 9, HOLZ, STROH), teil('graveyard-kit', 'hay-bale', -17, 0, -3, 3.4, 0, true), teil('graveyard-kit', 'hay-bale-bundled', -17, 0, -5.4, 3.2, 0, true)),
    werk('pferch', ...pferch),
    schaf('schaf-1', 8, -20, 1),
    schaf('schaf-2', 13, -17, -1),
    schaf('schaf-3', 19, -20, -1),
    schaf('schaf-4', 22, -13, 1),
    schaf('schaf-5', 9, -12, -1),
    schaf('schaf-6', 16, -11, 1),
    schaf('schaf-7', -6, -14, 1),
    // Einer ist keiner: der Fuchs lugt unter dem Wollpelz hervor.
    werk('wolf', bunt(teil('cube-pets', 'animal-fox', 18, 0, -15, 0.8), [150, 150, 158]), q(18, 0.9, -15.3, 1.1, 0.7, 1.3, WEISS)),
    werk('lagerfeuer', teil(NATUR, 'campfire_stones', -7, 0, -3, 5), teil(NATUR, 'campfire_logs', -7, 0.1, -3, 6), q(-7, 0.3, -3, 0.6, 0.9, 0.6, FEUER), q(-7.1, 1, -3, 0.35, 0.8, 0.35, GELB), teil(NATUR, 'log', -9.4, 0, -3, 4, 0, true), teil(NATUR, 'log', -7, 0, -5.6, 4, 90, true)),
    // Der Albtrauf: helle Felsen am Rand.
    werk('trauf', ...[-27, -20, -12, -3, 6, 15, 23].map((x, i) => natur(i % 2 ? 'rock_tallB' : 'rock_tallA', x, -27, [4.6, 4 + (i % 3) * 2, 4], true))),
  ];
}

// ---------- Hohenzollern: viele Spitzen und vier Fahnen ----------
const ZOLLERN: Farbe = [214, 188, 152];
const SCHIEFER: Farbe = [80, 92, 120];
const zollernBurg = (): Bauwerk[] => [
  werk(
    'hochburg',
    ...haus(-8, -24, 12, 10, 9, ZOLLERN, SCHIEFER),
    ...haus(8, -24, 12, 8, 9, ZOLLERN, SCHIEFER),
    ...turm(0, -27, 6.4, 3, ZOLLERN, SCHIEFER, 0, 5.2),
    ...turm(-17, -27, 5, 3, ZOLLERN, SCHIEFER, 0, 4),
    ...turm(17, -27, 5, 3, ZOLLERN, SCHIEFER, 0, 3.6),
    ...turm(-16, -17, 4, 2, ZOLLERN, SCHIEFER, 0, 3.6),
    ...turm(16, -17, 4, 2, ZOLLERN, SCHIEFER, 0, 3.6),
    ...mast(0, -20, 12, DUNKEL),
  ),
  werk('westflanke', ...turm(-27, -8, 5.6, 2, ZOLLERN, SCHIEFER, 0, 4.2), q(-27, 0, 2, 1.6, 4, 13, ZOLLERN, true), ...turm(-27, 12, 4.4, 1, ZOLLERN, SCHIEFER, 0, 3.4)),
  werk('ostflanke', ...turm(27, -8, 5.6, 2, ZOLLERN, SCHIEFER, 0, 4.2), q(27, 0, 2, 1.6, 4, 13, ZOLLERN, true), ...turm(27, 12, 4.4, 1, ZOLLERN, SCHIEFER, 0, 3.4)),
  werk('fahne-rot', ...mast(-13, -6, 9, ROT, 180)),
  werk('fahne-blau', ...mast(13, -6, 9, BLAU)),
  werk('fahne-gelb', ...mast(-16, 10, 7, GELB, 180)),
  werk('fahne-gruen', ...mast(16, 10, 7, GRUEN)),
];

// ---------- Nebelhöhle: Tropfsteine im Fackelschein ----------
const TROPF: Farbe = [196, 170, 140];
const HOEHLE: Farbe = [112, 98, 96];
/** Tropfstein: nach oben (Stalagmit) oder von `y` nach unten hängend. */
const tropfstein = (x: number, z: number, h: number, b: number, y = 0, haengt = false): OrtTeil[] =>
  [1, 0.7, 0.45, 0.22].map((k, i) => q(x, haengt ? y - ((i + 1) * h) / 4 : y + (i * h) / 4, z, b * k, h / 4, b * k, i % 2 ? TROPF : KALK_DUNKEL, !haengt && i === 0));
const fackel = (name: string, x: number, z: number): Bauwerk =>
  werk(name, teil(TOWN, 'pillar-wood', x, 0, z, [1.4, 2.4, 1.4], 0, true), q(x, 2.4, z, 0.55, 0.6, 0.55, FEUER), q(x, 3, z, 0.3, 0.55, 0.3, GELB), teil(NATUR, 'stone_smallA', x + 0.6, 0, z + 0.3, 2.4));
const hoehlenBauten = (): Bauwerk[] => [
  werk(
    'hoehlentor',
    ...[-13, 13].map((x) => bunt(teil(NATUR, 'cliff_block_stone', x, 0, -17, [6, 12, 6], 0, true), HOEHLE)),
    ...[-8, 8].map((x) => bunt(teil(NATUR, 'cliff_block_stone', x, 0, -20, [5, 13, 4], 0, true), HOEHLE)),
    ...[-3, 3].map((x) => bunt(teil(NATUR, 'cliff_block_stone', x, 0, -22, [6.2, 11, 3.6], 0, true), DUNKEL)),
    q(0, 11, -18, 31, 3, 6, HOEHLE),
    q(0, 14, -19, 22, 2, 5, DUNKEL),
    ...[-9, -5.4, -1.6, 2.2, 6, 9.6].flatMap((x, i) => tropfstein(x, -15.6, 2.4 + (i % 3) * 1.4, 1.5, 11, true)),
  ),
  werk('westwand', ...[-14, -8, -2].map((z, i) => bunt(teil(NATUR, 'cliff_block_stone', -21, 0, z, [5, [8, 6, 4][i]!, 6], 0, true), HOEHLE))),
  werk('ostwand', ...[-14, -8, -2].map((z, i) => bunt(teil(NATUR, 'cliff_block_stone', 21, 0, z, [5, [9, 5.5, 3.5][i]!, 6], 0, true), HOEHLE))),
  werk('tropfsteine-west', ...tropfstein(-11, -9, 6, 2.4), ...tropfstein(-14, -4, 3.5, 1.8), ...tropfstein(-9, -12, 2.6, 1.4)),
  werk('tropfsteine-ost', ...tropfstein(12, -10, 7, 2.6), ...tropfstein(15, -4, 3, 1.6), ...tropfstein(8, -12, 2.2, 1.3)),
  fackel('fackel-1', -7, -8),
  fackel('fackel-2', 13, -7),
  fackel('fackel-3', -10, 8),
  fackel('fackel-4', 16, 8),
];

// ---------- Ulm: Münster mit Gerüst am höchsten Turm ----------
function muenster(): Bauwerk {
  const teile: OrtTeil[] = [
    // Westturm nach Süden: drei Absätze, Achteck und Helm.
    q(0, 0, -12, 9, 16, 9, SANDSTEIN, true),
    q(0, 16, -12, 7.6, 10, 7.6, SANDSTEIN_DUNKEL),
    q(0, 26, -12, 6, 8, 6, SANDSTEIN),
    bunt(teil(CASTLE, 'tower-square-roof', 0, 34, -12, [5.6, 10, 5.6]), SANDSTEIN_DUNKEL),
    q(0, 54, -12, 0.5, 2.4, 0.5, GOLD),
    // Portal, Rosette, Schallfenster.
    q(0, 0, -7.4, 3.4, 6, 0.4, DUNKEL),
    q(0, 8.5, -7.4, 3, 3, 0.3, BLAU),
    q(0, 18.5, -8.1, 1.4, 5.5, 0.3, DUNKEL),
    q(0, 28, -8.9, 1.2, 4.5, 0.3, DUNKEL),
    ...haus(0, -25, 13, 11, 17, SANDSTEIN, DACH).slice(0, 2),
  ];
  for (const s of [-1, 1]) {
    for (const [y, b] of [[16, 4.2], [26, 3.4]] as const) teile.push(bunt(teil(CASTLE, 'tower-square-roof', s * b, y, -8, [1.2, 3, 1.2]), SANDSTEIN_DUNKEL));
    // Strebepfeiler am Langhaus und Chortürme.
    for (const z of [-19, -24, -29]) teile.push(q(s * 7.4, 0, z, 1.4, 9, 1.2, SANDSTEIN_DUNKEL, true), bunt(teil(CASTLE, 'tower-square-roof', s * 7.4, 9, z, [1.2, 1.8, 1.2]), SANDSTEIN_DUNKEL), q(s * 6.55, 3, z + 2.4, 0.3, 5, 1.6, BLAU));
    teile.push(...turm(s * 8, -31, 3.6, 4, SANDSTEIN, SANDSTEIN_DUNKEL, 0, 4));
  }
  return werk('muenster', ...teile);
}
/** Holzgerüst vor dem Turm: Stangen und Bretterlagen, dazu ein Kran. */
function geruest(): Bauwerk {
  const teile: OrtTeil[] = [];
  for (const x of [-5.6, -2.8, 2.8, 5.6]) teile.push(teil(TOWN, 'pillar-wood', x, 0, -6.4, [1.8, 30, 1.8], 0, true));
  for (let y = 5; y <= 30; y += 5) for (const x of [-4.2, 4.2]) teile.push(bunt(teil(TOWN, 'planks', x, y, -6.6, [3.4, 5, 1.4]), HOLZ));
  teile.push(q(0, 30, -6.6, 11.6, 0.3, 0.5, HOLZ), q(5.6, 30, -6.4, 0.4, 4, 0.4, HOLZ), q(8.2, 33.6, -6.4, 6, 0.4, 0.4, HOLZ), q(10.8, 27, -6.4, 0.12, 6.6, 0.12, DUNKEL), q(10.8, 25.8, -6.4, 1.6, 1.2, 1.2, SANDSTEIN));
  return werk('geruest', ...teile);
}

// ---------- Sigmaringen: Schloss auf dem Fels über der Donau ----------
const SCHLOSS: Farbe = [238, 226, 200];
function schlossSigmaringen(): Bauwerk[] {
  const fels = [-18, -12, -6, 0, 6, 12, 18].map((x, i) => bunt(teil(NATUR, 'cliff_block_rock', x, 0, -20, [6.2, 7 + (i % 3) * 0.4, 13], 0, true), KALK));
  // Die niedrigsten Felsblöcke sind 7 m hoch: So steht nichts über ihnen in der Luft.
  const y = 7;
  return [
    werk(
      'schloss',
      ...fels,
      ...haus(-8, -21, 13, 8, 9, SCHLOSS, DACH, y),
      ...haus(7, -20, 10, 6, 8, SCHLOSS, DACH, y),
      ...turm(-18, -19, 5, 2, SCHLOSS, DACH, y, 4.6),
      ...turm(1, -25, 5.6, 3, SCHLOSS, DACH, y, 5),
      ...turm(15, -19, 4.6, 1, SCHLOSS, DACH, y, 4.6),
      ...turm(19, -22, 3, 3, SCHLOSS, DACH, y, 3),
      ...mast(1, -18, 9, ROT, 0, y),
      ...[-22, 22].map((x) => natur('rock_tallA', x, -18, [4, 6, 6], true)),
    ),
    werk(
      'donau',
      ...[-28, -20, -12, -4, 4, 12, 20, 28].map((x) => q(x, 0, -2, 8, 0.2, 7, WASSER)),
      ...[-22, -9, 6, 19].map((x, i) => q(x, 0.2, -2 + (i % 2 ? 1.6 : -1.4), 3, 0.04, 0.3, GISCHT)),
    ),
    werk('bruecke', q(-16, 0.9, -2, 4, 0.4, 10, KALK_DUNKEL), ...[-5, -1, 3].map((z) => q(-16, 0, z, 3.4, 0.9, 1.2, KALK_DUNKEL, true)), ...[-1, 1].map((s) => q(-16 + s * 1.85, 1.3, -2, 0.3, 0.9, 10, KALK))),
    werk('kahn', teil(NATUR, 'canoe', 13, 0.2, -2, 3.6, 90)),
    werk('ufer', ...[-24, -10, 10, 24].map((x) => natur('tree_fat', x, -9.5, 4.2, true)), ...[-29, 28].map((x) => natur('tree_oak', x, 7, 4.6, true))),
  ];
}

/** Der Thron neben dem Tisch, mit Blick nach Osten zum Spiel. */
const thron = (x: number, z: number): Bauwerk =>
  werk(
    'thron',
    q(x, 0, z, 2.4, 0.3, 2.6, KALK_DUNKEL, true),
    q(x, 0.3, z, 1.4, 0.8, 1.4, ROT),
    q(x - 0.9, 0.3, z, 0.4, 3.4, 1.8, GOLD),
    q(x - 0.65, 1.1, z, 0.12, 2, 1.2, ROT),
    ...[-0.85, 0.85].map((dz) => q(x, 0.3, z + dz, 1.4, 1.35, 0.3, GOLD)),
    ...[-0.75, 0, 0.75].map((dz) => q(x - 0.9, 3.7, z + dz, 0.35, dz ? 0.4 : 0.7, 0.35, GELB)),
  );

// ---------- Heuneburg: Lehmziegelmauer und Rundhäuser ----------
const LEHMWEISS: Farbe = [240, 232, 212];
const LEHM: Farbe = [184, 134, 86];
function heuneburgMauer(): Bauwerk[] {
  const stueck = (name: string, x0: number, x1: number): Bauwerk => {
    const teile: OrtTeil[] = [];
    const b = x1 - x0;
    const x = (x0 + x1) / 2;
    teile.push(q(x, 0, -24, b, 1.6, 2.6, KALK_DUNKEL, true), q(x, 1.6, -24, b, 3.4, 2.2, LEHMWEISS), bunt(teil(TOWN, 'roof-gable', x, 6.6, -24, [b, 2.4, 3.2]), HOLZ));
    for (let i = 0; i < 4; i += 1) teile.push(q(x0 + ((i + 0.5) * b) / 4, 5, -23, 0.35, 1.6, 0.35, HOLZ));
    return werk(name, ...teile);
  };
  const wachturm = (name: string, x: number): Bauwerk => werk(name, q(x, 0, -23, 4.4, 2, 4.4, KALK_DUNKEL, true), q(x, 2, -23, 4, 6.5, 4, LEHMWEISS), q(x, 5.6, -20.9, 0.8, 1.4, 0.2, DUNKEL), bunt(teil(TOWN, 'roof-point', x, 8.5, -23, [4.4, 6, 4.4]), STROH));
  return [
    wachturm('turm-west', -28),
    stueck('mauer-1', -25.8, -17),
    stueck('mauer-2', -17, -8.2),
    wachturm('turm-mitte-west', -6),
    wachturm('turm-mitte-ost', 6),
    stueck('mauer-3', 8.2, 17),
    stueck('mauer-4', 17, 25.8),
    wachturm('turm-ost', 28),
    // Das Tor zwischen den mittleren Türmen.
    werk('tor', q(0, 4.4, -23.6, 7.8, 1.2, 2, HOLZ), ...[-2.6, 2.6].map((x) => q(x, 0, -23, 0.7, 4.4, 0.7, HOLZ, true)), bunt(teil(TOWN, 'roof-gable', 0, 5.6, -23.6, [7.8, 3.6, 3]), STROH)),
  ];
}
/** Keltisches Rundhaus: sechseckige Lehmwand, hohes Strohdach. */
const rundhaus = (name: string, x: number, z: number, b: number): Bauwerk =>
  werk(
    name,
    bunt(teil(CASTLE, 'tower-hexagon-base', x, 0, z, [b, b * 0.38, b], 0, true), LEHM),
    bunt(teil(CASTLE, 'tower-hexagon-roof', x, b * 0.48, z, [b * 1.25, b * 0.9, b * 1.25]), STROH),
    q(x, 0, z + b * 0.41, b * 0.18, b * 0.36, 0.25, DUNKEL),
    q(x, b * 1.2, z, 0.25, 0.9, 0.25, HOLZ),
  );

// ---------- Hütte in der Hochalb ----------
const LICHT: Farbe = [255, 198, 96];
function huette(): Bauwerk {
  const s = 3.6;
  const z = -12;
  const vorn = z + s / 2;
  const teile: OrtTeil[] = [];
  // Warm leuchtende Füllung hinter Fenstern und Tür.
  teile.push(q(0, 0, z - 0.4, s * 2.9, s, s * 0.9, HOLZ, true), q(0, 0.2, vorn - 0.35, s * 2.7, s * 0.8, 0.3, LICHT));
  (['cabin-window-a', 'cabin-doorway', 'cabin-window-b'] as const).forEach((m, i) => teile.push(teil(HOLIDAY, m, (i - 1) * s, 0, vorn, s)));
  for (const x of [-1, 0, 1]) teile.push(teil(HOLIDAY, x === 1 ? 'cabin-roof-snow-chimney' : 'cabin-roof-snow', x * s, s, z, s));
  for (const x of [-1.6, 1.6]) teile.push(teil(HOLIDAY, 'cabin-corner-logs', x * s, 0, vorn, s, 0, true));
  teile.push(teil(HOLIDAY, 'lights-colored', 0, s * 0.92, vorn + 0.9, s * 1.6), teil(HOLIDAY, 'wreath-decorated', 0, s * 0.62, vorn + 0.6, 1.6));
  // Rauch aus dem Kamin.
  for (const [i, g] of [0.7, 1, 1.4].entries()) teile.push(q(s + 0.4 + i * 0.7, s * 2.6 + i * 1.3, z, g, g * 0.7, g, WEISS));
  return werk('huette', ...teile);
}
const schneeBaum = (name: string, x: number, z: number, groesse: number, model: 'tree-snow-a' | 'tree-snow-b' | 'tree-snow-c' = 'tree-snow-a'): Bauwerk =>
  werk(name, teil(HOLIDAY, model, x, 0, z, groesse, 0, true), teil(HOLIDAY, 'snow-pile', x + 0.6, 0, z + 1, groesse * 0.5));

// ---------- Sonnensteine: Steinkreis ----------
const HELL: Farbe = [244, 226, 180];
const FINSTER: Farbe = [92, 80, 86];
/** Jeder Stein ist ein eigenes Bauwerk, damit er am Hang auf seinem Boden steht. */
const steinkreis = (): Bauwerk[] => [
  ...[[-11.5, 1], [-11, -4.5], [-8.5, -8.8], [-4, -11.2], [1.5, -11.8], [6.8, -10.4], [10.4, -6.6], [11.8, -1.4], [11, 4]].map(([x, z], i) => {
    const farbe = i % 2 ? FINSTER : HELL;
    const h = 3.8 + (i % 3) * 0.9 + (i === 4 ? 2 : 0);
    return werk(`stein-${i}`, q(x!, 0, z!, 1.7, h * 0.78, 1.1, farbe, true), q(x!, h * 0.78, z!, 1.2, h * 0.22, 0.9, farbe), natur('rock_smallFlatA', x!, z! + 1.1, 2.6), natur('grass_large', x! + 1.1, z!, 3));
  }),
  // Goldene Sonnenscheibe auf dem höchsten Punkt im Norden.
  werk('sonnenstein', q(-1.2, 0, -13, 1.6, 5.4, 0.8, KALK, true), q(-1.2, 5.4, -13, 2.6, 2.6, 0.5, GOLD), q(-1.2, 5, -13.1, 3.4, 0.4, 0.4, GELB), q(-1.2, 8, -13.1, 3.4, 0.4, 0.4, GELB)),
];

export const ALB_ORTE: readonly SpielOrt[] = [
  landOrt({
    id: 'achalm', name: 'Turmtisch auf der Achalm', text: 'Zwischen zwei Turmruinen wird um die Drachentürme gespielt.', tisch: [0, 19],
    spiele: [{ id: 'dragon-towers', knopf: 'Drachentürme spielen' }],
    schmuck: [[CASTLE, 'flag-banner-long', -5.4, -1, 1.6, 0, true], [CASTLE, 'flag-banner-long', 5.4, -1, 1.6, 180, true], [NATUR, 'rock_smallA', -5.2, 2, 2.4], [SURVIVAL, 'chest', 5.2, 1.4, KACHEL, 270, true], [TOWN, 'lantern', -5.2, -3, KACHEL, 0, true], [TOWN, 'lantern', 5.2, -3, KACHEL, 0, true]],
    bauten: () => [ruine('ruine-west', -21, 8, -1, KALK_DUNKEL, ROT), ruine('ruine-ost', 21, 8, 1, KALK, BLAU)],
    boden: '#8fae5c',
  }),
  landOrt({
    id: 'georgenberg', name: 'Startwiese Georgenberg', text: 'Die Windsäcke stehen gut: Zeit für einen Tiefflug.', tisch: [0, 5],
    spiele: [{ id: 'low-flight', knopf: 'Tiefflug spielen' }],
    schmuck: [[SURVIVAL, 'box', -5.2, -2, KACHEL, 0, true], [SURVIVAL, 'barrel', -5.4, 0, KACHEL * 1.2, 0, true], [SURVIVAL, 'signpost', 5.2, -2.4, KACHEL, 0, true], [SURVIVAL, 'resource-planks', 5.4, 1, KACHEL], [NATUR, 'flower_yellowA', -5, 2.4, 3], [NATUR, 'flower_redA', 5, 2.8, 3]],
    bauten: () => [
      windsack('windsack-west', -13, -5, 9),
      windsack('windsack-ost', 10, -8, 11),
      windsack('windsack-nord', -3, -15, 13),
      // Holzrampe zum Anlaufen.
      werk('rampe', ...[0, 1, 2, 3, 4].map((i) => q(5.5, 0, -11.5 - i * 1.1, 4, 0.35 + i * 0.4, 1.1, i % 2 ? HOLZ : STROH, true)), ...[-1, 1].map((s) => teil(TOWN, 'pillar-wood', 5.5 + s * 2.3, 0, -16, [1.2, 3.4, 1.2], 0, true))),
      gleiter('gleiter-rot', -9, 7, -10, ROT),
      gleiter('gleiter-blau', 7, 10, -12, BLAU),
      gleiter('gleiter-gelb', -13, 1.2, 6, GELB),
    ],
    boden: '#93b85a',
    streu: [{ modelle: ['nature-kit/tree_default', 'nature-kit/plant_bushLarge', 'nature-kit/rock_smallA'], anzahl: 35, groesse: [2.6, 4], saat: 41, ring: [38, 60] }],
  }),
  landOrt({
    id: 'hohenurach', name: 'Rittertafel auf Hohenurach', text: 'In der Ruine beim Wasserfall tagt die Tafelrunde.', tisch: [0, 12],
    spiele: [{ id: 'tafelrunde', knopf: 'Tafelrunde spielen', flach: true }],
    schmuck: [[CASTLE, 'flag-banner-short', -5.2, -2.4, 2.6, 0, true], [CASTLE, 'flag-banner-short', 5.2, -2.4, 2.6, 180, true], [MOEBEL, 'bench', -5.4, 0, 2, 90, true], [MOEBEL, 'bench', 5.4, 0, 2, 90, true], [SURVIVAL, 'barrel', -5.2, 2.6, KACHEL * 1.2, 0, true], [TOWN, 'lantern', 5.2, 2.4, KACHEL, 0, true]],
    bauten: () => [...rittertafelRuine(), wasserfall(17, -22)],
    boden: '#7fa357',
  }),
  landOrt({
    id: 'schaeferei', name: 'Schäferei am Albtrauf', text: 'Die Herde grast, das Feuer brennt, und eines der Schafe ist keins.', tisch: [-2, 8],
    spiele: [{ id: 'wolves-sheep', knopf: 'Wölfe im Schafspelz spielen' }],
    schmuck: [[TOWN, 'lantern', -5.2, -2, KACHEL, 0, true], [TOWN, 'lantern', 5.2, -2, KACHEL, 0, true], [SURVIVAL, 'bucket', -5, 1, KACHEL * 1.2, 0, true], [SURVIVAL, 'bedroll', 5.4, 1, KACHEL], [NATUR, 'stump_round', -4.6, -4.4, 3, 0, true], ['graveyard-kit', 'hay-bale', 5, -4.2, 2.4, 0, true]],
    bauten: schaefereiBauten,
    boden: '#86a552',
    himmel: { oben: '#4c5a9a', horizont: '#f4a668' },
  }),
  landOrt({
    id: 'hohenzollern', name: 'Burghof Hohenzollern', text: 'Vier Fahnen, vier Heere: Vierer-Schach im Burghof.', tisch: [0, 8],
    spiele: [{ id: 'four-player-chess', knopf: 'Vierer-Schach spielen' }],
    schmuck: [[CASTLE, 'flag-pennant', -5.2, -5.2, 2.4, 0, true], [CASTLE, 'flag-pennant', 5.2, -5.2, 2.4, 180, true], [CASTLE, 'siege-ballista', -6, 1, 1.2, 90, true], [TOWN, 'lantern', 5.2, -1, KACHEL, 0, true], [TOWN, 'lantern', 5.2, 3, KACHEL, 0, true], [SURVIVAL, 'barrel', -5.2, 4, KACHEL * 1.2, 0, true]],
    bauten: zollernBurg,
    boden: '#b9ad94',
  }),
  landOrt({
    id: 'nebelhoehle', name: 'Tisch in der Nebelhöhle', text: 'Im Fackelschein zwischen Tropfsteinen: Wer findet es zuerst?', tisch: [3, 6],
    spiele: [{ id: 'symbol-match', knopf: 'Fix gefunden! spielen' }],
    schmuck: [[TOWN, 'lantern', -5.2, -2, KACHEL, 0, true], [TOWN, 'lantern', 5.2, -2, KACHEL, 0, true], [NATUR, 'rock_tallE', -5.4, 1.4, 2.2, 0, true], [NATUR, 'rock_tallF', 5.4, 2, 2.2, 0, true], [NATUR, 'mushroom_tanGroup', -4.6, 3.4, 3], [SURVIVAL, 'tool-pickaxe', 4.8, -4.2, KACHEL * 2]],
    bauten: hoehlenBauten,
    boden: '#6e6258',
    himmel: { oben: '#171420', horizont: '#4a3a46' },
    streu: [{ modelle: ['nature-kit/rock_tallA', 'nature-kit/rock_tallC', 'nature-kit/rock_largeD'], anzahl: 55, groesse: [4, 8], saat: 61, ring: [32, 56] }],
  }),
  landOrt({
    id: 'ulm', name: 'Bauhütte am Ulmer Münster', text: 'Am höchsten Turm steht das Gerüst: Wer baut höher?', tisch: [0, 14],
    spiele: [{ id: 'tower-climb', knopf: 'Turmbau spielen', flach: true }],
    schmuck: [[SURVIVAL, 'resource-stone-large', -5.2, -2, KACHEL * 1.4, 0, true], [SURVIVAL, 'resource-stone', -5, 0, KACHEL * 1.6], [SURVIVAL, 'workbench-anvil', 5.4, -1.6, KACHEL, 270, true], [SURVIVAL, 'resource-planks', 5.4, 1.4, KACHEL], [TOWN, 'cart', -5.4, 3, KACHEL * 0.8, 0, true], [SURVIVAL, 'bucket', 5, 3.4, KACHEL * 1.2]],
    bauten: () => [
      muenster(),
      geruest(),
      werk('haeuser-west', ...haus(-26, -8, 8, 6, 7, LEHMWEISS), ...haus(-27, 4, 7, 5, 7, [220, 180, 140]), ...haus(-25, -20, 8, 5.4, 7, [226, 200, 170])),
      werk('haeuser-ost', ...haus(26, -8, 8, 5.4, 7, [214, 190, 150]), ...haus(27, 4, 7, 6.2, 7, LEHMWEISS), ...haus(25, -20, 8, 5, 7, [224, 170, 130])),
    ],
    boden: '#a9a294',
  }),
  landOrt({
    id: 'sigmaringen', name: 'Thronsaal über der Donau', text: 'Unter dem Schloss an der Donau wird um den Thron gespielt.', tisch: [0, 13],
    spiele: [{ id: 'president', knopf: 'Präsident spielen' }],
    schmuck: [[MOEBEL, 'rugRectangle', -6, 0, 2.4, 90], [SURVIVAL, 'chest', -5.4, 3.4, KACHEL * 1.2, 90, true], [TOWN, 'lantern', -5.4, -3, KACHEL, 0, true], [TOWN, 'lantern', 5.4, -4, KACHEL, 0, true], [CASTLE, 'flag-banner-long', 5.4, -2, 1.6, 180, true], [CASTLE, 'flag-banner-long', 5.4, 2, 1.6, 180, true]],
    bauten: () => [...schlossSigmaringen(), thron(-7, 13)],
    boden: '#8bab5a',
  }),
  landOrt({
    id: 'heuneburg', name: 'Keltenstadt Heuneburg', text: 'Vor der weißen Lehmmauer wird gewürfelt und geworfen.', tisch: [0, 9],
    spiele: [{ id: 'ludo', knopf: 'Nicht ärgern! spielen' }],
    schmuck: [[NATUR, 'pot_large', -5.2, -2, 2.4, 0, true], [NATUR, 'pot_large', -5, -0.4, 1.8, 0, true], [SURVIVAL, 'campfire-stand', 5.2, -1.6, KACHEL * 1.4, 90, true], [SURVIVAL, 'campfire-pit', 5.2, -1.6, KACHEL], [SURVIVAL, 'resource-wood', 5.2, 1.4, KACHEL * 2], [NATUR, 'log_stack', -5.4, 2.4, 2.4, 0, true]],
    bauten: () => [
      ...heuneburgMauer(),
      rundhaus('rundhaus-1', -17, -9, 8),
      rundhaus('rundhaus-2', -25, 4, 7),
      rundhaus('rundhaus-3', 17, -10, 9),
      rundhaus('rundhaus-4', 25, 3, 6.5),
      rundhaus('rundhaus-5', -8, -15, 5.5),
      rundhaus('rundhaus-6', 8, -15, 6),
    ],
    boden: '#a2a05e',
  }),
  landOrt({
    id: 'hochalbhuette', name: 'Hütte in der Hochalb', text: 'Draußen Schnee, drinnen warmes Licht und gute Karten.', tisch: [0, 4],
    spiele: [{ id: 'doppelkopf', knopf: 'Doppelkopf spielen' }, { id: 'speed', knopf: 'Speed spielen' }],
    schmuck: [[HOLIDAY, 'lantern', -5.2, -2, 1.6, 0, true], [HOLIDAY, 'lantern', 5.2, -2, 1.6, 0, true], [HOLIDAY, 'snowman-hat', -5.4, 1.6, 1.4, 0, true], [HOLIDAY, 'sled-long', 5.4, 1.4, 1.8, 90, true], [HOLIDAY, 'present-a-cube', -4.8, -4.4, 1.2], [HOLIDAY, 'snow-pile', 4.8, -4.4, 1.6]],
    bauten: () => [
      huette(),
      schneeBaum('tanne-1', -11, -10, 4),
      schneeBaum('tanne-2', -15, -2, 3.4, 'tree-snow-b'),
      schneeBaum('tanne-3', 11, -11, 4.4, 'tree-snow-c'),
      schneeBaum('tanne-4', 15, -1, 3.6),
      schneeBaum('tanne-5', -16, -15, 5, 'tree-snow-c'),
      schneeBaum('tanne-6', 16, -15, 4.6, 'tree-snow-b'),
      schneeBaum('tanne-7', -15, 9, 3, 'tree-snow-c'),
      schneeBaum('tanne-8', 15, 10, 3.2, 'tree-snow-b'),
      werk('felsen', teil(HOLIDAY, 'rocks-large', -6, 0, -17, 1.6, 0, true), teil(HOLIDAY, 'rocks-large', 6, 0, -17, 1.4, 0, true), teil(HOLIDAY, 'rocks-medium', 0, 0, -18, 1.6, 0, true)),
    ],
    boden: '#e8eef4',
    himmel: { oben: '#33477a', horizont: '#b9c4dc' },
    streu: [{ modelle: ['holiday-kit/tree-snow-a', 'holiday-kit/tree-snow-b', 'holiday-kit/tree-snow-c'], anzahl: 50, groesse: [2.6, 4.4], saat: 71, ring: [34, 58] }],
  }),
  landOrt({
    id: 'sonnensteine', name: 'Steinkreis der Sonnensteine', text: 'Helle und dunkle Steine im Kreis: ein Fall für Reversi.', tisch: [0, 0],
    spiele: [{ id: 'reversi', knopf: 'Reversi spielen' }],
    schmuck: [
      ...[0, 1, 2, 3].flatMap((i) => [[NATUR, 'stone_smallA', -5.4, -2.4 + i * 1.2, i % 2 ? 2 : 2.6], [NATUR, 'rock_smallB', 5.4, -2.4 + i * 1.2, i % 2 ? 2.6 : 2]] as const),
      [NATUR, 'flower_yellowA', -4.8, -4.6, 3],
      [NATUR, 'flower_yellowB', 4.8, -4.6, 3],
    ],
    bauten: steinkreis,
    podest: true,
    boden: '#b7a866',
    himmel: HIMMEL,
    streu: [{ modelle: ['nature-kit/rock_largeA', 'nature-kit/rock_tallE', 'nature-kit/tree_small', 'nature-kit/plant_bush'], anzahl: 40, groesse: [2.4, 4], saat: 83, ring: [34, 58] }],
  }),
];
