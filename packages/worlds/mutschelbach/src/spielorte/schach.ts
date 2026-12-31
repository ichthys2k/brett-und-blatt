/* Schachgarten Oferdingen: Tisch, Garten und das große Bodenbrett mit Türmen (das steht in der Welt immer). */
import type { KenneyVec3 } from '@brett-und-blatt/kenney3d/light';
import { KACHEL, NATUR, TOWN, baenke, teil, tisch, type OrtTeil, type SpielOrt } from './teile';

const TISCH = { x: 0, z: 9, hoehe: 0.75 } as const;
/** Das große Bodenbrett nördlich des Platzes (Mitte). */
export const GROSSES_BRETT = { x: 0, z: -16 } as const;

/** Großes Brett mit zwei Türmen, relativ zur Brettmitte (`doerferBau.ts` baut daraus das Wahrzeichen). */
export function grossesBrett(): OrtTeil[] {
  const out: OrtTeil[] = [];
  for (let i = 0; i < 8; i += 1) for (let j = 0; j < 8; j += 1) out.push(teil(TOWN, (i + j) % 2 === 0 ? 'wall-block' : 'wall-wood-block', -4.2 + i * 1.2, 0, -4.2 + j * 1.2, [1.2, 0.08, 1.2]));
  const s = KACHEL * 0.9;
  for (const seite of [-1, 1]) {
    for (const [i, model] of ['tower-square-base', 'tower-square-mid', 'tower-square-top-roof-high'].entries()) out.push(teil('castle-kit', model, seite * 7, i * 1.01 * s, 0, s, 0, i === 0));
  }
  return out;
}

/** Kleines Brett mit angedeuteten Figuren auf dem Tisch. */
function tischBrett(): OrtTeil[] {
  const { x, z, hoehe } = TISCH;
  const feld = 0.07;
  const ecke = (i: number) => (i - 3.5) * feld;
  const out: OrtTeil[] = [];
  for (let i = 0; i < 8; i += 1) for (let j = 0; j < 8; j += 1) out.push(teil(TOWN, (i + j) % 2 === 0 ? 'wall-block' : 'wall-wood-block', x + ecke(i), hoehe, z + ecke(j), [feld, 0.015, feld]));
  for (let i = 0; i < 8; i += 1) {
    for (const [reihe, model] of [[1, 'pillar-stone'], [6, 'pillar-wood']] as const) out.push(teil(TOWN, model, x + ecke(i), hoehe + 0.015, z + ecke(reihe), [0.2, 0.07, 0.2] as KenneyVec3));
  }
  return out;
}

/** Der Garten um den Tisch: Zuschauerbänke, Laternen, Hecken, Bäume, Blumen und das Schild am Eingang im Norden. */
function garten(): OrtTeil[] {
  const { x, z } = TISCH;
  const out: OrtTeil[] = [];
  for (const s of [-1, 1]) out.push(teil(TOWN, 'stall-bench', x + s * 7, 0, z, KACHEL * 0.8, 0, true));
  for (const [lx, lz] of [[-4, 1.8], [4, 1.8], [-4, 17.6], [4, 17.6]] as const) out.push(teil(TOWN, 'lantern', lx, 0, lz, KACHEL, 0, true));
  // Die Heckenmodelle liegen neben ihrem Ursprung (0,1 bis 0,5 Kacheln), daher der Versatz.
  const versatz = 0.3 * KACHEL;
  for (let k = 0; k < 5; k += 1) {
    const hz = 5.4 + k * KACHEL;
    out.push(teil(TOWN, 'hedge-large', -10 - versatz, 0, hz, KACHEL, 0, true));
    out.push(teil(TOWN, 'hedge-large', 10 + versatz, 0, hz, KACHEL, 180, true));
  }
  for (let k = 0; k < 6; k += 1) out.push(teil(TOWN, 'hedge-large', -6 + k * KACHEL, 0, 19 - versatz, KACHEL, 270, true));
  for (const [bx, bz] of [[-8.4, 4.6], [8.4, 4.6], [-8.4, 17.4], [8.4, 17.4]] as const) out.push(teil(TOWN, 'tree-high-round', bx, 0, bz, 2.2, 0, true));
  for (const [i, bx] of [-7, -6, -5, -4, 4, 5, 6, 7].entries()) {
    out.push(teil(NATUR, i % 2 === 0 ? 'flower_redA' : 'flower_yellowA', bx, 0, 17.8, 2.4));
    if (bx > 0) out.push(teil(NATUR, i % 2 === 0 ? 'flower_yellowA' : 'flower_redA', bx, 0, 1, 2.4));
  }
  out.push(teil('survival-kit', 'signpost', 2.4, 0, 1.6, 3, 0, true));
  return out;
}

export const SCHACH: SpielOrt = {
  id: 'schach',
  platz: 'oferdingen',
  name: 'Schachgarten Oferdingen',
  text: 'Eine Partie Schach am Gartentisch.',
  tisch: TISCH,
  reichweite: 3.2,
  ankunft: [-2.2, 0.6],
  spiele: [{ id: 'chess', knopf: 'Schach spielen', params: { schauplatz: 'miniatur' } }],
  bauwerke: () => [
    { name: 'tisch', teile: [...tisch(TISCH), ...baenke(TISCH, 1.15), ...tischBrett()], nurWelt: true },
    { name: 'schachgarten', teile: garten() },
  ],
  miniatur: {
    umkreis: 48,
    halb: 7.6,
    frei: 0,
    platte: 0,
    ablagen: true,
    boden: '#7fa84e',
    himmel: { oben: '#6fb0e8', horizont: '#dcecf2' },
    streu: [{ modelle: ['nature-kit/tree_default', 'nature-kit/tree_oak', 'nature-kit/tree_fat'], anzahl: 60, groesse: [3.5, 5.5], saat: 68, ring: [30, 55] }],
    gras: 500,
  },
};
