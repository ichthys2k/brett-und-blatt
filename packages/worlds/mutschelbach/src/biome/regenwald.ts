/*
 * Regenwald (#2392): das dritte ferne Land, östlich der Savanne. Riesenbäume mit Lianen, dichter Unterwuchs, zwei Schluchten,
 * dazu Affen, Papageien und Tiger. Orte: Forscherlager, Baumdorf, Aussichtsbaum.
 */
import { namensSchild, type Biom, type OrtTeil, type Pflanze } from '../biome';
import { FARNSCHLUCHT, FLUSS, farnX, flussX, urwaldWegDistance } from '../regenwald';
import { WASSER_Y } from '../relief';
import { WUESTE_GEBIET } from '../wueste';
import { valueNoise } from '../rng';

export const LAGER_REGEN = { x: 520, z: 2396 } as const;
export const TIGERLICHTUNG = { x: 760, z: 2680 } as const;

/** Moosiger Fels statt grauer Klötze. */
const MOOS = [
  [96, 108, 66],
  [112, 100, 70],
] as const;

/** Sattes Grün für den Unterwuchs (die Kenney-Farbe ist fast türkis). */
const GRUEN = [
  [92, 172, 68],
  [128, 190, 72],
  [76, 156, 82],
] as const;

/** Freie Flächen: Baumdorf, Aussichtsbaum, Lager und die Tigerlichtung. */
const licht = (x: number, z: number): boolean =>
  (x > 684 && x < 744 && z > 2456 && z < 2516) ||
  (x > 970 && x < 1026 && z > 2250 && z < 2290) ||
  Math.hypot(x - LAGER_REGEN.x, z - LAGER_REGEN.z) < 16 ||
  Math.hypot(x - TIGERLICHTUNG.x, z - TIGERLICHTUNG.z) < 16;

/** Jenseits des Felsrands liegt die Wüste (#2402): Dort wächst kein Wald. */
const wueste = (x: number): boolean => x >= WUESTE_GEBIET.x0;

/** Auf dem Grund der Schluchten stehen keine Stämme: Dort kommt man überall durch. */
const inSchlucht = (x: number, z: number): boolean => Math.abs(x - flussX(z)) < FLUSS.kante + 2 || Math.abs(x - farnX(z)) < FARNSCHLUCHT.kante + 2;

const riese = (w: (k: number) => number): Pflanze => {
  const art = w(5);
  const s = 13 + w(6) * 7;
  const model = art < 0.35 ? 'tree_default_dark' : art < 0.6 ? 'tree_oak_dark' : art < 0.85 ? 'tree_detailed_dark' : 'tree_plateau_dark';
  return { model, scale: [s, s * 1.15, s], kern: [s * 0.06, 7], ...(w(7) < 0.45 ? { dazu: { model: 'hanging_moss', dy: s * 0.5, scale: s * 0.55 } } : {}) };
};

/** Ein Riesenbaum an einem Ort, mit Liane. */
const baum = (x: number, z: number, s: number): OrtTeil[] => [
  { model: 'tree_default_dark', x, z, scale: [s, s * 1.15, s], kern: [s * 0.06, 10, s * 0.06] },
  { model: 'hanging_moss', x, z, dy: s * 0.55, scale: s * 0.6 },
  { model: 'hanging_moss', x, z, dy: s * 0.5, rotY: 180, scale: s * 0.5 },
];

export const REGENWALD: Biom = {
  land: 'regen',
  saum: true,
  landschaft: {
    id: 'regenwald',
    name: 'Regenwald',
    gebiet: { x0: 300, z0: 1850, x1: 1240, z1: 2910 },
    rand: 90,
    farbe: [178, 208, 196],
    daemmerFarbe: [178, 160, 150], nachtFarbe: [30, 56, 76], sterne: 0.12, lichtbahnen: true, wetter: { nebel: 0.2, nieSchnee: true }, wolkig: 1.5,
    hemi: 1.12,
    sonne: 0.75,
    sicht: 0.55,
  },
  boden: { farbe: [66, 116, 62], staerke: 0.85, fels: [78, 92, 58] },
  schichten: [
    {
      // Riesenbäume: weit über den Kronen der übrigen.
      raster: 25,
      abstand: 3,
      gross: true,
      waehle: (w, x, z) => (w(4) > 0.62 || wueste(x) || licht(x, z) || inSchlucht(x, z) || urwaldWegDistance(x, z) < 9 ? null : riese(w)),
    },
    {
      // Das mittlere Stockwerk: Palmen und schlanke Bäume.
      raster: 14,
      abstand: 2.4,
      gross: true,
      waehle: (w, x, z) => {
        if (w(4) > 0.5 || wueste(x) || licht(x, z) || inSchlucht(x, z) || urwaldWegDistance(x, z) < 6) return null;
        const art = w(5);
        const s = 5 + w(6) * 2.5;
        if (art < 0.45) return { model: art < 0.25 ? 'tree_palmDetailedTall' : 'tree_palmBend', scale: s, kern: [0.35, 4] };
        if (art < 0.85) return { model: art < 0.65 ? 'tree_tall_dark' : 'tree_fat_darkh', scale: s, kern: [0.4, 4] };
        return { model: art < 0.93 ? 'rock_tallC' : 'rock_tallF', scale: s, farbe: MOOS[art < 0.93 ? 0 : 1]!, kern: [s * 0.18, s * 0.45] };
      },
    },
    {
      // Unterwuchs: Farne, Büsche, Pilze und umgestürzte Stämme. Ohne festen Kern, man streift hindurch.
      raster: 6,
      abstand: 1.1,
      waehle: (w, x, z) => {
        const art = w(4);
        const dicht = valueNoise(2392, x, z, 40) > 0.48 ? 0.82 : 0.45;
        if (wueste(x) || w(6) > dicht || urwaldWegDistance(x, z) < 3 || licht(x, z)) return null;
        const g = 0.75 + w(5) * 0.6;
        const farbe = GRUEN[Math.floor(w(7) * GRUEN.length)]!;
        if (art < 0.28) return { model: 'plant_flatTall', scale: 8 * g, farbe };
        if (art < 0.5) return { model: 'plant_bushLarge', scale: 6 * g, farbe };
        if (art < 0.66) return { model: 'plant_bushDetailed', scale: 4.4 * g, farbe };
        if (art < 0.86) return { model: 'grass_leafsLarge', scale: 5.5 * g, farbe };
        if (art < 0.9) return { model: art < 0.88 ? 'mushroom_redGroup' : 'mushroom_tanGroup', scale: 3 * g };
        if (art < 0.95) return { model: 'log_large', scale: 4 * g };
        return { model: 'stone_smallFlatA', scale: 6 * g, farbe: MOOS[0] };
      },
    },
  ],
  orte: [
    {
      id: 'forscherlager',
      flaeche: [LAGER_REGEN.x - 9, LAGER_REGEN.z - 8, LAGER_REGEN.x + 9, LAGER_REGEN.z + 8],
      teile: [
        { model: 'tent_detailedOpen', x: LAGER_REGEN.x - 5, z: LAGER_REGEN.z - 2, scale: 4.4, kern: [1.6, 2, 1.6] },
        { model: 'campfire_stones', x: LAGER_REGEN.x + 1, z: LAGER_REGEN.z, scale: 4 },
        { model: 'campfire_logs', x: LAGER_REGEN.x + 1, z: LAGER_REGEN.z, scale: 3.4 },
        { model: 'log', x: LAGER_REGEN.x + 1, z: LAGER_REGEN.z + 3, rotY: 90, scale: 3.6 },
        { kit: 'fantasy-town-kit', model: 'stall-bench', x: LAGER_REGEN.x + 4.6, z: LAGER_REGEN.z, rotY: 90, scale: 1.6 },
        { kit: 'fantasy-town-kit', model: 'lantern', x: LAGER_REGEN.x + 6, z: LAGER_REGEN.z + 5, scale: 1.8, kern: [0.2, 2.8, 0.2] },
      ],
    },
    {
      id: 'baumdorf',
      flaeche: [686, 2458, 744, 2514],
      teile: [
        ...baum(715, 2461, 21),
        ...baum(739, 2491, 24),
        ...baum(696, 2493, 19),
        { kit: 'fantasy-town-kit', model: 'lantern', x: 690, z: 2479, scale: 1.8, kern: [0.2, 2.8, 0.2] },
        { kit: 'fantasy-town-kit', model: 'lantern', x: 704, z: 2506, scale: 1.8, kern: [0.2, 2.8, 0.2] },
      ],
    },
    { id: 'aussichtsbaum', flaeche: [984, 2254, 1024, 2284], teile: baum(1018, 2269, 26) },
    {
      // Seerosen auf dem Fluss unter der ersten Brücke; der Grund liegt bei −2 m.
      id: 'seerosen',
      flaeche: [FLUSS.x - 6, 2432, FLUSS.x + 6, 2470],
      teile: Array.from({ length: 9 }, (_, i): OrtTeil => ({ model: i % 3 === 0 ? 'lily_large' : 'lily_small', x: flussX(2436 + i * 3.6) - 5 + ((i * 7) % 11), z: 2436 + i * 3.6, dy: WASSER_Y + 2.12, scale: 6 })),
    },
  ],
  schilder: [
    namensSchild('regenwald', 'Regenwald', 'Tiger, Papageien und Hängebrücken', 470, 2409, 270),
    namensSchild('flussschlucht', 'Flussschlucht', 'Über die Hängebrücke', 603, 2410, 270),
    namensSchild('flussschlucht-sued', 'Flussschlucht', 'Über die Hängebrücke', 597, 2610, 270),
    namensSchild('baumdorf', 'Baumdorf', 'Treppauf in die Kronen', 684, 2466, 270),
    namensSchild('farnschlucht', 'Farnschlucht', 'Über die Hängebrücke', 843, 2285, 270),
    namensSchild('aussichtsbaum', 'Aussichtsbaum', 'Über das Blätterdach schauen', 978, 2258, 270),
    namensSchild('tigerlichtung', 'Tigerlichtung', 'Leise sein und schauen', TIGERLICHTUNG.x - 14, TIGERLICHTUNG.z - 10, 270),
  ],
  wirkungen: [
    { id: 'regenwald-e1', a: 'voegel', x: 520, z: 2420, r: 50 },
    { id: 'regenwald-e2', a: 'voegel', x: 800, z: 2450, r: 50 },
    { id: 'regenwald-e3', a: 'froesche', x: FLUSS.x - 20, z: 2500, r: 40 },
    { id: 'regenwald-e4', a: 'bach', x: FLUSS.x, z: 2420, r: 30 },
    { id: 'regenwald-e5', a: 'grillen', x: 960, z: 2400, r: 45 },
    { id: 'regenwald-e6', a: 'blaetter', x: 700, z: 2420, r: 24 },
    { id: 'regenwald-e7', a: 'schmetterlinge', x: 700, z: 2462, r: 9 },
    { id: 'regenwald-e8', a: 'gluehwuermchen', x: 880, z: 2330, r: 12 },
    { id: 'regenwald-e9', a: 'rauch', x: LAGER_REGEN.x + 1, z: LAGER_REGEN.z, r: 0.8 },
    { id: 'regenwald-e10', a: 'licht', x: 704, z: 2506, r: 3 },
  ],
  // Jedes Tier kostet rund sechs Zeichenaufrufe je Auge: wenige je Revier, die Reviere weit auseinander.
  wesen: [
    { id: 'regenwald-affen', a: 'affe', x: 716, z: 2528, r: 9, n: 2 },
    { id: 'regenwald-affen-fluss', a: 'affe', x: 590, z: 2330, r: 9, n: 2 },
    { id: 'regenwald-tiger', a: 'tiger', x: TIGERLICHTUNG.x, z: TIGERLICHTUNG.z, r: 11, n: 1 },
    { id: 'regenwald-tiger-ost', a: 'tiger', x: 1010, z: 2510, r: 12, n: 1 },
    { id: 'regenwald-papageien', a: 'papagei', x: 712, z: 2470, r: 16, n: 2 },
    { id: 'regenwald-papageien-ost', a: 'papagei', x: 880, z: 2440, r: 18, n: 2 },
  ],
};
