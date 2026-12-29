/*
 * Streuobstwiese (#2256): lockere Obstbaumreihen südöstlich der Stadt mit Bienen, Raupen und Hasen. Zwei Orte: der
 * Immenstand mit den Bienenkästen und der Vesperplatz mit Bank und Fass. Die Pakete haben keine Äpfel; die Bäume tragen
 * darum kein Obst.
 */
import { namensSchild, type Biom, type OrtTeil } from '../biome';

const IMMEN = { x: 186, z: 108 } as const;
const VESPER = { x: 140, z: 76 } as const;

const kaesten: OrtTeil[] = [-2.4, 0, 2.4].flatMap((dx) => [
  { kit: 'survival-kit', model: 'box', x: IMMEN.x + dx, z: IMMEN.z, dy: 0.25, scale: 2.4, kern: [0.5, 1.3, 0.5] },
  { model: 'log', x: IMMEN.x + dx, z: IMMEN.z, rotY: 90, scale: 2.4 },
]);

export const STREUOBSTWIESE: Biom = {
  landschaft: {
    id: 'streuobstwiese',
    name: 'Streuobstwiese',
    gebiet: { x0: 100, z0: 50, x1: 280, z1: 180 },
    rand: 60,
    farbe: [214, 232, 236],
    daemmerFarbe: [242, 178, 140], nachtFarbe: [40, 54, 104], sterne: 1, treibgut: '1.0, 0.85, 0.9', wetter: { regen: 0.15, winterSchnee: 0.15 }, wolkig: 1.3,
    hemi: 1.1,
    sonne: 1.1,
  },
  boden: { farbe: [150, 204, 88], staerke: 0.65 },
  schichten: [
    {
      // Lockere Reihen: eine Pflanzweite von 14 m, nur wenig versetzt.
      raster: 14,
      abstand: 2.6,
      gross: true,
      waehle: (w) => {
        if (w(4) > 0.8) return null;
        const art = w(5);
        const model = art < 0.4 ? 'tree_oak' : art < 0.7 ? 'tree_fat' : 'tree_plateau';
        return { model, scale: 4 + w(6) * 1.4, kern: [0.3, 3] };
      },
    },
    {
      raster: 4,
      abstand: 1.2,
      waehle: (w) => {
        const art = w(4);
        if (art > 0.34) return null;
        const model = art < 0.12 ? 'grass' : art < 0.18 ? 'grass_leafs' : art < 0.23 ? 'flower_yellowA' : art < 0.28 ? 'flower_redA' : art < 0.32 ? 'flower_purpleA' : 'plant_bushSmall';
        return { model, scale: 2.4 + w(5) * 1.2 };
      },
    },
  ],
  orte: [
    { id: 'immenstand', flaeche: [IMMEN.x - 4, IMMEN.z - 2, IMMEN.x + 4, IMMEN.z + 2], teile: kaesten },
    {
      id: 'vesperplatz',
      flaeche: [VESPER.x - 4, VESPER.z - 3, VESPER.x + 4, VESPER.z + 3],
      teile: [
        { kit: 'fantasy-town-kit', model: 'stall-bench', x: VESPER.x, z: VESPER.z, rotY: 90, scale: 1.6 },
        { kit: 'survival-kit', model: 'barrel', x: VESPER.x + 2.6, z: VESPER.z, scale: 3, kern: [0.45, 1.2, 0.45] },
        { kit: 'survival-kit', model: 'bucket', x: VESPER.x + 2.6, z: VESPER.z + 1.4, scale: 3 },
        { kit: 'survival-kit', model: 'box', x: VESPER.x - 2.8, z: VESPER.z + 0.5, scale: 2, kern: [0.4, 0.8, 0.4] },
      ],
    },
  ],
  schilder: [namensSchild('streuobstwiese', 'Streuobstwiese', 'Bienen, Raupen und Hasen', 104, 82, 270)],
  wirkungen: [
    { id: 'obst-e1', a: 'schmetterlinge', x: 150, z: 108, r: 8 },
    { id: 'obst-e2', a: 'schmetterlinge', x: 226, z: 138, r: 8 },
    { id: 'obst-e3', a: 'grillen', x: 220, z: 80, r: 40 },
    { id: 'obst-e4', a: 'voegel', x: 150, z: 140, r: 45 },
  ],
  wesen: [
    { id: 'obst-bienen', a: 'biene', x: IMMEN.x, z: IMMEN.z + 4, r: 6, n: 2 },
    { id: 'obst-raupen', a: 'raupe', x: 122, z: 128, r: 3, n: 2 },
    { id: 'obst-hasen', a: 'hase', x: 250, z: 70, r: 10, n: 2 },
  ],
};
