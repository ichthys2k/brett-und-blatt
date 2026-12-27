/*
 * Achalm (#2256): der Burgberg als Landschaft der Vögel. Drei Horste an den Hängen (zwei mit Küken, über dem dritten
 * kreisen Bergvögel) und eine Gleitzone: Wer vom Berg springt und die Sprungtaste hält, segelt hinunter (vorhandene
 * Bewegung wie im Parcours, `gleitZone`). Der Kegel selbst bleibt unverändert.
 */
import type { WorldSensorSpec } from '@brett-und-blatt/physik3d/character';
import { namensSchild, type Biom, type Ort } from '../biome';
import { ACHALM, amBerg } from '../geografie';
import { ACHALM_KUPPE } from '../relief';
import { ACHALM_SCHICHTEN, gipfelrast, kalkfels, schaeferkarren, weinberg } from './albBauten';

const HORSTE = [
  { id: 'west', x: ACHALM.x - 50, z: ACHALM.z + 50 },
  { id: 'ost', x: ACHALM.x + 62, z: ACHALM.z + 50 },
  { id: 'nord', x: ACHALM.x + 66, z: ACHALM.z - 68 },
] as const;

/** Ein Horst: Ring aus Ästen mit einem Felsen dahinter. */
const horst = ({ id, x, z }: (typeof HORSTE)[number]): Ort => ({
  id: `horst-${id}`,
  flaeche: [x - 4, z - 4, x + 4, z + 4],
  teile: [
    ...Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return { model: 'log', x: x + Math.cos(a) * 1.6, z: z + Math.sin(a) * 1.6, rotY: i % 2 ? (90 as const) : (0 as const), scale: 2 };
    }),
    { model: 'rock_tallA', x: x + 2.8, z: z + 2.4, dy: -0.6, scale: 4, kern: [1.6, 3, 1.1] as const },
  ],
});

/** In dieser Zone wirkt die Sprungtaste in der Luft als Gleiten; sie beginnt über dem Tal, damit unten nichts anders ist. */
export const GLEIT_ZONE: WorldSensorSpec = {
  id: 'achalm-gleiten',
  kind: 'glide',
  position: [ACHALM.x, ACHALM_KUPPE / 2 + 24, ACHALM.z],
  half: [150, ACHALM_KUPPE / 2 + 12, 150],
};

export const ACHALM_BIOM: Biom = {
  landschaft: {
    id: 'achalm',
    name: 'Achalm',
    gebiet: { x0: ACHALM.x - 140, z0: ACHALM.z - 130, x1: ACHALM.x + 140, z1: ACHALM.z + 130 },
    rand: 80,
    farbe: [178, 212, 246],
    daemmerFarbe: [232, 168, 140], nachtFarbe: [22, 32, 84], sterne: 1.5, treibgut: '0.95, 0.97, 1.0', wetter: { regen: 0.1, winterSchnee: 0.2 }, wolkig: 0.8,
    hemi: 1.05,
    sonne: 1.15,
    sicht: 1.15,
  },
  boden: { farbe: [156, 170, 112], staerke: 0.45 },
  schichten: [
    {
      raster: 13,
      abstand: 2.4,
      gross: true,
      waehle: (w) => {
        if (w(4) > 0.45) return null;
        const art = w(5);
        const model = art < 0.4 ? 'rock_largeB' : art < 0.6 ? 'stone_tallA' : art < 0.85 ? 'tree_pineRoundA' : 'tree_pineSmallA';
        const scale = 3 + w(6) * 2;
        return { model, scale, kern: model === 'rock_largeB' ? [0.3 * scale, 0.4 * scale] : [0.35, 3] };
      },
    },
    {
      raster: 7,
      abstand: 1.2,
      waehle: (w) => {
        const art = w(4);
        if (art > 0.35) return null;
        return { model: art < 0.12 ? 'grass_leafs' : art < 0.2 ? 'plant_bushSmall' : art < 0.27 ? 'stone_smallFlatA' : 'flower_purpleA', scale: 2.4 + w(5) * 1.4 };
      },
    },
    ...ACHALM_SCHICHTEN,
  ],
  orte: [
    ...HORSTE.map(horst),
    weinberg(...amBerg(46, 72)),
    schaeferkarren(...amBerg(-80, -92)),
    gipfelrast(...amBerg(0, 28)),
    kalkfels('fels-suedwest', ...amBerg(-66, 70), 7, 9, 5),
    kalkfels('fels-ost', ...amBerg(84, -8), 7, 10, 5),
    kalkfels('fels-suedost', ...amBerg(82, 40), 6, 8, 5),
    kalkfels('fels-nord', ...amBerg(30, -80), 6, 9, 5),
    kalkfels('fels-nordwest', ...amBerg(-78, -30), 6, 8, 5),
    kalkfels('fels-sued', ...amBerg(2, 76), 5, 7, 5),
  ],
  schilder: [
    namensSchild('weinberg', 'Weinberg', 'Reben am Südhang', ...amBerg(24, 92), 0),
    namensSchild('achalm', 'Achalm', 'Horste und Bergvögel', ...amBerg(-40, -116), 250),
    { ...namensSchild('abflug', 'Abflug', 'Springen und Sprungtaste halten', ACHALM.x - 55, ACHALM.z - 15, 270), stil: '#4f7fc4' },
  ],
  wirkungen: [
    { id: 'achalm-e1', a: 'voegel', x: ACHALM.x - 40, z: ACHALM.z + 50, r: 45 },
    { id: 'achalm-e2', a: 'voegel', x: ACHALM.x + 66, z: ACHALM.z - 58, r: 45 },
  ],
  wesen: [
    { id: 'achalm-kueken-west', a: 'kueken', x: HORSTE[0].x, z: HORSTE[0].z, r: 1, n: 2 },
    { id: 'achalm-kueken-ost', a: 'kueken', x: HORSTE[1].x, z: HORSTE[1].z, r: 1, n: 2 },
    { id: 'achalm-bergvoegel', a: 'bergvogel', x: HORSTE[2].x, z: HORSTE[2].z, r: 16, n: 2 },
  ],
};
