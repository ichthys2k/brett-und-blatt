/* Pyramiden und Sphinx in der Wüste: gestufte Blöcke in Sandfarbe (vorhandene Kenney-Teile, eingefärbt). */
import { KACHEL, NATUR, TOWN, baenke, teil, tisch, type Bauwerk, type OrtTeil, type SpielOrt } from './teile';

const TISCH = { x: 1, z: 13, hoehe: 0.75 } as const;
type Farbe = readonly [number, number, number];
const SAND: Farbe = [222, 188, 122];
const SAND_DUNKEL: Farbe = [200, 162, 100];
const STEIN: Farbe = [190, 148, 92];
const GOLD: Farbe = [236, 190, 70];

/** Ein Quader in Sandfarbe: Mitte (x, z), Unterkante y, Kanten w × h × d. */
const quader = (x: number, y: number, z: number, w: number, h: number, d: number, farbe: Farbe = SAND, solid = false): OrtTeil => ({ ...teil(TOWN, 'wall-block', x, y, z, [w, h, d], 0, solid), farbe });

/** Stufenpyramide mit goldener Spitze. Die unteren zwei Stufen stehen im Weg. */
function pyramide(name: string, x: number, z: number, kante: number, stufen: number, hoehe: number): Bauwerk {
  const h = hoehe / stufen;
  const teile = Array.from({ length: stufen }, (_, i) => {
    const k = kante * (1 - i / stufen);
    return quader(x, i * h, z, k, h, k, i % 2 === 0 ? SAND : SAND_DUNKEL, i < 2);
  });
  teile.push(quader(x, hoehe, z, kante / stufen / 2, h * 0.6, kante / stufen / 2, GOLD));
  return { name, teile };
}

/** Liegende Sphinx, Blick nach Süden. */
function sphinx(x: number, z: number): Bauwerk {
  const teile: OrtTeil[] = [
    quader(x, 0, z, 6.4, 0.6, 12, STEIN, true),
    quader(x, 0.6, z - 2, 4.2, 2.6, 7, SAND, true),
    quader(x, 0.6, z - 4.6, 5, 2.2, 2.6, SAND_DUNKEL),
    quader(x, 0.6, z + 1.8, 3.4, 3.4, 2, SAND),
  ];
  for (const s of [-1, 1]) teile.push(quader(x + s * 1.3, 0.6, z + 3.9, 1.1, 0.9, 3.6, SAND, true));
  // Kopftuch, Gesicht, Augen und Nase.
  teile.push(quader(x, 4, z + 1.6, 4.4, 2.4, 1.6, GOLD), quader(x, 6.4, z + 1.8, 3, 0.7, 2, GOLD), quader(x, 4, z + 2.6, 2.6, 2.4, 1, SAND));
  for (const s of [-1, 1]) teile.push(quader(x + s * 0.6, 5.4, z + 3.1, 0.5, 0.25, 0.1, [70, 52, 40]));
  teile.push(quader(x, 4.7, z + 3.2, 0.4, 0.8, 0.25, SAND_DUNKEL));
  return { name: 'sphinx', teile };
}

/** Obelisken, Palmen und ein Zelt am Spielplatz. */
function lager(): OrtTeil[] {
  const out: OrtTeil[] = [];
  for (const s of [-1, 1]) out.push({ ...teil(NATUR, 'statue_obelisk', TISCH.x + s * 6.5, 0, TISCH.z - 5, 5, 0, true), farbe: SAND });
  for (const [x, z, model, g] of [[-10, 17, 'tree_palmDetailedTall', 4.6], [-12.5, 13, 'tree_palmShort', 4], [13, 16, 'tree_palmBend', 4.4], [15.5, 11, 'tree_palmDetailedTall', 3.8]] as const) out.push(teil(NATUR, model, x, 0, z, g));
  out.push(teil(NATUR, 'tent_detailedOpen', 9, 0, 19, 4.5, 0, true));
  for (const [x, z] of [[-4, 16], [-3.2, 16.6]] as const) out.push(teil(NATUR, 'pot_large', x, 0, z, 2.6, 0, true));
  out.push(teil('survival-kit', 'signpost', 4, 0, 17, KACHEL * 1.2, 0, true));
  return out;
}

export const PYRAMIDEN: SpielOrt = {
  id: 'pyramiden',
  platz: 'pyramiden',
  name: 'Pyramiden und Sphinx',
  text: 'Ein Tisch im Wüstensand, die Sphinx schaut zu.',
  tisch: TISCH,
  reichweite: 3.2,
  ankunft: [1.4, 2.6],
  spiele: [
    { id: 'who-am-i', knopf: 'Wer bin ich? spielen', params: { schauplatz: 'miniatur' } },
    // Solitaire hat keinen 3D-Tisch: flach, vorgewählt ist die Pyramiden-Patience.
    { id: 'solitaire', knopf: 'Pyramiden-Solitaire (flach)', params: { variant: 'pyramid' } },
  ],
  bauwerke: () => [
    { name: 'tisch', teile: [...tisch(TISCH, 1.4), ...baenke(TISCH, 1.1)], nurWelt: true },
    pyramide('cheops', -13, -12, 21, 8, 10),
    pyramide('chephren', -25, 11, 13, 6, 7.5),
    pyramide('mykerinos', 7, -27, 11, 5, 6),
    sphinx(12, -5),
    { name: 'lager', teile: lager() },
  ],
  miniatur: {
    umkreis: 60,
    halb: 14,
    frei: 14,
    platte: 0.42,
    boden: '#e2c58c',
    himmel: { oben: '#5ea6e0', horizont: '#f2dfb8' },
    streu: [{ modelle: ['nature-kit/rock_smallA', 'nature-kit/cactus_short', 'nature-kit/tree_palmShort'], anzahl: 45, groesse: [2.5, 4], saat: 23, ring: [42, 62] }],
    gras: 0,
  },
};
