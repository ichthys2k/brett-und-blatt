/*
 * Albhöhlen (#2258): eine kleine Tropfsteinhöhle mit vier Plätzen – Eingangshalle, Fledermausdom, Kristallgrotte und
 * Höhlensee. Fledermäuse ziehen ihre Runden, Höhlenkrebse sitzen am See, Kristalle, Leuchtpilze und Glühwürmchen
 * leuchten im Dunkeln. Reine Daten.
 */
import { namensSchild } from '../biome';
import { begehbar, drehung, sammler, wandzellen, wurf, ZELLE, type Flaeche } from './bauen';
import { torTeile, torWand } from './torTeile';
import type { Bahn, Kleinding, Nebenwelt } from './typen';

const MITTE = [3600, 0] as const;
const DECKE = 9;
/** Rücktor und Ankunft (relativ zur Mitte): Die Kamera soll dazwischen Platz haben. */
const AUSGANG_Z = 25;
const ANKUNFT_Z = 18;
const [MX, MZ] = MITTE;

const HALLE = { x: 0, z: 16, r: 11 };
const DOM = { x: -3, z: -9, r: 16 };
const GROTTE = { x: 24, z: -22, r: 11 };
const SEE = { x: -27, z: -24, r: 12 };
const FLAECHEN: readonly Flaeche[] = [
  HALLE,
  DOM,
  GROTTE,
  SEE,
  { von: [HALLE.x, HALLE.z], nach: [DOM.x, DOM.z], r: 4.5 },
  { von: [DOM.x, DOM.z], nach: [GROTTE.x, GROTTE.z], r: 4 },
  { von: [DOM.x, DOM.z], nach: [SEE.x, SEE.z], r: 4 },
];

const FELS = [
  [138, 122, 108],
  [120, 110, 106],
  [154, 136, 116],
] as const;

export function baueHoehlen(): Nebenwelt {
  const { teile, blocker, teil, block } = sammler('hoehle', MITTE);
  const seed = 2258;

  wandzellen(FLAECHEN, 48).forEach(([x, z], i) => {
    const h = DECKE - 1.6 + wurf(seed, i) * 2.4;
    teil({ model: 'cliff_block_rock', x, z, dy: -0.4, rotY: drehung(seed, i), scale: [ZELLE * 1.12, h, ZELLE * 1.12], farbe: FELS[Math.floor(wurf(seed, i, 1) * FELS.length)]!, kern: [ZELLE / 2, DECKE, ZELLE / 2] });
  });

  // Das Tor zurück, wie draußen.
  torTeile('hoehlen', [0, AUSGANG_Z, 180]).forEach(teil);
  const wand = torWand([0, AUSGANG_Z, 180]);
  block(wand.x, wand.z, wand.halbX, wand.hoch, wand.halbZ);

  // Tropfsteine vom Boden: fest, abseits der Wege zwischen den Plätzen.
  const staender: readonly (readonly [number, number, number])[] = [
    [-7, 19, 2.6], [7, 12, 3.4], [-14, -3, 4.2], [9, -13, 3], [-8, -20, 3.6], [29, -17, 2.8], [19, -28, 4], [-34, -19, 3.2], [-22, -32, 2.4],
  ];
  staender.forEach(([x, z, s], i) => teil({ model: i % 2 ? 'rock_tallC' : 'rock_tallA', x, z, dy: -0.1, rotY: drehung(seed, i), scale: [s * 0.7, s, s * 0.7], farbe: [128, 114, 100], kern: [s * 0.16, s * 0.72, s * 0.16] }));
  // Geröll ohne Kollision.
  for (let i = 0; i < 46; i += 1) {
    const x = -42 + wurf(seed, i, 2) * 80;
    const z = -38 + wurf(seed, i, 3) * 66;
    if (!begehbar(FLAECHEN, x, z) || Math.abs(x) < 3) continue;
    teil({ model: i % 3 ? 'stone_smallFlatA' : 'rock_smallA', x, z, dy: -0.05, rotY: drehung(seed, i), scale: 1.6 + wurf(seed, i, 4) * 2, farbe: [110, 98, 90] });
  }

  const zapfen: Kleinding[] = [];
  for (let i = 0; zapfen.length < 90 && i < 600; i += 1) {
    const x = -42 + wurf(seed, i, 5) * 80;
    const z = -38 + wurf(seed, i, 6) * 66;
    if (begehbar(FLAECHEN, x, z)) zapfen.push({ x: MX + x, y: DECKE, z: MZ + z, s: 0.5 + wurf(seed, i, 7) * 1.6, farbe: i % 2 ? '#7d6f66' : '#978574' });
  }

  const kristalle: Kleinding[] = [];
  const nest = (x: number, z: number, n: number, s: number, farbe: string, k: number) => {
    for (let i = 0; i < n; i += 1) kristalle.push({ x: MX + x + (wurf(seed + k, i, 8) - 0.5) * 2.2, y: 0.2 + wurf(seed + k, i, 9) * 0.5, z: MZ + z + (wurf(seed + k, i, 10) - 0.5) * 2.2, s: s * (0.5 + wurf(seed + k, i, 11)), farbe });
  };
  // Kristallgrotte: violett und blau.
  nest(24, -30, 9, 1.4, '#c98bff', 1);
  nest(32, -23, 7, 1.1, '#7fd4ff', 2);
  nest(17, -29, 6, 1, '#ff9ee0', 3);
  nest(31, -30, 5, 0.9, '#c98bff', 4);
  nest(24, -22, 5, 1.8, '#9fb8ff', 5);
  // Einzelne Wegmarken in den Gängen und Hallen.
  nest(-8, 16, 3, 0.7, '#7fd4ff', 6);
  nest(9, 19, 3, 0.7, '#c98bff', 7);
  nest(-17, -12, 4, 0.8, '#7fffd4', 8);
  nest(10, -5, 3, 0.7, '#c98bff', 9);

  const glimmen: Kleinding[] = [];
  const pilze: readonly (readonly [number, number, number])[] = [[-37, -28, 6], [-19, -30, 5], [-30, -14, 7], [-15, -18, 4], [10, -20, 5], [-9, 6, 3], [6, 23, 4], [-18, -5, 4]];
  pilze.forEach(([x, z, n], k) => {
    for (let i = 0; i < n; i += 1) glimmen.push({ x: MX + x + (wurf(seed + k, i, 12) - 0.5) * 2.5, y: 0, z: MZ + z + (wurf(seed + k, i, 13) - 0.5) * 2.5, s: 0.5 + wurf(seed + k, i, 14), farbe: k % 3 === 0 ? '#8affc1' : k % 3 === 1 ? '#6fe8ff' : '#d6ff7a' });
  });

  const fledermaeuse: Bahn[] = Array.from({ length: 26 }, (_, i) => {
    const imDom = i < 18;
    const [x, z] = imDom ? [DOM.x, DOM.z] : i < 22 ? [HALLE.x, HALLE.z - 2] : [GROTTE.x, GROTTE.z];
    return { x: MX + x + (wurf(seed, i, 15) - 0.5) * 6, y: 4.2 + wurf(seed, i, 16) * 2.8, z: MZ + z + (wurf(seed, i, 17) - 0.5) * 6, r: 2 + wurf(seed, i, 18) * (imDom ? 9 : 5), tempo: (i % 2 ? 1 : -1) * (0.08 + wurf(seed, i, 19) * 0.12), phase: wurf(seed, i, 20) };
  });

  const ort = (id: string, name: string, f: { x: number; z: number; r: number }) => ({ id, name, x: MX + f.x, z: MZ + f.z, r: f.r });
  return {
    id: 'hoehlen',
    name: 'Albhöhlen',
    mitte: MITTE,
    halb: 48,
    ankunft: [MX, MZ + ANKUNFT_Z, 0],
    ausgang: [MX, MZ + AUSGANG_Z],
    decke: DECKE,
    landschaft: { id: 'albhoehlen', name: 'Albhöhlen', gebiet: { x0: MX - 60, z0: MZ - 60, x1: MX + 60, z1: MZ + 60 }, rand: 0, farbe: [20, 18, 30], hemi: 1.05, sonne: 0.4, sicht: 0.22 },
    boden: '#6a5a4e',
    teile,
    blocker,
    wirkungen: [
      { id: 'hoehle-g1', a: 'gluehwuermchen', p: [MX + SEE.x, 0, MZ + SEE.z], r: 9 },
      { id: 'hoehle-g2', a: 'gluehwuermchen', p: [MX + DOM.x, 0.5, MZ + DOM.z], r: 12 },
      { id: 'hoehle-l1', a: 'licht', p: [MX, 0, MZ + 24], r: 4 },
      { id: 'hoehle-l2', a: 'licht', p: [MX + GROTTE.x, 0, MZ + GROTTE.z], r: 5 },
    ],
    wesen: [{ id: 'hoehle-krebse', a: 'hoehlenkrebs', p: [MX + SEE.x + 2, 0, MZ + SEE.z + 4], r: 6, n: 4 }],
    schilder: [
      { ...namensSchild('hoehle-dom', 'Fledermausdom', 'Leise sein, sie fliegen!', MX + 8, MZ + 2, 0), stil: '#9fb8ff', breite: 3, hoehe: 0.9 },
      { ...namensSchild('hoehle-grotte', 'Kristallgrotte', 'Nur schauen', MX + 17, MZ - 14, 315), stil: '#c98bff', breite: 3, hoehe: 0.9 },
      { ...namensSchild('hoehle-see', 'Höhlensee', 'Hier wohnen die Krebse', MX - 17, MZ - 15, 45), stil: '#6fe8ff', breite: 3, hoehe: 0.9 },
    ],
    orte: [ort('halle', 'Eingangshalle', HALLE), ort('dom', 'Fledermausdom', DOM), ort('grotte', 'Kristallgrotte', GROTTE), ort('see', 'Höhlensee', SEE)],
    wasser: [{ x: MX + SEE.x - 2, z: MZ + SEE.z - 2, r: 7.5, farbe: '#2fb5b0' }],
    kristalle,
    glimmen,
    zapfen,
    tropfen: [],
    fledermaeuse,
    kaefer: [],
    libellen: [],
    lichter: [
      { x: MX + GROTTE.x, y: 3.5, z: MZ + GROTTE.z - 2, farbe: '#b070ff', weite: 26, stark: 90 },
      { x: MX + SEE.x, y: 3, z: MZ + SEE.z, farbe: '#40d8c8', weite: 24, stark: 70 },
    ],
  };
}
