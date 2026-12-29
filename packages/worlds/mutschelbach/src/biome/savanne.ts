/*
 * Savanne (#2257): das erste ferne Land. Ein weiter Kessel hinter der Donau mit goldenem Gras und Schirmbäumen, dazu
 * Elefanten, Giraffen, Löwen, Affen und Warzenschweine. Drei Orte: das Wasserloch, der Affenfelsen zum Hinaufsteigen und das Rastlager.
 */
import { namensSchild, type Biom, type OrtTeil } from '../biome';
import { AFFENFELSEN, WASSERLOCH } from '../ferne';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { valueNoise } from '../rng';
import { SAVANNEN_SCHICHTEN, UFER_GRUEN, affenbrotbaum, ausguck, granitkuppe } from './savannenBauten';

const LAGER = { x: -168, z: 2110 } as const;
const SCHIRM = { x: -240, z: 2600 } as const;

/** Töne des trockenen Grases. */
const GRAS = [
  [226, 190, 96],
  [206, 164, 78],
  [190, 158, 92],
] as const;

/** Schilf und Steine rund ums Wasserloch; nach Norden bleibt es offen, dort kommt der Weg an. */
const ufer: OrtTeil[] = Array.from({ length: 30 }, (_, i) => {
  const a = (i / 30) * Math.PI * 2;
  const r = WASSERLOCH.r + 7 + (i % 3) * 1.6;
  const stein = i % 5 === 0;
  return { model: stein ? 'rock_smallFlatA' : 'grass_large', x: WASSERLOCH.x + Math.cos(a) * r, z: WASSERLOCH.z + Math.sin(a) * r, dy: -0.05, scale: stein ? 5 : ([3, 6, 3] as [number, number, number]) };
}).filter((t) => t.z > WASSERLOCH.z - 18);

/** Stufen aus Felsblöcken: jede 0,9 m hoch, mit einem Sprung zu schaffen. */
const FELS: readonly (readonly [dx: number, dz: number, halb: number, hoch: number])[] = [
  [0, 0, 4.5, 4.5],
  [6, 1, 2.2, 3.6],
  [7.4, 5, 2.2, 2.7],
  [4.2, 8, 2.2, 1.8],
  [0.4, 8.4, 2.2, 0.9],
];

export const SAVANNE: Biom = {
  land: 'savanne',
  saum: true,
  landschaft: {
    id: 'savanne',
    name: 'Savanne',
    // In der neuen Landschaft beginnt sie am Südufer der Donau.
    gebiet: { x0: -690, z0: NEUE_LANDSCHAFT ? 2005 : 1860, x1: 290, z1: 2890 },
    rand: 160,
    farbe: [250, 222, 172],
    daemmerFarbe: [198, 116, 142], nachtFarbe: [50, 36, 90], sterne: 1.3, staubteufel: true, wetter: { regen: 0.06, sand: 0.12, nieSchnee: true }, wolkig: 0.45,
    hemi: 1.1,
    sonne: 1.25,
    sicht: 0.92,
  },
  boden: { farbe: [217, 180, 98], staerke: 0.88 },
  schichten: [
    {
      raster: 24,
      abstand: 3,
      gross: true,
      waehle: (w, x, z) => {
        // Lockere Haine, dazwischen weites Gras.
        const hain = valueNoise(3301, x, z, 130);
        if (w(4) > (hain > 0.55 ? 0.55 : 0.16)) return null;
        const art = w(5);
        const gr = 0.85 + w(6) * 0.45;
        if (art < 0.7) return { model: 'tree_plateau', scale: [11 * gr, 7.5 * gr, 11 * gr], kern: [0.45, 5] };
        if (art < 0.82) return { model: 'tree_fat', scale: 8 * gr, kern: [0.9, 5] };
        return { model: art < 0.92 ? 'rock_largeA' : 'rock_largeC', scale: 5 * gr, kern: [1.5 * gr, 1.8 * gr] };
      },
    },
    {
      raster: 6.5,
      abstand: 1.2,
      waehle: (w, x, z) => {
        // Hohes, trockenes Gras in Flecken.
        const dicht = valueNoise(3302, x, z, 38) > 0.5 ? 0.62 : 0.14;
        const art = w(4) / dicht;
        if (art > 1) return null;
        const s = 3 + w(5) * 1.6;
        if (art < 0.88) return { model: art < 0.5 ? 'grass_large' : 'grass', scale: [s * 1.2, s * 1.7, s * 1.2], farbe: GRAS[Math.floor(w(6) * GRAS.length)]! };
        return { model: art < 0.93 ? 'plant_bushSmall' : art < 0.96 ? 'stone_smallFlatA' : 'stump_old', scale: s };
      },
    },
    ...SAVANNEN_SCHICHTEN,
  ],
  orte: [
    { id: 'wasserloch', flaeche: [WASSERLOCH.x - 36, WASSERLOCH.z - 36, WASSERLOCH.x + 36, WASSERLOCH.z + 36], teile: [...ufer, ...UFER_GRUEN] },
    {
      id: 'affenfelsen',
      flaeche: [AFFENFELSEN.x - 7, AFFENFELSEN.z - 7, AFFENFELSEN.x + 11, AFFENFELSEN.z + 12],
      teile: [
        ...FELS.map(([dx, dz, halb, hoch]): OrtTeil => ({ model: 'cliff_block_rock', x: AFFENFELSEN.x + dx, z: AFFENFELSEN.z + dz, dy: -0.6, scale: [halb * 2, hoch + 0.6, halb * 2], kern: [halb, hoch, halb] })),
        { model: 'rock_largeA', x: AFFENFELSEN.x - 5.4, z: AFFENFELSEN.z + 4, scale: 5, kern: [1.4, 1.6, 1.4] },
      ],
    },
    {
      id: 'rastlager',
      flaeche: [LAGER.x - 9, LAGER.z - 8, LAGER.x + 9, LAGER.z + 8],
      teile: [
        { model: 'tree_plateau', x: LAGER.x + 5, z: LAGER.z - 4, scale: [14, 9, 14], kern: [0.6, 6, 0.6] },
        { model: 'tent_detailedOpen', x: LAGER.x - 5, z: LAGER.z - 3, scale: 4.4, kern: [1.6, 2, 1.6] },
        { model: 'campfire_stones', x: LAGER.x, z: LAGER.z + 1.5, scale: 4 },
        { model: 'campfire_logs', x: LAGER.x, z: LAGER.z + 1.5, scale: 3.4 },
        { model: 'log', x: LAGER.x - 2.8, z: LAGER.z + 2.4, scale: 3.6 },
        { kit: 'fantasy-town-kit', model: 'stall-bench', x: LAGER.x + 3.4, z: LAGER.z + 1.6, scale: 1.6 },
      ],
    },
    ausguck(-142, 2256),
    affenbrotbaum('affenbrot-eingang', -222, 2032, 1.15),
    affenbrotbaum('affenbrot-weg', -142, 2046),
    affenbrotbaum('affenbrot-west', -292, 2208, 1.3),
    affenbrotbaum('affenbrot-ost', 24, 2306),
    affenbrotbaum('affenbrot-sued', -236, 2520, 1.2),
    granitkuppe('kuppe-eingang', -150, 2068),
    granitkuppe('kuppe-west', -258, 2070, 1.2),
    granitkuppe('kuppe-ost', -52, 2150),
    granitkuppe('kuppe-affen', -286, 2338),
    granitkuppe('kuppe-sued', -20, 2560, 1.3),
  ],
  schilder: [
    namensSchild('savanne', 'Savanne', 'Elefanten, Giraffen und Löwen', -186, 2016, 180),
    namensSchild('wasserloch', 'Wasserloch', 'Treffpunkt der Elefanten', -134, 2226, 210),
    namensSchild('affenfelsen', 'Affenfelsen', 'Hinaufsteigen und umschauen', AFFENFELSEN.x + 14, AFFENFELSEN.z - 9, 120),
  ],
  wirkungen: [
    { id: 'savanne-e1', a: 'grillen', x: -200, z: 2060, r: 45 },
    { id: 'savanne-e2', a: 'grillen', x: SCHIRM.x, z: SCHIRM.z, r: 45 },
    { id: 'savanne-e3', a: 'voegel', x: WASSERLOCH.x, z: WASSERLOCH.z + 40, r: 45 },
    { id: 'savanne-e4', a: 'schmetterlinge', x: LAGER.x + 12, z: LAGER.z + 14, r: 8 },
  ],
  // Jedes Tier kostet rund sechs Zeichenaufrufe je Auge: wenige je Revier, die Reviere weit auseinander.
  wesen: [
    { id: 'savanne-elefanten', a: 'elefant', x: -40, z: 2222, r: 14, n: 3 },
    { id: 'savanne-giraffen', a: 'giraffe', x: -262, z: 2222, r: 18, n: 3 },
    { id: 'savanne-affen', a: 'affe', x: AFFENFELSEN.x - 12, z: AFFENFELSEN.z + 18, r: 7, n: 3 },
    { id: 'savanne-loewen', a: 'loewe', x: -196, z: 2456, r: 11, n: 3 },
    { id: 'savanne-warzenschweine', a: 'warzenschwein', x: 40, z: 2420, r: 12, n: 3 },
    { id: 'savanne-giraffen-sued', a: 'giraffe', x: -420, z: 2620, r: 18, n: 2 },
    { id: 'savanne-elefanten-sued', a: 'elefant', x: -90, z: 2690, r: 18, n: 3 },
    { id: 'savanne-voegel', a: 'bergvogel', x: -470, z: 2230, r: 16, n: 2 },
  ],
};
