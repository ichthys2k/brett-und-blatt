/*
 * Wirtshaus: Der Biertisch steht vor der Tür des vorhandenen Gasthauses am Ostende der Brettgasse (`orte.ts`,
 * `from = 'gasthaus'`; Tür bei x ≈ -0,2, Hauswand bei z = 3, Gassenlaternen bei x = 0).
 */
import { fahnenTuch } from './land';
import { KACHEL, NATUR, TOWN, baenke, teil, tisch, type OrtTeil, type SpielOrt } from './teile';

const TISCH = { x: -3.2, z: 4.9, hoehe: 0.75 } as const;

const [kit, model, sx, sz, scale, rotY, , y] = fahnenTuch('green', 1.9, 3.6, KACHEL * 0.7, 1.6, 0.08 * KACHEL * 0.5);
const schild = [kit, model, sx, y ?? 0, sz, scale, rotY] as const;

/** Wirtshausschild, Fässer, Blumen und ein zweiter Hocker rechts der Tür. */
function davor(): OrtTeil[] {
  const out: OrtTeil[] = [
    // Mast mit Fahne als Wirtshausschild.
    teil(TOWN, 'pillar-wood', 1.9, 0, 3.6, [KACHEL * 0.5, 3.4, KACHEL * 0.5], 0, true),
    teil(...schild),
    teil('survival-kit', 'barrel', 2.8, 0, 3.6, KACHEL * 1.2, 0, true),
    teil('survival-kit', 'barrel', 3.6, 0, 3.6, KACHEL * 1.2, 0, true),
    teil('survival-kit', 'barrel', 3.2, 0, 4.4, KACHEL, 0, true),
    teil('survival-kit', 'box', 4.5, 0, 3.7, KACHEL, 0, true),
    teil(TOWN, 'stall-stool', 3.0, 0, 5.4, KACHEL * 0.8),
    // Kerze und Krug auf dem Tisch.
    teil('survival-kit', 'bucket', TISCH.x + 0.55, TISCH.hoehe, TISCH.z - 0.15, 0.7),
  ];
  for (const [i, x] of [-5.2, -4.4, -2.2, -1.9].entries()) out.push(teil(NATUR, i % 2 === 0 ? 'flower_redA' : 'flower_yellowA', x, 0, 3.35, 2));
  return out;
}

export const WIRTSHAUS: SpielOrt = {
  id: 'wirtshaus',
  platz: 'wirtshaus',
  name: 'Wirtshaus',
  text: 'Am Biertisch wird Skat gedroschen.',
  tisch: TISCH,
  reichweite: 3,
  ankunft: [0.9, 2.5],
  spiele: [{ id: 'skat', knopf: 'Skat spielen', params: { schauplatz: 'miniatur' } }],
  bauwerke: () => [
    { name: 'tisch', teile: [...tisch(TISCH, 1.4), ...baenke(TISCH, 0.95)], nurWelt: true },
    { name: 'wirtsgarten', teile: davor().filter((t) => t.model !== 'bucket') },
    { name: 'krug', teile: davor().filter((t) => t.model === 'bucket'), nurWelt: true },
  ],
  miniatur: {
    umkreis: 42,
    halb: 14,
    frei: 15,
    zusammen: { 'spielort-wirtshaus-wirtsgarten': 'gasthaus' },
    platte: 0.42,
    boden: '#a99a80',
    himmel: { oben: '#79b4e6', horizont: '#e6ecec' },
    streu: [{ modelle: ['nature-kit/tree_default', 'nature-kit/tree_oak', 'nature-kit/tree_fat'], anzahl: 40, groesse: [3.5, 5], saat: 11, ring: [44, 60] }],
    gras: 0,
  },
};
