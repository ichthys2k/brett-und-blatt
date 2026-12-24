/*
 * Wüste (#2402): das vierte ferne Land, östlich des Regenwalds. Dünen, Kakteen und roter Sandstein, zwei Oasen mit Palmen,
 * zwei Felsbögen, die Karawanserei (ein Rastplatz mit Zelten und Ständen) und der Tafelfels zum Hinaufsteigen.
 * Tiere: Füchse, Hasen und Vögel.
 */
import { namensSchild, type Biom, type OrtTeil } from '../biome';
import { valueNoise } from '../rng';
import { FELSBOEGEN, KARAWANSEREI, OASEN, TAFELFELS, wuestenWegDistance } from '../wueste';

/** Roter und heller Sandstein. */
const STEIN = [
  [204, 122, 72],
  [222, 150, 90],
  [184, 104, 66],
] as const;

/** Ausgeblichenes Gras. */
const DUERR = [
  [214, 180, 96],
  [188, 160, 90],
] as const;

const KAKTUS = [122, 180, 88] as const;
/** Die Felsbögen heller, damit sie gegen das Licht nicht wie Holz wirken. */
const BOGEN = [
  [255, 150, 100],
  [255, 184, 122],
  [236, 126, 82],
] as const;
const PALME = [140, 214, 92] as const;
const MAUER = [255, 208, 160] as const;
const ROT = [176, 66, 48] as const;
const BLAU = [62, 108, 152] as const;

/** Freie Flächen: Karawanserei, Oasen, Felsbögen und der Tafelfels samt Rampe. */
const frei = (x: number, z: number): boolean =>
  Math.hypot(x - KARAWANSEREI.x, z - KARAWANSEREI.z) < 34 ||
  OASEN.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + 16) ||
  FELSBOEGEN.some((b) => Math.hypot(x - b.x, z - b.z) < 20) ||
  Math.hypot(x - TAFELFELS.x, z - TAFELFELS.z) < TAFELFELS.fuss + 5 ||
  (x > TAFELFELS.rampeVon - 6 && x < TAFELFELS.x && Math.abs(z - TAFELFELS.z) < TAFELFELS.breit + 12);

/** Außerhalb des Beckens wächst nichts. */
const draussen = (x: number): boolean => x < 1200;

/** Palmen, Schilf und Büsche rund um eine Oase; nach Nordwesten bleibt das Ufer offen. */
function oase(o: (typeof OASEN)[number]): OrtTeil[] {
  const n = Math.round(o.r * 1.1);
  return Array.from({ length: n }, (_, i): OrtTeil | null => {
    const a = (i / n) * Math.PI * 2;
    if (a > Math.PI * 1.1 && a < Math.PI * 1.4) return null;
    const r = o.r + 7 + (i % 3) * 2.4;
    const x = o.x + Math.cos(a) * r;
    const z = o.z + Math.sin(a) * r;
    if (wuestenWegDistance(x, z) < 3) return null;
    if (i % 3 === 2) return { model: i % 2 === 0 ? 'plant_bushLarge' : 'grass_large', x, z, dy: -0.05, scale: 5, farbe: PALME };
    const s = 5.5 + ((i * 7) % 5) * 0.5;
    return { model: ['tree_palmDetailedTall', 'tree_palmBend', 'tree_palm', 'tree_palmShort'][i % 4]!, x, z, rotY: ((i % 4) * 90) as 0 | 90 | 180 | 270, scale: s, farbe: PALME, kern: [0.4, 5, 0.4] };
  })
    .filter((t): t is OrtTeil => t !== null)
    .concat(Array.from({ length: 5 }, (_, i): OrtTeil => ({ model: i % 2 === 0 ? 'lily_large' : 'lily_small', x: o.x - o.r * 0.4 + ((i * 7) % 9) - 2, z: o.z - 4 + i * 2.2, dy: 1.36, scale: 6 })));
}

/** Ein Felsbogen: zwei Pfeiler aus Sandstein und ein flacher Brocken darüber, unter dem man durchgeht. */
function bogen(b: (typeof FELSBOEGEN)[number]): OrtTeil[] {
  const laengs = b.laengs === 'x';
  const an = (d: number): { x: number; z: number } => (laengs ? { x: b.x + d, z: b.z } : { x: b.x, z: b.z + d });
  return [
    ...[-9, 9].flatMap((d, i): OrtTeil[] => [
      { model: 'rock_tallA', ...an(d), dy: -0.5, rotY: (i * 180) as 0 | 180, scale: [6, 12, 6], farbe: BOGEN[i]!, kern: [2.2, 10, 2.2] },
      { model: 'rock_tallB', ...an(d * 1.3), dy: -0.4, scale: [5, 6, 5], farbe: BOGEN[2]!, kern: [1.5, 4, 1.5] },
    ]),
    { model: 'rock_largeA', ...an(0), dy: 9.4, rotY: laengs ? 90 : 0, scale: [8, 14, 23], farbe: BOGEN[0]! },
    { model: 'rock_largeA', ...an(-2), dy: 11.4, rotY: laengs ? 90 : 0, scale: [6, 9, 11], farbe: BOGEN[1]! },
    // Brocken auf den Pfeilern und in der Mitte, damit der Bogen wie gewachsener Fels aussieht.
    ...[-9, 1.5, 9].map((d, i): OrtTeil => ({ model: i === 1 ? 'rock_tallB' : 'rock_largeC', ...an(d), dy: i === 1 ? 12.2 : 10.4, rotY: ((i * 90) % 360) as 0 | 90 | 180, scale: i === 1 ? [4, 3.6, 4] : [7, 9, 7], farbe: BOGEN[(i + 1) % 3]! })),
  ];
}

// ---------- Karawanserei ----------

const K = KARAWANSEREI;
/** Die Wand des Modells steht 0,45 × Dicke neben seinem Ursprung. */
const DICKE = 1.2;
const VERSATZ = 0.45 * DICKE;

/** Ein Mauerstück von 4 m, dessen Wand in der Ebene `(x, z)` steht; `seite` zeigt nach außen. */
function mauer(x: number, z: number, seite: 'w' | 'o' | 'n' | 's', fenster: boolean): OrtTeil {
  const [dx, dz, rotY] = seite === 'w' ? [VERSATZ, 0, 180] : seite === 'o' ? [-VERSATZ, 0, 0] : seite === 'n' ? [0, VERSATZ, 90] : [0, -VERSATZ, 270];
  const quer = seite === 'w' || seite === 'o';
  return { kit: 'fantasy-town-kit', model: fenster ? 'wall-window-stone' : 'wall', x: x + dx!, z: z + dz!, rotY: rotY as 0 | 90 | 180 | 270, scale: [DICKE, 3, 4], farbe: MAUER, kern: quer ? [0.7, 3, 2] : [2, 3, 0.7] };
}

const MAUERN: OrtTeil[] = [
  // Tore im Westen und Osten (8 m breit).
  ...[-14, -10, -6, 6, 10, 14].flatMap((d, i) => [mauer(K.x - 18, K.z + d, 'w', i % 3 === 1), mauer(K.x + 18, K.z + d, 'o', i % 3 === 1)]),
  ...Array.from({ length: 9 }, (_, i) => -16 + i * 4).flatMap((d, i) => [mauer(K.x + d, K.z - 16, 'n', i % 3 === 1), mauer(K.x + d, K.z + 16, 's', i % 3 === 1)]),
  // Ecktürme mit roten Dächern.
  ...[-18, 18].flatMap((dx) =>
    [-16, 16].flatMap((dz): OrtTeil[] => [
      { kit: 'fantasy-town-kit', model: 'wall-block', x: K.x + dx, z: K.z + dz, scale: [3.4, 4.6, 3.4], farbe: MAUER, kern: [1.7, 4.6, 1.7] },
      { kit: 'fantasy-town-kit', model: 'roof-point', x: K.x + dx, z: K.z + dz, dy: 4.6, scale: [4, 2.6, 4], farbe: ROT },
    ]),
  ),
];

const zelt = (model: 'tent_detailedOpen' | 'tent_smallClosed', dx: number, dz: number, rotY: 0 | 180, farbe: readonly [number, number, number]): OrtTeil => ({ model, x: K.x + dx, z: K.z + dz, rotY, scale: 6, farbe, kern: [model === 'tent_detailedOpen' ? 2.4 : 1.5, 2.6, 1.8] });
const teppich = (dx: number, dz: number, farbe: readonly [number, number, number]): OrtTeil => ({ kit: 'fantasy-town-kit', model: 'planks', x: K.x + dx, z: K.z + dz, dy: 0.02, scale: [4, 0.6, 2.6], farbe });

const HOF: OrtTeil[] = [
  zelt('tent_detailedOpen', -11, -10, 0, [236, 214, 170]),
  zelt('tent_detailedOpen', 9, -10, 0, ROT),
  zelt('tent_smallClosed', 0, -11, 0, BLAU),
  zelt('tent_detailedOpen', -11, 10, 180, BLAU),
  zelt('tent_smallClosed', 12, 10, 180, [236, 214, 170]),
  teppich(-11, -5.5, ROT),
  teppich(9, -5.5, BLAU),
  teppich(-11, 5.5, [212, 150, 60]),
  { kit: 'fantasy-town-kit', model: 'stall-red', x: K.x - 2, z: K.z + 11, scale: 2.4, kern: [1.2, 2.6, 1.2] },
  { kit: 'fantasy-town-kit', model: 'stall-green', x: K.x + 4, z: K.z + 11, scale: 2.4, kern: [1.2, 2.6, 1.2] },
  { kit: 'fantasy-town-kit', model: 'fountain-round', x: K.x + 1, z: K.z - 5.5, scale: 1.6, kern: [1.6, 0.45, 1.6] },
  { model: 'campfire_stones', x: K.x + 1, z: K.z + 5, scale: 4 },
  { model: 'campfire_logs', x: K.x + 1, z: K.z + 5, scale: 3.4 },
  { kit: 'fantasy-town-kit', model: 'stall-bench', x: K.x + 4.6, z: K.z + 5, rotY: 180, scale: 1.8 },
  { model: 'log', x: K.x - 2.6, z: K.z + 5, scale: 3.6 },
  { kit: 'survival-kit', model: 'bedroll', x: K.x - 6, z: K.z + 9, scale: 3 },
  { kit: 'survival-kit', model: 'chest', x: K.x - 14.5, z: K.z - 4, scale: 3, kern: [0.5, 0.8, 0.5] },
  { kit: 'survival-kit', model: 'barrel', x: K.x + 8, z: K.z + 11, scale: 3.2, kern: [0.4, 1.1, 0.4] },
  { kit: 'survival-kit', model: 'barrel', x: K.x + 9, z: K.z + 11.6, scale: 2.8 },
  { kit: 'survival-kit', model: 'box', x: K.x + 14, z: K.z - 4, scale: 4, kern: [0.5, 1, 0.5] },
  { model: 'pot_large', x: K.x + 2.6, z: K.z + 9.6, scale: 3, farbe: STEIN[1]! },
  { model: 'pot_large', x: K.x + 14.6, z: K.z - 6, scale: 2.4, farbe: STEIN[0]! },
  ...[-17, 17].flatMap((dx) => [-4.6, 4.6].map((dz): OrtTeil => ({ kit: 'fantasy-town-kit', model: 'lantern', x: K.x + dx, z: K.z + dz, scale: 1.8, kern: [0.2, 2.8, 0.2] }))),
];

const T = TAFELFELS;

export const WUESTE: Biom = {
  landschaft: {
    id: 'wueste',
    name: 'Wüste',
    gebiet: { x0: 1150, z0: 1850, x1: 2150, z1: 2910 },
    rand: 90,
    farbe: [255, 226, 178],
    daemmerFarbe: [240, 150, 108], nachtFarbe: [26, 32, 76], sterne: 1.6, wetter: { sand: 0.15 }, wolkig: 0.1,
    hemi: 1.25,
    sonne: 1.45,
    sicht: 0.95,
  },
  boden: { farbe: [234, 196, 124], staerke: 0.95, fels: [200, 122, 76] },
  schichten: [
    {
      // Sandsteinbrocken und Felsnadeln, weit verstreut.
      raster: 46,
      abstand: 4,
      gross: true,
      waehle: (w, x, z) => {
        if (w(4) > 0.42 || draussen(x) || frei(x, z) || wuestenWegDistance(x, z) < 10) return null;
        const art = w(5);
        const s = 5 + w(6) * 6;
        const farbe = STEIN[Math.floor(w(7) * STEIN.length)]!;
        if (art < 0.4) return { model: art < 0.2 ? 'rock_tallC' : 'rock_tallH', scale: s, farbe, kern: [s * 0.2, s * 0.6] };
        return { model: art < 0.7 ? 'rock_largeB' : 'rock_largeD', scale: s, farbe, kern: [s * 0.25, s * 0.18] };
      },
    },
    {
      raster: 21,
      abstand: 2,
      gross: true,
      waehle: (w, x, z) => {
        if (w(4) > (valueNoise(2402, x, z, 110) > 0.55 ? 0.5 : 0.12) || draussen(x) || frei(x, z) || wuestenWegDistance(x, z) < 6) return null;
        const hoch = w(5) < 0.65;
        const s = 4 + w(6) * 2.5;
        return { model: hoch ? 'cactus_tall' : 'cactus_short', scale: s, farbe: KAKTUS, kern: [s * 0.15, s * (hoch ? 0.65 : 0.45)] };
      },
    },
    {
      raster: 11,
      abstand: 1.2,
      waehle: (w, x, z) => {
        if (w(4) > 0.22 || draussen(x) || frei(x, z) || wuestenWegDistance(x, z) < 3) return null;
        const art = w(5);
        const s = 2.6 + w(6) * 1.8;
        if (art < 0.7) return { model: art < 0.45 ? 'grass' : 'grass_large', scale: s, farbe: DUERR[Math.floor(w(7) * DUERR.length)]! };
        return { model: art < 0.88 ? 'stone_smallFlatA' : 'rock_smallC', scale: s * 1.4, farbe: STEIN[1]! };
      },
    },
  ],
  orte: [
    { id: 'palmenoase', flaeche: [OASEN[0].x - 36, OASEN[0].z - 36, OASEN[0].x + 36, OASEN[0].z + 36], teile: oase(OASEN[0]) },
    { id: 'quelle', flaeche: [OASEN[1].x - 25, OASEN[1].z - 25, OASEN[1].x + 25, OASEN[1].z + 25], teile: oase(OASEN[1]) },
    { id: 'karawanserei', flaeche: [K.x - 20, K.z - 18, K.x + 20, K.z + 18], teile: [...MAUERN, ...HOF] },
    { id: 'felsentor', flaeche: [FELSBOEGEN[0].x - 4, FELSBOEGEN[0].z - 14, FELSBOEGEN[0].x + 4, FELSBOEGEN[0].z + 14], teile: bogen(FELSBOEGEN[0]) },
    { id: 'sichelbogen', flaeche: [FELSBOEGEN[1].x - 14, FELSBOEGEN[1].z - 4, FELSBOEGEN[1].x + 14, FELSBOEGEN[1].z + 4], teile: bogen(FELSBOEGEN[1]) },
    {
      id: 'tafelfels',
      flaeche: [T.x - 14, T.z - 14, T.x + 14, T.z + 14],
      teile: [
        { model: 'statue_obelisk', x: T.x + 9, z: T.z, scale: 5, farbe: STEIN[1]!, kern: [0.8, 4, 0.8] },
        { kit: 'fantasy-town-kit', model: 'stall-bench', x: T.x + 2, z: T.z - 11, rotY: 90, scale: 1.8 },
        { kit: 'fantasy-town-kit', model: 'stall-bench', x: T.x + 2, z: T.z + 11, rotY: 90, scale: 1.8 },
        { model: 'cactus_tall', x: T.x - 3, z: T.z + 9, scale: 4, farbe: KAKTUS, kern: [0.6, 2.6, 0.6] },
        { kit: 'fantasy-town-kit', model: 'lantern', x: T.x - 9, z: T.z - 7, scale: 1.8, kern: [0.2, 2.8, 0.2] },
      ],
    },
  ],
  schilder: [
    namensSchild('wueste', 'Wüste', 'Dünen, Oasen und Felsbögen', 1270, 2410, 270),
    namensSchild('karawanserei', 'Karawanserei', 'Rast im Schatten', K.x - 26, K.z - 9, 270),
    namensSchild('palmenoase', 'Palmenoase', 'Wasser und Schatten', 1587, 2551, 300),
    namensSchild('quelle', 'Stille Quelle', 'Die kleine Oase', 1422, 2160, 150),
    namensSchild('felsentor', 'Felsentor', 'Zum Tafelfels', 1556, 2352, 270),
    namensSchild('tafelfels', 'Tafelfels', 'Hinauf und weit schauen', 1752, 2170, 270),
    namensSchild('sichelbogen', 'Sichelbogen', 'Unter dem Stein hindurch', 1909, 2426, 0),
  ],
  wirkungen: [
    { id: 'wueste-e1', a: 'bach', x: OASEN[0].x - 22, z: OASEN[0].z - 18, r: 25 },
    { id: 'wueste-e2', a: 'froesche', x: OASEN[0].x, z: OASEN[0].z, r: 30 },
    { id: 'wueste-e3', a: 'voegel', x: OASEN[0].x, z: OASEN[0].z, r: 45 },
    { id: 'wueste-e4', a: 'voegel', x: OASEN[1].x, z: OASEN[1].z, r: 30 },
    { id: 'wueste-e5', a: 'grillen', x: K.x, z: K.z, r: 40 },
    { id: 'wueste-e6', a: 'rauch', x: K.x + 1, z: K.z + 5, r: 0.8 },
    { id: 'wueste-e7', a: 'licht', x: K.x + 1, z: K.z + 5, r: 3 },
    { id: 'wueste-e8', a: 'schmetterlinge', x: OASEN[1].x + 15, z: OASEN[1].z + 10, r: 7 },
  ],
  // Jedes Tier kostet rund sechs Zeichenaufrufe je Auge: wenige je Revier, die Reviere weit auseinander.
  wesen: [
    { id: 'wueste-fuechse', a: 'fuchs', x: 1540, z: 2430, r: 14, n: 2 },
    { id: 'wueste-fuechse-ost', a: 'fuchs', x: 1760, z: 2330, r: 14, n: 1 },
    { id: 'wueste-hasen', a: 'hase', x: 1672, z: 2560, r: 9, n: 2 },
    { id: 'wueste-hasen-nord', a: 'hase', x: 1372, z: 2160, r: 9, n: 2 },
    { id: 'wueste-voegel', a: 'bergvogel', x: T.x - 10, z: T.z + 50, r: 22, n: 2 },
  ],
};
