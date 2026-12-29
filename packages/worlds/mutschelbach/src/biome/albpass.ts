/*
 * Donautal (#2257, früher Albpass, daher die Kennung): Hier läuft die Alb sanft zur Donau aus, der Albweg führt über die
 * Brücke in die Savanne. Eine Hütte und ein Rastplatz mit Blick auf den Fluss. In der neuen Landschaft kommen Felder und
 * Auwald aus `uebergang.ts`; die früheren Bergwiesen und Felsen gibt es nur noch in der alten (`landschaft=alt`).
 */
import { namensSchild, type Biom } from '../biome';
import { NEUE_LANDSCHAFT } from '../geo/landschaft';
import { valueNoise } from '../rng';
import { ALB_SCHICHTEN, STEINMAENNCHEN, albhuette, kalkfels } from './albBauten';

/** Rastplatz mit Blick nach Süden auf die Donau. */
const RAST = { x: -172, z: NEUE_LANDSCHAFT ? 1654 : 1622 } as const;

export const ALBPASS: Biom = {
  land: 'albpass',
  landschaft: {
    id: 'albpass',
    name: 'Donautal',
    gebiet: { x0: -520, z0: 1490, x1: 140, z1: 1780 },
    rand: 80,
    farbe: [190, 208, 226],
    daemmerFarbe: [190, 180, 204], nachtFarbe: [52, 72, 120], sterne: 0.8, treibgut: '0.95, 0.97, 1.0', wetter: { regen: 0.12, nebel: 0.25, winterSchnee: 0.2 }, wolkig: 1.1,
    hemi: 1.05,
    sonne: 0.95,
    sicht: 1,
  },
  boden: { farbe: [142, 152, 118], staerke: NEUE_LANDSCHAFT ? 0 : 0.55 },
  schichten: NEUE_LANDSCHAFT ? [] : [
    {
      raster: 15,
      abstand: 2.4,
      gross: true,
      waehle: (w, x, z) => {
        if (valueNoise(2257, x, z, 60) < 0.42 || w(4) > 0.6) return null;
        const art = w(5);
        const model = art < 0.35 ? 'tree_pineRoundA' : art < 0.6 ? 'tree_pineTallA' : art < 0.72 ? 'tree_pineSmallA' : art < 0.9 ? 'rock_largeB' : 'rock_tallA';
        const scale = 3.6 + w(6) * 2.4;
        return { model, scale, kern: model.startsWith('rock') ? [0.3 * scale, 0.45 * scale] : [0.35, 4] };
      },
    },
    {
      raster: 8,
      abstand: 1.2,
      waehle: (w) => {
        const art = w(4);
        if (art > 0.3) return null;
        return { model: art < 0.1 ? 'grass_leafs' : art < 0.17 ? 'stone_smallFlatA' : art < 0.24 ? 'flower_purpleA' : 'rock_smallA', scale: 2.4 + w(5) * 1.6 };
      },
    },
    ...ALB_SCHICHTEN,
  ],
  orte: [
    {
      id: 'passrast',
      flaeche: [RAST.x - 5, RAST.z - 5, RAST.x + 5, RAST.z + 5],
      teile: [
        { kit: 'fantasy-town-kit', model: 'stall-bench', x: RAST.x, z: RAST.z, rotY: 90, scale: 1.6 },
        { model: 'rock_largeB', x: RAST.x + 3.6, z: RAST.z - 2.4, scale: 4, kern: [1.2, 1.6, 1.2] },
        { model: 'log_stack', x: RAST.x - 3.2, z: RAST.z - 2, scale: 3, kern: [0.8, 0.9, 1] },
      ],
    },
    albhuette(-222, 1503),
    ...(NEUE_LANDSCHAFT ? [] : [
    ...STEINMAENNCHEN,
    kalkfels('fels-west', -224, 1548, 6, 12),
    kalkfels('fels-ost', -174, 1542, 6, 11),
    kalkfels('fels-hang-west', -228, 1612, 7, 12),
    kalkfels('fels-hang-ost', -163, 1622, 6, 13),
    kalkfels('fels-tal-west', -224, 1668, 6, 9),
    kalkfels('fels-tal-ost', -156, 1694, 7, 11),
    ]),
  ],
  schilder: [
    namensSchild('albhuette', 'Albhütte', 'Rast über der Donau', -214, 1510, 90),
    namensSchild('albpass', 'Donautal', 'Jenseits des Flusses beginnt die Savanne', -191, 1496, 180),
    namensSchild('savanne-tal', 'Donau', 'Über die Brücke in die Savanne', -200 + 8, NEUE_LANDSCHAFT ? 1692 : 1660, 180),
  ],
  wirkungen: [{ id: 'pass-e1', a: 'voegel', x: -230, z: 1560, r: 45 }],
  wesen: [{ id: 'pass-bergvoegel', a: 'bergvogel', x: -110, z: 1660, r: 14, n: 2 }],
};
