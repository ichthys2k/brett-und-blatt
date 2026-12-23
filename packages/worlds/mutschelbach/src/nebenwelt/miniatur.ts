/*
 * Miniaturwelt (#2258): Nach dem Schrumpftor ist man so klein wie ein Käfer. Gras ragt wie ein Wald, Blumen wie Türme,
 * Kiesel wie Felsen. Vier Plätze: Schrumpfwiese am Tor, Pilzwald, Tautropfenteich und Kieselberg; dazu Ameisenstraße,
 * Marienkäfer, Libellen, Riesenbienen und -raupen. Reine Daten.
 */
import { namensSchild } from '../biome';
import { drehung, sammler, wandzellen, wurf, type Flaeche } from './bauen';
import { torTeile, torWand } from './torTeile';
import type { Bahn, Kleinding, Nebenwelt } from './typen';

const MITTE = [3600, 600] as const;
const [MX, MZ] = MITTE;
const RADIUS = 36;
const AUSGANG_Z = 31;
const ANKUNFT_Z = 23;
const FLAECHEN: readonly Flaeche[] = [{ x: 0, z: 0, r: RADIUS }];

const WIESE = { x: 0, z: 24, r: 10 };
const PILZE = { x: -20, z: -4, r: 12 };
const TEICH = { x: 17, z: -14, r: 11 };
const BERG = { x: -2, z: -23, r: 9 };
/** Ameisenhügel neben der Ameisenstraße: führt in das Spiel „Ameisenbau“ (#2259). */
const HUEGEL = { x: 18, z: 1, r: 5 };

export function baueMiniatur(): Nebenwelt {
  const { teile, blocker, teil, block } = sammler('mini', MITTE);
  const seed = 2259;

  // Das Tor zurück, wie draußen.
  torTeile('miniatur', [0, AUSGANG_Z, 180]).forEach(teil);
  const wand = torWand([0, AUSGANG_Z, 180]);
  block(wand.x, wand.z, wand.halbX, wand.hoch, wand.halbZ);

  // Der Rand: dichtes Riesengras über unsichtbaren Wänden.
  wandzellen(FLAECHEN, RADIUS + 6).forEach(([x, z], i) => {
    block(x, z, 1.5, 8);
    if (i % 2 === 0) teil({ model: 'grass_large', x: x * 1.08, z: z * 1.08, dy: -0.5, rotY: drehung(seed, i), scale: [20, 24 + wurf(seed, i) * 22, 20], farbe: i % 4 === 0 ? [96, 150, 62] : [120, 176, 70] });
  });
  const frei = (x: number, z: number, abstand: number) =>
    Math.hypot(x, z) < RADIUS - 3 &&
    [WIESE, PILZE, TEICH, BERG].every((p) => Math.hypot(x - p.x, z - p.z) > abstand) &&
    !(Math.abs(x) < 4 && z > -12);
  // Grasbüschel dazwischen: man geht hindurch.
  for (let i = 0, n = 0; n < 46 && i < 500; i += 1) {
    const x = (wurf(seed, i, 1) - 0.5) * 2 * RADIUS;
    const z = (wurf(seed, i, 2) - 0.5) * 2 * RADIUS;
    if (!frei(x, z, 7)) continue;
    n += 1;
    teil({ model: i % 3 ? 'grass' : 'grass_large', x, z, dy: -0.4, rotY: drehung(seed, i), scale: [9, 11 + wurf(seed, i, 3) * 14, 9], farbe: i % 2 ? [134, 186, 74] : [112, 168, 66] });
  }
  // Blumen wie Türme: nur der Stängel ist fest.
  const blumen: readonly (readonly [string, number, number, number])[] = [
    ['flower_redA', -9, 16, 24], ['flower_yellowB', 11, 17, 30], ['flower_purpleA', 16, 6, 30], ['flower_redB', -15, 22, 28],
    ['flower_yellowA', 27, 6, 34], ['flower_purpleC', -29, 13, 34], ['flower_redA', 29, -3, 26], ['flower_yellowB', 8, -3, 34],
    ['flower_purpleA', -10, -24, 28], ['flower_redB', 11, -27, 24],
  ];
  blumen.forEach(([model, x, z, s], i) => teil({ model, x, z, dy: -0.3, rotY: drehung(seed, i), scale: s, kern: [0.35, 3, 0.35] }));
  // Kiesel wie Felsen.
  const kiesel: readonly (readonly [number, number, number])[] = [[-6, 27, 4], [7, 28, 6], [-12, 8, 7], [10, 8, 4.5], [24, 16, 8], [-25, -18, 7], [28, -20, 6], [6, -10, 4]];
  kiesel.forEach(([x, z, s], i) => teil({ model: 'rock_smallA', x, z, dy: -0.2, rotY: drehung(seed, i), scale: s, farbe: i % 2 ? [190, 182, 170] : [166, 160, 154], kern: [s * 0.15, s * 0.14, s * 0.15] }));
  // Ein umgefallener Zweig zum Darüberklettern.
  teil({ model: 'log', x: -16, z: 14, dy: -0.2, rotY: 90, scale: 11 });
  block(-16, 14, 3.9, 1.1, 1.1);

  // Pilzwald.
  const pilze: readonly (readonly [number, number, number])[] = [[-24, -8, 34], [-17, -9, 24], [-27, 1, 26], [-15, 2, 18], [-21, -14, 20], [-31, -6, 22]];
  pilze.forEach(([x, z, s], i) => teil({ model: i % 3 === 2 ? 'mushroom_tanGroup' : 'mushroom_red', x, z, dy: -0.4, rotY: drehung(seed, i), scale: s, kern: [s * 0.035, s * 0.09, s * 0.035] }));
  // Kieselberg: Stufen zu 0,9 m, mit einem Sprung zu schaffen.
  const stufen: readonly (readonly [number, number, number])[] = [[0, -26, 3.6], [-5, -24.5, 2.7], [-6.6, -20.5, 1.8], [-3, -18.5, 0.9]];
  stufen.forEach(([x, z, hoch], i) => teil({ model: 'rock_largeA', x, z, dy: 0, rotY: 0, scale: [4.6, hoch / 0.21, 3.6], farbe: i % 2 ? [176, 168, 158] : [154, 148, 144], kern: [1.6, hoch, 1.6] }));
  // Ameisenhügel: Erdstufen, oben das dunkle Loch.
  const erde: readonly (readonly [number, number, number, number, readonly [number, number, number]])[] = [
    [0, 0, 7.4, 1.1, [150, 108, 70]], [0.3, -0.2, 5.2, 2.1, [164, 120, 78]], [0.1, 0, 3.2, 3, [178, 132, 86]], [0.1, 0, 1.4, 3.12, [52, 36, 26]],
  ];
  erde.forEach(([x, z, breit, hoch, farbe], i) => teil({ model: 'rock_largeA', x: HUEGEL.x + x, z: HUEGEL.z + z, dy: -0.05, rotY: drehung(seed, i + 40), scale: [breit, hoch / 0.21, breit], farbe: [...farbe], ...(i === 0 ? { kern: [2.4, 1.1, 2.4] as const } : i === 1 ? { kern: [1.6, 2.1, 1.6] as const } : {}) }));
  // Seerosenblatt am Teich.
  for (const [x, z, s] of [[14, -12, 17], [21, -17, 13]] as const) teil({ model: 'lily_large', x, z, dy: -0.04 * s, scale: s });

  const tropfen: Kleinding[] = [[12, -19, 0.5, 0.9], [23, -9, 0.4, 0.6], [14, -13, 0.45, 0.45], [-9, 16, 4.6, 0.55], [8, -3, 6.2, 0.7], [-24, -8, 5.3, 0.6], [20, -18, 0.3, 0.5], [4, 20, 0.35, 0.4]]
    .map(([x, z, y, s]) => ({ x: MX + x!, y: y!, z: MZ + z!, s: s!, farbe: '#cdefff' }));

  const kaefer: Bahn[] = [
    { x: MX - 5, y: 0, z: MZ + 14, r: 3, tempo: 0.03, phase: 0 },
    { x: MX + 7, y: 0, z: MZ + 3, r: 4, tempo: -0.022, phase: 0.3 },
    { x: MX - 22, y: 0, z: MZ - 3, r: 6, tempo: 0.016, phase: 0.6 },
    { x: MX + 4, y: 0, z: MZ - 14, r: 2.5, tempo: -0.04, phase: 0.1 },
    { x: MX + 20, y: 0, z: MZ + 11, r: 3.5, tempo: 0.025, phase: 0.8 },
  ];
  const libellen: Bahn[] = [
    { x: MX + TEICH.x, y: 2.4, z: MZ + TEICH.z, r: 6, tempo: 0.11, phase: 0 },
    { x: MX + TEICH.x - 2, y: 3.6, z: MZ + TEICH.z + 1, r: 4, tempo: -0.15, phase: 0.5 },
    { x: MX + 2, y: 5.5, z: MZ + 2, r: 13, tempo: 0.05, phase: 0.2 },
  ];

  const ort = (id: string, name: string, f: { x: number; z: number; r: number }) => ({ id, name, x: MX + f.x, z: MZ + f.z, r: f.r });
  return {
    id: 'miniatur',
    name: 'Miniaturwelt',
    mitte: MITTE,
    halb: 45,
    ankunft: [MX, MZ + ANKUNFT_Z, 0],
    ausgang: [MX, MZ + AUSGANG_Z],
    landschaft: { id: 'miniaturwelt', name: 'Miniaturwelt', gebiet: { x0: MX - 60, z0: MZ - 60, x1: MX + 60, z1: MZ + 60 }, rand: 0, farbe: [206, 232, 170], hemi: 1.15, sonne: 1.1, sicht: 0.3 },
    boden: '#77a84a',
    teile,
    blocker,
    wirkungen: [
      { id: 'mini-s1', a: 'schmetterlinge', p: [MX + 11, 3, MZ + 17], r: 6 },
      { id: 'mini-s2', a: 'schmetterlinge', p: [MX - 9, 2, MZ - 16], r: 8 },
      { id: 'mini-l1', a: 'licht', p: [MX, 0, MZ + 30], r: 4 },
    ],
    wesen: [
      { id: 'mini-bienen', a: 'riesenbiene', p: [MX + 14, 0, MZ + 10], r: 9, n: 2 },
      { id: 'mini-raupen', a: 'riesenraupe', p: [MX - 8, 0, MZ - 8], r: 6, n: 2 },
    ],
    schilder: [
      namensSchild('mini-pilze', 'Pilzwald', 'Dächer aus Pilzen', MX - 10, MZ - 1, 90),
      namensSchild('mini-teich', 'Tautropfenteich', 'Ein Tropfen ist ein See', MX + 8, MZ - 9, 315),
      namensSchild('mini-berg', 'Kieselberg', 'Hinaufspringen', MX + 5, MZ - 19, 0),
      namensSchild('mini-ameisen', 'Ameisenhügel', 'Hineinschauen', MX + 14.8, MZ - 4.2, 270),
    ],
    orte: [ort('wiese', 'Schrumpfwiese', WIESE), ort('pilze', 'Pilzwald', PILZE), ort('teich', 'Tautropfenteich', TEICH), ort('berg', 'Kieselberg', BERG), ort('ameisen', 'Ameisenhügel', HUEGEL)],
    spiel: {
      id: 'ameisenbau',
      x: MX + HUEGEL.x,
      z: MZ + HUEGEL.z,
      r: 5.5,
      ankunft: [MX + 13.5, MZ + 1],
      titel: 'Ameisenhügel',
      text: 'Ein eigenes Spiel im Bau: Gänge graben, Futter sammeln, das Volk wachsen lassen. Es ist ein Prototyp und noch nicht fertig.',
      knopf: 'Hineinkrabbeln',
    },
    wasser: [{ x: MX + TEICH.x, z: MZ + TEICH.z, r: 8.5, farbe: '#7cc8ea' }],
    kristalle: [],
    glimmen: [],
    zapfen: [],
    tropfen,
    fledermaeuse: [],
    kaefer,
    libellen,
    ameisen: { weg: [[-4, 21], [-10, 12], [-6, 2], [4, 0], [13, 3], [12, 14], [5, 20]].map(([x, z]) => [MX + x!, MZ + z!] as const), zahl: 28 },
    lichter: [],
  };
}
