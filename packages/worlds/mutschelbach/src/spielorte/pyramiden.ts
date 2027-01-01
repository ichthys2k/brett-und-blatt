/* Pyramiden und Sphinx in der Wüste: eigene Modelle (`kenney3d/src/werke/giza.ts`), dazu Lager aus Kenney-Teilen. */
import { KACHEL, NATUR, TOWN, baenke, teil, tisch, type Bauwerk, type OrtTeil, type SpielOrt, werkTeil } from './teile';

const TISCH = { x: 1, z: 13, hoehe: 0.75 } as const;
type Farbe = readonly [number, number, number];
const SAND: Farbe = [222, 188, 122];

/** Die Pyramiden und die Sphinx (Blick nach Süden) als eigene Modelle. */
const werk = (name: string, model: string, x: number, z: number): Bauwerk => ({ name, teile: [werkTeil(model, x, z)] });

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
    werk('cheops', 'cheops', -13, -12),
    werk('chephren', 'chephren', -25, 11),
    werk('mykerinos', 'mykerinos', 7, -27),
    werk('sphinx', 'sphinx', 12, -9),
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
