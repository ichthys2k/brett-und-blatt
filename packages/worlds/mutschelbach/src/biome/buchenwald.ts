/*
 * Buchenwald (#2256): hoher Wald nordwestlich der Stadt mit Rehen, Füchsen und Wildschweinen. Zwei Orte: die alte Buche
 * mit Bank und die Köhlerlichtung.
 */
import { namensSchild, type Biom, type OrtTeil } from '../biome';
import { valueNoise } from '../rng';

const ALTE_BUCHE = { x: -232, z: -176 } as const;
const KOEHLER = { x: -318, z: -250 } as const;

const pilze: OrtTeil[] = Array.from({ length: 6 }, (_, i) => {
  const a = (i / 6) * Math.PI * 2;
  return { model: i % 2 ? 'mushroom_redGroup' : 'mushroom_tanGroup', x: ALTE_BUCHE.x + Math.cos(a) * 3, z: ALTE_BUCHE.z + Math.sin(a) * 3, scale: 2.6 };
});

export const BUCHENWALD: Biom = {
  landschaft: {
    id: 'buchenwald',
    name: 'Buchenwald',
    gebiet: { x0: -400, z0: -330, x1: -180, z1: -120 },
    rand: 70,
    farbe: [168, 196, 158],
    daemmerFarbe: [196, 170, 128], nachtFarbe: [26, 44, 44], sterne: 0.35, treibgut: '0.72, 0.5, 0.2', lichtbahnen: true, wetter: { regen: 0.2, nebel: 0.1, winterSchnee: 0.15 }, wolkig: 1,
    hemi: 0.82,
    sonne: 0.6,
    sicht: 0.4,
  },
  boden: { farbe: [132, 112, 68], staerke: 0.75 },
  schichten: [
    {
      raster: 10,
      abstand: 2.2,
      gross: true,
      waehle: (w, x, z) => {
        // Lichtungen: dort bleibt es hell und offen.
        if (valueNoise(4711, x, z, 45) > 0.72 || w(4) > 0.8) return null;
        const art = w(5);
        // Hohe, schlanke Kronen, damit man darunter durchsieht.
        const model = art < 0.55 ? 'tree_tall' : art < 0.88 ? 'tree_default' : 'tree_detailed';
        return { model, scale: (model === 'tree_detailed' ? 7 : 6) + w(6) * 2, kern: [0.35, 4] };
      },
    },
    {
      raster: 6,
      abstand: 1.2,
      waehle: (w) => {
        const art = w(4);
        if (art > 0.5) return null;
        const model =
          art < 0.14 ? 'plant_bushSmall' : art < 0.26 ? 'grass_leafs' : art < 0.34 ? 'plant_bush' : art < 0.4 ? 'mushroom_tanGroup' : art < 0.43 ? 'mushroom_redGroup' : art < 0.47 ? 'stump_old' : 'log';
        return { model, scale: 2.8 + w(5) * 1.4 };
      },
    },
  ],
  orte: [
    {
      id: 'alte-buche',
      flaeche: [ALTE_BUCHE.x - 4, ALTE_BUCHE.z - 4, ALTE_BUCHE.x + 6, ALTE_BUCHE.z + 4],
      teile: [
        { model: 'tree_default', x: ALTE_BUCHE.x, z: ALTE_BUCHE.z, scale: 12, kern: [0.9, 6, 0.9] },
        ...pilze,
        { kit: 'fantasy-town-kit', model: 'stall-bench', x: ALTE_BUCHE.x + 5, z: ALTE_BUCHE.z, scale: 1.6 },
      ],
    },
    {
      id: 'koehlerlichtung',
      flaeche: [KOEHLER.x - 7, KOEHLER.z - 6, KOEHLER.x + 7, KOEHLER.z + 6],
      teile: [
        { model: 'campfire_stones', x: KOEHLER.x, z: KOEHLER.z, scale: 4 },
        { model: 'campfire_logs', x: KOEHLER.x, z: KOEHLER.z, scale: 3.4 },
        { model: 'log_stack', x: KOEHLER.x - 4.5, z: KOEHLER.z - 1, scale: 4, kern: [1, 1.2, 1.4] },
        { model: 'log', x: KOEHLER.x + 2.6, z: KOEHLER.z + 1.5, scale: 3.6 },
        { model: 'log', x: KOEHLER.x - 0.5, z: KOEHLER.z + 3, rotY: 90, scale: 3.6 },
        { model: 'tent_smallClosed', x: KOEHLER.x + 4.5, z: KOEHLER.z - 3, scale: 4, kern: [1.1, 1.4, 1.1] },
        { model: 'stump_round', x: KOEHLER.x + 4, z: KOEHLER.z + 3.5, scale: 4 },
      ],
    },
  ],
  schilder: [namensSchild('buchenwald', 'Buchenwald', 'Rehe, Füchse und Wildschweine', -192, -138, 45)],
  wirkungen: [
    { id: 'buche-e1', a: 'voegel', x: -250, z: -200, r: 45 },
    { id: 'buche-e2', a: 'voegel', x: -340, z: -270, r: 45 },
    { id: 'buche-e3', a: 'blaetter', x: ALTE_BUCHE.x, z: ALTE_BUCHE.z, r: 12 },
    { id: 'buche-e4', a: 'blaetter', x: -300, z: -190, r: 18 },
  ],
  wesen: [
    { id: 'buche-rehe', a: 'reh', x: -262, z: -200, r: 12, n: 2 },
    { id: 'buche-fuchs', a: 'fuchs', x: -225, z: -285, r: 10, n: 1 },
    { id: 'buche-wildschweine', a: 'wildschwein', x: -345, z: -180, r: 10, n: 2 },
  ],
};
