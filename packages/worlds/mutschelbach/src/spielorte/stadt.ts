/*
 * Die Spieltische der neuen Stadt (`stadt=neu`, #2577): je Platz aus `stadtNeu/spielPlaetze.ts` ein Tisch mit zwei
 * Bänken und sparsamem Schmuck. Die Miniaturwelt ist ein Ausschnitt der neuen Stadt um den Tisch.
 */
import { STADT_PLAETZE } from '../stadtNeu/spielPlaetze';
import type { Deko } from './land';
import { KACHEL, NATUR, TOWN, baenke, teil, tisch, type SpielOrt } from './teile';

const SURVIVAL = 'survival-kit';

interface Vorgabe {
  text: string;
  knopf: string;
  /** Ohne 3D-Tisch (kein `src/tisch.ts`) wird flach gespielt. */
  flach?: boolean;
  /** Schmuck vom Tisch aus, höchstens 3,5 m weit. */
  deko: readonly Deko[];
  boden?: string;
}

const laterne = (x: number, z: number): Deko => [TOWN, 'lantern', x, z, 2, 0, true];
const fahne = (x: number, farbe: 'red' | 'green'): Deko[] => [
  [TOWN, 'pillar-wood', x, -2.6, [1.2, 2.8, 1.2], 0, true],
  [TOWN, `banner-${farbe}`, x + 0.6, -2.6, KACHEL * 0.7, 0, false, 1.6],
];
const blumen = (farbe: 'red' | 'yellow' | 'purple', z: number): Deko[] => [-2.4, -1.6, 1.6, 2.4].map((x): Deko => [NATUR, `flower_${farbe}A`, x, z, 2.4]);
const fass = (x: number, z: number): Deko => [SURVIVAL, 'barrel', x, z, KACHEL * 1.2, 0, true];
const kiste = (x: number, z: number): Deko => [SURVIVAL, 'box', x, z, KACHEL, 0, true];

const VORGABEN: Readonly<Record<string, Vorgabe>> = {
  'stadt-rechenmauer': { text: 'Stein auf Stein wird gerechnet.', knopf: 'Rechenmauer spielen', deko: [[TOWN, 'wall-block', -3, -2.6, [1.4, 1, 0.6], 0, true], [TOWN, 'wall-block', -1.6, -2.6, [1.4, 0.6, 0.6], 0, true], laterne(3, -2.4)] },
  'stadt-teiler': { text: 'Wer teilt, gewinnt.', knopf: 'Teiler-Duell spielen', deko: [kiste(-3, -2.4), kiste(-2.2, -2.4), kiste(2.6, -2.4), laterne(-3.2, 2)] },
  'stadt-klasse': { text: 'Einer tritt gegen alle an.', knopf: 'Einer gegen die Klasse spielen', deko: [...fahne(-3, 'red'), ...fahne(2.4, 'green'), [TOWN, 'stall-bench', -3, 1, 1.6, 0, true]] },
  'stadt-wortsalat': { text: 'Zwischen den Beeten fliegen die Buchstaben.', knopf: 'Wort-Salat spielen', boden: '#7fa84e', deko: [...blumen('red', -2.4), ...blumen('yellow', -3.2), laterne(-3.2, 1.4)] },
  'stadt-wortgitter': { text: 'Wort an Wort, Kreuz an Kreuz.', knopf: 'Wortgitter spielen', boden: '#7fa84e', deko: [...blumen('purple', -2.6), [NATUR, 'plant_bushLarge', -3.2, -1, 2.6], [NATUR, 'plant_bushLarge', 3.2, -1, 2.6], laterne(3, 2)] },
  'stadt-teamstaffel': { text: 'Start und Ziel für die ganze Mannschaft.', knopf: 'Teamstaffel spielen', flach: true, deko: [...fahne(-3.4, 'green'), ...fahne(2.8, 'green'), [NATUR, 'log', -3, 1.6, 2, 0, true]] },
  'stadt-preis': { text: 'Welche Kategorie darf es sein?', knopf: 'Der große Preis spielen', deko: [...fahne(-3.4, 'red'), ...fahne(2.8, 'red'), [SURVIVAL, 'chest', -2.6, -2.4, KACHEL, 0, true], laterne(3, 1.8)] },
  'stadt-mehrheit': { text: 'Was meinen die meisten?', knopf: 'Mehrheitsfrage spielen', deko: [[SURVIVAL, 'signpost', -2.8, -2.4, 2.4, 0, true], [TOWN, 'stall-stool', 2.6, -2, KACHEL * 0.8, 0, true], [TOWN, 'stall-stool', -2.6, 1.6, KACHEL * 0.8, 0, true]] },
  'stadt-mutschel': { text: 'Um die Mutschel wird gewürfelt.', knopf: 'Mutscheltag spielen', deko: [fass(-2.8, -2.4), kiste(2.6, -2.4), [TOWN, 'cart', -3.1, 1.2, 1.6, 90, true], laterne(3, 1.6)] },
  'stadt-bibelquiz': { text: 'Im Garten unter der Kirche.', knopf: 'Bibel-Quiz spielen', boden: '#7fa84e', deko: [...blumen('yellow', -2.4), [TOWN, 'tree-high-round', -3.1, -3, 1.6, 0, true], laterne(3, -2.4)] },
  'stadt-schafkopf': { text: 'Im Biergarten wird Schafkopf geklopft.', knopf: 'Schafkopf spielen', deko: [fass(-2.8, -2.4), fass(-1.9, -2.4), [TOWN, 'tree-high-round', 3, -3, 1.6, 0, true], laterne(-3.2, 1.8)] },
  'stadt-binokel': { text: 'Am Fasstisch wird gemeldet.', knopf: 'Binokel spielen', deko: [fass(2.8, -2.4), fass(1.9, -2.4), kiste(-2.8, -2.4), laterne(3.2, 1.8)] },
  'stadt-tischpartie': { text: 'Der Stammtisch ist gedeckt.', knopf: 'Tischpartie spielen', flach: true, deko: [fass(-2.8, -2.4), [TOWN, 'stall-stool', 2.6, -1.8, KACHEL * 0.8, 0, true], laterne(3, 1.8)] },
  'stadt-tictactoe': { text: 'Drei in einer Reihe, mit Kreide und Kieseln.', knopf: 'Tic-Tac-Toe spielen', boden: '#7fa84e', deko: [...blumen('red', -2.6), [NATUR, 'rock_smallA', -3, 0.6, 2.4], [NATUR, 'rock_smallC', 3, 0.2, 2.4]] },
  'stadt-maulwurf': { text: 'Unter der Wiese wird gebuddelt.', knopf: 'Maulwurfsgänge spielen', boden: '#7fa84e', deko: [[NATUR, 'stump_old', -2.8, -2.4, 2.4, 0, true], [NATUR, 'mushroom_redGroup', 2.6, -2.4, 3], [NATUR, 'rock_smallA', -3, 1, 2.4], [SURVIVAL, 'bucket', 2.6, 1.6, KACHEL, 0, true]] },
};

export const STADT_ORTE: readonly SpielOrt[] = STADT_PLAETZE.map((p): SpielOrt => {
  const v = VORGABEN[p.id]!;
  const mitte = { x: 0, z: 0, hoehe: 0.75 };
  return {
    id: p.id,
    platz: p.id,
    name: p.name,
    text: v.text,
    tisch: mitte,
    reichweite: 3,
    ankunft: [1.4, 2.4],
    spiele: [{ id: p.spiele[0]!, knopf: v.knopf, params: (v.flach ? {} : { schauplatz: 'miniatur' }) as Readonly<Record<string, string>> }],
    bauwerke: () => [
      { name: 'tisch', teile: [...tisch(mitte, 1.4), ...baenke(mitte, 1.1)], nurWelt: true },
      { name: 'schmuck', teile: v.deko.map(([kit, model, x, z, scale, rotY = 0, solid = false, y = 0]) => teil(kit, model, x, y, z, scale, rotY, solid)) },
    ],
    miniatur: {
      umkreis: 34,
      halb: 10,
      frei: 14,
      schmuckMass: 2,
      platte: 0.42,
      boden: v.boden ?? '#a99a80',
      himmel: { oben: '#78b6e8', horizont: '#e4eef0' },
      streu: [{ modelle: ['nature-kit/tree_default', 'nature-kit/tree_oak', 'nature-kit/tree_fat'], anzahl: 35, groesse: [3.5, 5], saat: p.id.length * 7 + Math.abs(p.x), ring: [34, 56] }],
      gras: 0,
    },
  };
});
