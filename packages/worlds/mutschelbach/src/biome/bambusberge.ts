/*
 * Bambusberge (#2385): das zweite ferne Land, westlich der Savanne. Gestaffelte Terrassen mit Bambushainen, quer hindurch
 * die Nebelschlucht mit zwei Hängebrücken, dazu Pandas und Koalas. Orte: Teehaus, Rastplatz, Aussichtsterrasse, Sprungfelsen.
 */
import { AUSSICHT, SCHLUCHT } from '../bambus';
import { namensSchild, type Biom, type OrtTeil } from '../biome';
import { valueNoise } from '../rng';

export const TEEHAUS = { x: -990, z: 2324 } as const;
export const RASTPLATZ = { x: -862, z: 2434 } as const;
export const SPRUNGFELSEN = { x: -1262, z: 2580 } as const;

const FANTASY = 'fantasy-town-kit';

/** Kein Bambus: vor der Aussichtsterrasse (freier Blick) und rund um die Sprungfelsen. */
const licht = (x: number, z: number): boolean =>
  (x < AUSSICHT.x + 6 && Math.hypot(x - AUSSICHT.x, z - AUSSICHT.z) < 70) || Math.hypot(x - SPRUNGFELSEN.x - 3, z - SPRUNGFELSEN.z) < 18;

const teehaus: OrtTeil[] = [
  { kit: FANTASY, model: 'planks', x: TEEHAUS.x, z: TEEHAUS.z, scale: [8, 2, 7] },
  ...[-1, 1].flatMap((dx) =>
    [-1, 1].map((dz): OrtTeil => ({ kit: FANTASY, model: 'pillar-wood', x: TEEHAUS.x + dx * 3.5, z: TEEHAUS.z + dz * 3, scale: [2.4, 3.2, 2.4], kern: [0.2, 3.2, 0.2] })),
  ),
  { kit: FANTASY, model: 'roof-point', x: TEEHAUS.x, z: TEEHAUS.z, dy: 3.1, scale: [9, 3.6, 8], farbe: [150, 66, 52] },
  { kit: FANTASY, model: 'roof-point', x: TEEHAUS.x, z: TEEHAUS.z, dy: 4.6, scale: [4, 2.4, 3.6], farbe: [150, 66, 52] },
  { kit: FANTASY, model: 'stall-bench', x: TEEHAUS.x - 2.4, z: TEEHAUS.z, scale: 1.6 },
  { kit: FANTASY, model: 'stall-bench', x: TEEHAUS.x + 2.4, z: TEEHAUS.z, rotY: 180, scale: 1.6 },
  { model: 'pot_large', x: TEEHAUS.x, z: TEEHAUS.z, scale: 2.6 },
  { kit: FANTASY, model: 'lantern', x: TEEHAUS.x + 5.4, z: TEEHAUS.z + 4, scale: 1.8, kern: [0.2, 2.8, 0.2] },
  { kit: FANTASY, model: 'lantern', x: TEEHAUS.x - 5.4, z: TEEHAUS.z + 4, scale: 1.8, kern: [0.2, 2.8, 0.2] },
];

const aussicht: OrtTeil[] = [
  { kit: FANTASY, model: 'planks', x: AUSSICHT.x - 3, z: AUSSICHT.z, dy: 0.02, scale: [10, 2, 12] },
  // Geländer nach Westen: Dort schaut man hinaus.
  ...[-4.5, -1.5, 1.5, 4.5].map((dz): OrtTeil => ({ model: 'fence_simple', x: AUSSICHT.x - 9.4, z: AUSSICHT.z + dz, rotY: 90, scale: 3, kern: [0.15, 1, 1.5] })),
  { kit: FANTASY, model: 'stall-bench', x: AUSSICHT.x - 6.5, z: AUSSICHT.z - 2, scale: 1.6 },
  { kit: FANTASY, model: 'stall-bench', x: AUSSICHT.x - 6.5, z: AUSSICHT.z + 2, scale: 1.6 },
  { model: 'statue_obelisk', x: AUSSICHT.x, z: AUSSICHT.z - 7, scale: 4, kern: [0.6, 3.5, 0.6] },
];

/** Stufen aus Felsblöcken: jede 0,9 m hoch, mit einem Sprung zu schaffen. */
export const SPRUNGSTUFEN: readonly (readonly [dx: number, dz: number, halb: number, hoch: number])[] = [
  [10, 0, 1.6, 0.9],
  [6.4, 0.4, 1.6, 1.8],
  [2.8, 0, 1.6, 2.7],
  [-0.8, 1, 1.6, 3.6],
  [-5, 0.6, 2.2, 4.5],
];

export const BAMBUSBERGE: Biom = {
  land: 'bambus',
  saum: true,
  landschaft: {
    id: 'bambusberge',
    name: 'Bambusberge',
    gebiet: { x0: -1480, z0: 1920, x1: -770, z1: 2840 },
    rand: 80,
    farbe: [206, 226, 214],
    daemmerFarbe: [202, 196, 188], nachtFarbe: [42, 62, 80], sterne: 0.4, treibgut: '0.66, 0.82, 0.4', wetter: { regen: 0.15, nebel: 0.35, winterSchnee: 0.1 }, wolkig: 1.2,
    hemi: 1.08,
    sonne: 0.85,
    sicht: 0.62,
  },
  boden: { farbe: [118, 158, 92], staerke: 0.7, felsBleibt: true },
  schichten: [
    {
      // Hoher Bambus in Hainen, dazwischen Kiefern und Felsen. Durch den Bambus kann man hindurchstreifen (kein Kern),
      // so darf er am Handy auch dünner stehen.
      raster: 13,
      abstand: 2.6,
      gross: true,
      waehle: (w, x, z) => {
        const hain = valueNoise(2385, x, z, 85) > 0.5 && !licht(x, z);
        const art = w(5);
        const gr = 0.8 + w(6) * 0.45;
        if (hain && w(4) < 0.8) return { model: 'crops_bambooStageA', scale: [9 * gr, 14 * gr, 9 * gr], farbe: art < 0.5 ? [112, 164, 70] : [140, 178, 76] };
        if (w(4) > 0.12) return null;
        if (art < 0.6) return { model: art < 0.3 ? 'tree_pineRoundA' : 'tree_pineTallA', scale: 5 * gr, kern: [0.4, 4] };
        return { model: art < 0.8 ? 'rock_tallA' : 'rock_largeB', scale: 6 * gr, kern: [1.5 * gr, 2.4 * gr] };
      },
    },
    {
      raster: 7,
      abstand: 1.2,
      waehle: (w, x, z) => {
        const art = w(4);
        const s = 2.6 + w(5) * 1.8;
        if (valueNoise(2385, x, z, 85) > 0.5 && art < 0.45 && !licht(x, z)) return { model: 'crops_bambooStageB', scale: [s * 1.6, s * 2.2, s * 1.6], farbe: [124, 170, 72] };
        if (art > 0.6) return null;
        return { model: art < 0.5 ? 'grass_leafs' : art < 0.54 ? 'plant_bush' : art < 0.57 ? 'flower_purpleA' : 'stone_smallFlatA', scale: s };
      },
    },
  ],
  orte: [
    { id: 'teehaus', flaeche: [TEEHAUS.x - 8, TEEHAUS.z - 7, TEEHAUS.x + 8, TEEHAUS.z + 7], teile: teehaus },
    { id: 'aussicht', flaeche: [AUSSICHT.x - 12, AUSSICHT.z - 9, AUSSICHT.x + 4, AUSSICHT.z + 8], teile: aussicht },
    {
      id: 'rastplatz',
      flaeche: [RASTPLATZ.x - 5, RASTPLATZ.z - 4, RASTPLATZ.x + 5, RASTPLATZ.z + 5],
      teile: [
        { kit: FANTASY, model: 'stall-bench', x: RASTPLATZ.x, z: RASTPLATZ.z, rotY: 90, scale: 1.6 },
        { model: 'rock_largeA', x: RASTPLATZ.x + 3.6, z: RASTPLATZ.z + 2.4, scale: 3.6, kern: [1.1, 1.3, 1.1] },
        { kit: FANTASY, model: 'lantern', x: RASTPLATZ.x - 3, z: RASTPLATZ.z, scale: 1.8, kern: [0.2, 2.8, 0.2] },
      ],
    },
    {
      id: 'sprungfelsen',
      flaeche: [SPRUNGFELSEN.x - 8, SPRUNGFELSEN.z - 3, SPRUNGFELSEN.x + 12, SPRUNGFELSEN.z + 4],
      teile: SPRUNGSTUFEN.map(([dx, dz, halb, hoch]): OrtTeil => ({ model: 'cliff_block_stone', x: SPRUNGFELSEN.x + dx, z: SPRUNGFELSEN.z + dz, dy: -0.6, scale: [halb * 2, hoch + 0.6, halb * 2], kern: [halb, hoch, halb] })),
    },
  ],
  schilder: [
    namensSchild('bambusberge', 'Bambusberge', 'Pandas, Koalas und zwei Hängebrücken', -836, 2396, 90),
    namensSchild('teehaus', 'Teehaus', 'Zum Ausruhen', TEEHAUS.x + 12, TEEHAUS.z + 10, 90),
    namensSchild('nebelschlucht', 'Nebelschlucht', 'Über die Hängebrücke', SCHLUCHT.x + 34, 2249, 90),
    namensSchild('nebelschlucht-sued', 'Nebelschlucht', 'Über die Hängebrücke', SCHLUCHT.x + 34, 2529, 90),
    namensSchild('aussichtsterrasse', 'Aussichtsterrasse', 'Weit über die Berge schauen', -1308, 2428, 90),
    namensSchild('sprungfelsen', 'Sprungfelsen', 'Von Stein zu Stein hinauf', SPRUNGFELSEN.x + 17, SPRUNGFELSEN.z - 3, 90),
  ],
  wirkungen: [
    { id: 'bambus-e1', a: 'voegel', x: -900, z: 2300, r: 45 },
    { id: 'bambus-e2', a: 'voegel', x: -1220, z: 2620, r: 45 },
    { id: 'bambus-e3', a: 'blaetter', x: -960, z: 2350, r: 22 },
    { id: 'bambus-e4', a: 'blaetter', x: -1180, z: 2260, r: 24 },
    { id: 'bambus-e5', a: 'rauch', x: TEEHAUS.x + 6, z: TEEHAUS.z - 4, r: 0.8 },
    { id: 'bambus-e6', a: 'licht', x: TEEHAUS.x + 5.4, z: TEEHAUS.z + 4, r: 3 },
    { id: 'bambus-e7', a: 'gluehwuermchen', x: SCHLUCHT.x + 24, z: 2262, r: 10 },
    { id: 'bambus-e8', a: 'schmetterlinge', x: AUSSICHT.x + 8, z: AUSSICHT.z + 12, r: 8 },
    { id: 'bambus-e9', a: 'grillen', x: -1150, z: 2450, r: 45 },
  ],
  // Jedes Tier kostet rund sechs Zeichenaufrufe je Auge: wenige je Revier, die Reviere weit auseinander.
  wesen: [
    { id: 'bambus-pandas', a: 'panda', x: -920, z: 2490, r: 12, n: 2 },
    { id: 'bambus-pandas-teehaus', a: 'panda', x: -975, z: 2262, r: 10, n: 2 },
    { id: 'bambus-pandas-west', a: 'panda', x: -1210, z: 2340, r: 12, n: 2 },
    { id: 'bambus-koalas', a: 'koala', x: -990, z: 2660, r: 8, n: 2 },
    { id: 'bambus-koalas-west', a: 'koala', x: -1270, z: 2500, r: 8, n: 2 },
  ],
};
