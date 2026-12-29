/*
 * Sonnensteine (#2256): warmer, steiniger Südhang südwestlich der Stadt. Hier leben Eidechsen, Schildkröten und
 * Ringelnattern (eigene Modelle, `../tiere.ts`), dazu Schmetterlinge und Grillen. Zwei Orte: die warme Platte mit Bank und der Steinturm.
 */
import { namensSchild, type Biom } from '../biome';
import { valueNoise } from '../rng';

const PLATTE = { x: -232, z: 128 } as const;
const TURM = { x: -270, z: 112 } as const;

export const SONNENSTEINE: Biom = {
  landschaft: {
    id: 'sonnensteine',
    name: 'Sonnensteine',
    gebiet: { x0: -330, z0: 70, x1: -150, z1: 190 },
    rand: 70,
    farbe: [244, 221, 184],
    daemmerFarbe: [244, 160, 100], nachtFarbe: [36, 40, 96], sterne: 1.3, wolkig: 0.3,
    wetter: { nieSchnee: true },
    hemi: 1.08,
    sonne: 1.2,
    sicht: 0.9,
  },
  boden: { farbe: [198, 170, 122], staerke: 0.8 },
  schichten: [
    {
      raster: 11,
      abstand: 2.4,
      gross: true,
      waehle: (w, x, z) => {
        // Felsen liegen in Gruppen.
        if (valueNoise(815, x, z, 40) < 0.45 || w(4) > 0.75) return null;
        const art = w(5);
        const model = art < 0.35 ? 'stone_largeA' : art < 0.7 ? 'stone_largeB' : art < 0.9 ? 'rock_largeA' : 'stone_tallA';
        const scale = 3 + w(6) * 2;
        return { model, scale, kern: [0.3 * scale, (model === 'stone_tallA' ? 0.9 : 0.25) * scale] };
      },
    },
    {
      raster: 5,
      abstand: 1.2,
      waehle: (w) => {
        const art = w(4);
        if (art > 0.45) return null;
        const model =
          art < 0.14 ? 'stone_smallFlatA' : art < 0.22 ? 'rock_smallFlatA' : art < 0.28 ? 'stone_smallA' : art < 0.36 ? 'grass_leafs' : art < 0.41 ? 'flower_yellowA' : 'plant_bushSmall';
        return { model, scale: 2.6 + w(5) * 1.6 };
      },
    },
  ],
  orte: [
    {
      id: 'warme-platte',
      flaeche: [PLATTE.x - 6, PLATTE.z - 5, PLATTE.x + 6, PLATTE.z + 5],
      teile: [
        { model: 'stone_largeA', x: PLATTE.x, z: PLATTE.z, scale: [7, 2, 5], kern: [2.5, 0.45, 2.3] },
        { model: 'stone_smallFlatA', x: PLATTE.x - 4, z: PLATTE.z + 2, scale: 6 },
        { model: 'stone_smallFlatA', x: PLATTE.x + 3.5, z: PLATTE.z - 3, scale: 5 },
        { kit: 'fantasy-town-kit', model: 'stall-bench', x: PLATTE.x, z: PLATTE.z + 4.2, rotY: 90, scale: 1.6 },
      ],
    },
    {
      id: 'steinturm',
      flaeche: [TURM.x - 3, TURM.z - 3, TURM.x + 3, TURM.z + 3],
      teile: [
        { model: 'stone_largeB', x: TURM.x, z: TURM.z, scale: 3, kern: [1, 2.4, 1] },
        { model: 'stone_largeA', x: TURM.x, z: TURM.z, dy: 0.95, rotY: 90, scale: 2.2 },
        { model: 'stone_smallA', x: TURM.x, z: TURM.z, dy: 1.45, scale: 4 },
        { model: 'stone_smallA', x: TURM.x, z: TURM.z, dy: 1.9, rotY: 90, scale: 2.6 },
      ],
    },
  ],
  schilder: [namensSchild('sonnensteine', 'Sonnensteine', 'Eidechsen, Schildkröten und Nattern', -158, 138, 90)],
  wirkungen: [
    { id: 'sonne-e1', a: 'grillen', x: PLATTE.x, z: PLATTE.z, r: 45 },
    { id: 'sonne-e2', a: 'grillen', x: -285, z: 130, r: 40 },
    { id: 'sonne-e3', a: 'schmetterlinge', x: -205, z: 128, r: 9 },
    { id: 'sonne-e4', a: 'schmetterlinge', x: TURM.x + 5, z: TURM.z + 6, r: 7 },
  ],
  wesen: [],
};
