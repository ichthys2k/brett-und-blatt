/*
 * Spieltische in den Ortschaften mit Ortsportal: je ein Tisch auf dem Dorfplatz mit etwas Schmuck zum Spiel. Häuser,
 * Brunnen und Wahrzeichen stehen schon dort (`doerferBau.ts`) und bilden die Miniaturwelt.
 */
import type { KenneyRotY, KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import { fahnenTuch } from './land';
import { KACHEL, NATUR, TOWN, baenke, teil, tisch, type OrtTeil, type SpielOrt } from './teile';

const SURVIVAL = 'survival-kit';

/** Ein Teil vom Tisch aus gesehen: Bausatz, Modell, x, z, Größe, Drehung, im Weg, Höhe. */
type Deko = readonly [kit: string, model: string, x: number, z: number, scale: number | KenneyVec3, rotY?: KenneyRotY, solid?: boolean, y?: number];

interface Dorf {
  id: string;
  name: string;
  text: string;
  /** Tischmitte, von der Platzmitte aus. */
  tisch: readonly [number, number];
  spiel: string;
  knopf: string;
  /** Ohne 3D-Tisch wird flach gespielt. */
  flach?: boolean;
  boden?: string;
  himmel?: SpielOrt['miniatur']['himmel'];
  deko: readonly Deko[];
}

/** Blumenreihe am Platzrand. */
const beet = (x: number, z: number): Deko[] =>
  (['flower_redA', 'flower_yellowA', 'flower_purpleA', 'flower_yellowB', 'flower_redB'] as const).map((m, i): Deko => [NATUR, m, x + i * 0.55, z, 2.4]);
const busch = (x: number, z: number): Deko => [NATUR, 'plant_bushLarge', x, z, 2.6];

const HIMMEL = { oben: '#78b6e8', horizont: '#e4eef0' };

/** Fahnenmast mit Tuch. */
const fahne = (x: number, z: number, farbe: 'red' | 'green'): Deko[] => [
  [TOWN, 'pillar-wood', x, z, [1.2, 2.8, 1.2], 0, true],
  fahnenTuch(farbe, x, z),
];

const DOERFER: readonly Dorf[] = [
  {
    id: 'betzingen', name: 'Webertisch Betzingen', text: 'Zwischen den Tuchbahnen sucht man Paare.', tisch: [0, 6], spiel: 'pairs', knopf: 'Paare finden spielen',
    deko: [...fahne(-4.2, -0.5, 'red'), ...fahne(-4.2, 1.5, 'green'), [TOWN, 'cart', -4.6, 4, KACHEL * 0.8, 90, true], [SURVIVAL, 'box', 3.4, -2.4, KACHEL, 0, true], [SURVIVAL, 'box', 4.1, -2.4, KACHEL, 90, true]],
  },
  {
    id: 'pfullingen', name: 'Waldtisch Pfullingen', text: 'Pilze, Baumstümpfe und leises Rascheln.', tisch: [-1, 6], spiel: 'whisper-wood', knopf: 'Flüsterwald spielen', boden: '#7d9c52',
    deko: [
      [NATUR, 'tree_pineRoundA', -5.4, -1.5, 3.4, 0, true], [NATUR, 'tree_pineDefaultA', -5.8, 2.2, 3, 0, true], [NATUR, 'stump_old', -3.4, 0, 2.4, 0, true],
      [NATUR, 'mushroom_redGroup', -3.2, 1.8, 3], [NATUR, 'mushroom_tanGroup', 3.2, -2.6, 3], [NATUR, 'mushroom_red', -2.6, -2.6, 2.6], [NATUR, 'log', -3.8, 4, 2.4, 90, true], [NATUR, 'plant_bushLarge', 3.6, -3.4, 2.4],
    ],
  },
  {
    id: 'metzingen', name: 'Farbentisch Metzingen', text: 'Bunte Tücher und Beete in Reihen.', tisch: [-3.5, 9], spiel: 'color-and-shape', knopf: 'Farbe & Form spielen',
    deko: [
      ...fahne(-4, -2, 'red'), ...fahne(-4, 0, 'green'), ...fahne(-4, 2, 'red'),
      ...(['flower_redA', 'flower_yellowA', 'flower_purpleA'] as const).flatMap((m, i) => [0, 1, 2, 3].map((j): Deko => [NATUR, m, -2.4 + j * 0.7, -3 - i * 0.7, 2.4])),
    ],
  },
  {
    id: 'eningen', name: 'Krämertisch Eningen', text: 'Am Krämerstand wird gehandelt.', tisch: [-0.5, 5], spiel: 'marketplace', knopf: 'Marktplatz spielen',
    deko: [[TOWN, 'stall-red', -4.6, -1, KACHEL, 90, true], [TOWN, 'stall-green', -4.6, 2.4, KACHEL, 90, true], [SURVIVAL, 'box', -3.2, -2.8, KACHEL, 0, true], [SURVIVAL, 'barrel', -2.4, -2.8, KACHEL * 1.2, 0, true], [TOWN, 'cart-high', -4.4, 5.2, KACHEL * 0.8, 0, true]],
  },
  {
    id: 'wannweil', name: 'Schatztisch Wannweil', text: 'Die Truhe steht bereit, wer klettert zuerst?', tisch: [-0.5, 4], spiel: 'treasure-ladder', knopf: 'Die Schatzleiter spielen', flach: true,
    deko: [[SURVIVAL, 'barrel', 3.4, -2.4, KACHEL * 1.2, 0, true], [SURVIVAL, 'box', 4.2, -2.4, KACHEL, 0, true], [NATUR, 'rock_smallA', -4.4, 3, 2.4], [NATUR, 'rock_smallC', -5.2, 0.4, 2.4], ...beet(-2, -3.6), busch(-4.8, 2), busch(-5, -3), [SURVIVAL, 'chest', -3.2, 0, KACHEL * 1.3, 0, true], [SURVIVAL, 'chest', -3.4, 1.6, KACHEL, 90, true], [TOWN, 'stairs-wood', -5, -1.5, KACHEL * 0.8, 90, true], [SURVIVAL, 'resource-planks', -3, -2.6, KACHEL, 0, true], [TOWN, 'lantern', -3.4, 4, KACHEL, 0, true]],
  },
  {
    id: 'rommelsbach', name: 'Narrentisch Rommelsbach', text: 'Hier regiert der Narr.', tisch: [-0.5, 4], spiel: 'color-sorter', knopf: 'Narrenhof spielen',
    deko: [...fahne(-4, -1.6, 'red'), ...fahne(-4, 0.6, 'green'), ...fahne(-4, 2.8, 'red'), [TOWN, 'stall-stool', -2.8, -2.6, KACHEL * 0.8, 0, true], [SURVIVAL, 'barrel', -1.8, -2.8, KACHEL * 1.2, 0, true], [SURVIVAL, 'barrel', -3.4, 4.6, KACHEL * 1.2, 0, true]],
  },
  {
    id: 'sondelfingen', name: 'Grafentisch Sondelfingen', text: 'Unter den Wimpeln wird die Grafschaft verteilt.', tisch: [0, 4.5], spiel: 'grafschaft', knopf: 'Grafschaft spielen',
    deko: [...fahne(-3.8, 2.2, 'green'), ...fahne(3.8, 0, 'red'), ...beet(-3.2, -3.6), ...beet(-0.6, -4.4), [TOWN, 'stall-bench', 3.8, 2.4, 1.6, 90, true], busch(-4.4, 1.2), busch(-4.4, -1.2), [TOWN, 'wall-broken', -4, 0, KACHEL * 0.8, 90, true], ...fahne(-3.8, -2.4, 'red'), ...fahne(3.8, -2.4, 'green'), [SURVIVAL, 'barrel', -3.4, 3, KACHEL * 1.2, 0, true]],
  },
  {
    id: 'ohmenhausen', name: 'Feuertisch Ohmenhausen', text: 'Am Feuer wartet der Schwarze Peter.', tisch: [-0.5, 4.5], spiel: 'black-peter', knopf: 'Schwarzer Peter spielen', himmel: { oben: '#5f7fb8', horizont: '#f0c9a0' },
    deko: [[NATUR, 'stump_round', -2.8, 1.8, 2.4, 0, true], [NATUR, 'stump_round', -2.8, -0.8, 2.4, 0, true], [SURVIVAL, 'bedroll', -5, 2.4, KACHEL, 90], [SURVIVAL, 'box', -4.4, -2.6, KACHEL, 0, true], [SURVIVAL, 'bucket', -4.6, -1.2, KACHEL, 0, true], ...beet(0.6, -3.4), busch(-5, -3.4), busch(-5, 3.6), [SURVIVAL, 'campfire-pit', -3.6, 0.5, KACHEL, 0, true], [NATUR, 'log', -5, 0.5, 2.2, 90, true], [NATUR, 'log_stack', -3.4, -2.6, 2, 0, true], [TOWN, 'lantern', -3, 3.6, KACHEL, 0, true], [TOWN, 'lantern', 3, -2.6, KACHEL, 0, true]],
  },
  {
    id: 'goenningen', name: 'Gartentisch Gönningen', text: 'Zwischen Tulpen wird der Garten geplant.', tisch: [-0.5, 4.5], spiel: 'monastery-garden', knopf: 'Klostergarten spielen', boden: '#83a857',
    deko: [
      [TOWN, 'hedge', -4.6, -1, KACHEL, 0, true], [TOWN, 'hedge', -4.6, 1.4, KACHEL, 0, true], [NATUR, 'pot_large', -3.2, -2.6, 2.4, 0, true], [NATUR, 'pot_large', 3.2, -2.6, 2.4, 0, true],
      ...[0, 1, 2, 3, 4].flatMap((i): Deko[] => [[NATUR, i % 2 ? 'flower_yellowB' : 'flower_redB', -3.2, -1.2 + i * 0.9, 2.4], [NATUR, i % 2 ? 'flower_redB' : 'flower_purpleB', -2.4, -1.2 + i * 0.9, 2.4]]),
    ],
  },
  {
    id: 'altenburg', name: 'Steintisch Altenburg', text: 'Auf alten römischen Steinen wird Mühle gespielt.', tisch: [-0.5, 4.5], spiel: 'mill', knopf: 'Mühle spielen',
    deko: [
      [TOWN, 'pillar-stone', -4, -1.5, [2, 2.6, 2], 0, true], [TOWN, 'pillar-stone', -4, 1, [2, 1.4, 2], 0, true], [TOWN, 'pillar-stone', 3.6, -2.6, [2, 0.8, 2], 0, true],
      // Ein Mühlebrett aus Kieseln im Gras.
      ...[0.5, 0.95, 1.4].flatMap((r): Deko[] => [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].map(([a, b]): Deko => [NATUR, 'stone_smallA', -3 + a! * r, 3.6 + b! * r, 0.9])),
    ],
  },
  {
    id: 'mittelstadt', name: 'Ufertisch Mittelstadt', text: 'Kahn und Fässer vom Neckar: Die Enten sind los.', tisch: [-0.5, 4.5], spiel: 'duck-rally', knopf: 'Enten-Rallye spielen',
    deko: [[NATUR, 'canoe', -4.2, 0.4, 2.6, 0, true], [SURVIVAL, 'barrel', -3.2, -2.6, KACHEL * 1.2, 0, true], [SURVIVAL, 'bucket', -3.2, 2.8, KACHEL, 0, true], ['watercraft-kit', 'buoy', -3.6, 4.2, 1.4, 0, true], [SURVIVAL, 'fish', -2.6, 3.4, KACHEL]],
  },
  {
    id: 'hohbuch', name: 'Studiertisch Hohbuch', text: 'Zwischen den Hörsälen dreht sich das Wissensrad.', tisch: [-0.5, 5], spiel: 'knowledge-wheel', knopf: 'Wissensrad spielen', flach: true,
    deko: [['furniture-kit', 'bookcaseClosedWide', -3.8, 1.6, 2, 90, true], ['furniture-kit', 'bench', -5.2, 0.8, 2, 90, true], ...beet(-2, -3.6), ...beet(0.8, -3.6), busch(-4.6, 3.4), busch(-4.6, -3.6), [TOWN, 'wheel', -3.8, 0, KACHEL * 1.6, 0, true], ['furniture-kit', 'bookcaseClosedWide', -3.8, -2.4, 2, 90, true], ['furniture-kit', 'bench', -3.6, 3.2, 2, 90, true], [TOWN, 'lantern', 3.2, -2.6, KACHEL, 0, true], ['furniture-kit', 'books', -0.4, 0, 1.6, 0, false, 0.75]],
  },
  {
    id: 'orschelhagen', name: 'Würfeltisch Orschel-Hagen', text: 'Unter dem Riesenwürfel rollen die kleinen.', tisch: [0.5, 5.5], spiel: 'kniffel', knopf: 'Würfelblock spielen',
    deko: [[TOWN, 'wall-block', 3.4, 0, [1.1, 1.1, 1.1], 0, true], [TOWN, 'wall-block', 3.4, 1.8, [0.8, 0.8, 0.8], 0, true], [TOWN, 'wall-block', 3.4, 0, [0.7, 0.7, 0.7], 0, false, 1.1], [TOWN, 'lantern', 3.4, -2.6, KACHEL, 0, true]],
  },
  {
    id: 'sickenhausen', name: 'Dominotisch Sickenhausen', text: 'Stein an Stein, und alles wartet aufs Umfallen.', tisch: [0.5, 4], spiel: 'dominoes', knopf: 'Domino spielen',
    deko: [...[0, 1, 2, 3, 4].map((i): Deko => [TOWN, 'wall-block', 3.4, -1.6 + i * 0.9, [0.8, 1.3, 0.2], 0, true]), [TOWN, 'lantern', 3.4, -2.8, KACHEL, 0, true]],
  },
  {
    id: 'degerschlacht', name: 'Ackertisch Degerschlacht', text: 'Neben den Beeten geht es um die dickste Rübe.', tisch: [1.5, 4.5], spiel: 'turnip-patch', knopf: 'Rübenacker spielen', boden: '#8aa553',
    deko: [...[0, 1, 2, 3].flatMap((i): Deko[] => [[NATUR, 'crops_dirtRow', -3.4, -1.5 + i * 1.1, 1.2], [NATUR, 'crops_leafsStageB', -3.4, -1.5 + i * 1.1, 1.2, 0, false, 0.05]]), [SURVIVAL, 'bucket', -3, -2.8, KACHEL, 0, true]],
  },
  {
    id: 'reicheneck', name: 'Händlertisch Reicheneck', text: 'Kisten voll Ware, wer macht das beste Geschäft?', tisch: [-1.5, 4], spiel: 'market-stalls', knopf: 'Marktstände spielen',
    deko: [[SURVIVAL, 'box', -3.4, -1, KACHEL, 0, true], [SURVIVAL, 'box', -3.4, 0, KACHEL, 90, true], [SURVIVAL, 'box', -3.4, -0.5, KACHEL * 0.8, 0, false, 0.6], [SURVIVAL, 'barrel', -3.4, 1.8, KACHEL * 1.2, 0, true], [TOWN, 'cart', -3.8, 4, KACHEL * 0.8, 90, true]],
  },
  {
    id: 'bronnweiler', name: 'Runde Bank Bronnweiler', text: 'In der Runde fragt jeder jeden.', tisch: [1.5, 4.5], spiel: 'who-has', knopf: 'Wer hat …? spielen',
    deko: [[TOWN, 'stall-stool', 3.6, 3, KACHEL * 0.8, 0, true], ...beet(-2, -3.4), ...beet(0.8, -3.4), busch(4.8, -1.8), busch(4.8, 2), busch(4.8, 0.2), [TOWN, 'stall-stool', 3.6, -0.8, KACHEL * 0.8, 0, true], [TOWN, 'stall-stool', 3.8, 1.2, KACHEL * 0.8, 0, true], [SURVIVAL, 'signpost', 3.4, -2.8, KACHEL, 0, true], [TOWN, 'lantern', -2.8, -2.8, KACHEL, 0, true]],
  },
  {
    id: 'glems', name: 'Obsttisch Glems', text: 'Unter den Obstbäumen wartet die Glocke.', tisch: [-1.5, 4.5], spiel: 'fruit-bell', knopf: 'Obstglocke spielen', boden: '#7fa84e',
    deko: [[NATUR, 'tree_fat', -4.4, -1.2, 3.4, 0, true], [SURVIVAL, 'box', -3, -2.6, KACHEL, 0, true], [SURVIVAL, 'bucket', -2.2, -2.6, KACHEL, 0, true], [NATUR, 'flower_redA', -3.4, 1, 2.6], [NATUR, 'flower_yellowA', -3.8, 2.2, 2.6], [NATUR, 'flower_redC', -3, 3.4, 2.6]],
  },
];

function dorfOrt(d: Dorf): SpielOrt {
  const mitte = { x: d.tisch[0], z: d.tisch[1], hoehe: 0.75 };
  const deko = (): OrtTeil[] => d.deko.map(([kit, model, x, z, scale, rotY = 0, solid = false, y = 0]) => teil(kit, model, mitte.x + x, y, mitte.z + z, scale, rotY, solid));
  return {
    id: d.id,
    platz: d.id,
    name: d.name,
    text: d.text,
    tisch: mitte,
    reichweite: 3,
    ankunft: [1.4, 2.4],
    spiele: [{ id: d.spiel, knopf: d.knopf, params: d.flach ? {} : { schauplatz: 'miniatur' } }],
    bauwerke: () => [
      { name: 'tisch', teile: [...tisch(mitte, 1.4), ...baenke(mitte, 1.1)], nurWelt: true },
      { name: 'schmuck', teile: deko() },
    ],
    miniatur: {
      umkreis: 44,
      halb: 10,
      frei: 15,
      schmuckMass: 2,
      platte: 0.42,
      boden: d.boden ?? '#a99a80',
      himmel: d.himmel ?? HIMMEL,
      streu: [{ modelle: ['nature-kit/tree_default', 'nature-kit/tree_oak', 'nature-kit/tree_fat'], anzahl: 45, groesse: [3.5, 5.2], saat: d.id.length * 7 + d.id.charCodeAt(0), ring: [34, 56] }],
      gras: 0,
    },
  };
}

export const DORF_ORTE: readonly SpielOrt[] = DOERFER.map(dorfOrt);
