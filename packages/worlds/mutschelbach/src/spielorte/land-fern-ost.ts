/* Ferne Länder in den Bergen: Teehaus, Pagode, Nebelschlucht, Wolkenstadt. */
import { haengeTeile } from '../bambus';
import { BAMBUSBERGE } from '../biome/bambusberge';
import { landOrt } from './land';
import { biomKopie, bunt, dach, imPlatz, natur, platte, quader, saeule, type Farbe } from './land-fern-teile';
import { NATUR, TOWN, teil, type Bauwerk, type OrtTeil, type SpielOrt } from './teile';

const FELS: Farbe = [128, 140, 134];
const FELS_DUNKEL: Farbe = [100, 112, 112];
const BAMBUS: Farbe = [142, 184, 84];
const KIEFER: Farbe = [62, 118, 80];
const ROT: Farbe = [164, 56, 46];
const ZIEGEL: Farbe = [62, 78, 86];
const WEISS: Farbe = [232, 226, 208];
const GOLD: Farbe = [232, 190, 70];
const KIES: Farbe = [216, 210, 192];
const INKA: Farbe = [164, 156, 138];
const INKA_DUNKEL: Farbe = [136, 128, 112];
const GRAS: Farbe = [110, 160, 76];
const WASSER: Farbe = [170, 220, 240];

/** Felsnadel: drei Steine übereinander. */
const nadel = (name: string, x: number, z: number, h: number): Bauwerk => ({
  name,
  teile: [
    natur('rock_tallC', x, z, [h * 0.9, h, h * 0.9], 0, FELS, -0.5, true),
    natur('rock_tallC', x + 1.4, z + 0.8, [h * 0.6, h * 0.62, h * 0.6], 90, FELS_DUNKEL, -0.4),
    natur('rock_largeA', x - 1, z + 1.4, [h * 0.35, h * 0.5, h * 0.3], 180, FELS_DUNKEL),
    natur('tree_pineSmallA', x, z, 3, 0, KIEFER, h * 0.72),
  ],
});

const bambushain = (i: number, x: number, z: number): Bauwerk => ({
  name: `bambus-${i}`,
  teile: [[0, 0], [1.1, 0.5], [-0.9, 0.9], [0.4, -1.1], [-1.2, -0.6]].map(([dx, dz], k) => natur(k % 2 ? 'crops_bambooStageA' : 'crops_bambooStageB', x + dx!, z + dz!, [5, 6 + ((i + k) % 3) * 1.4, 5], k * 90, BAMBUS)),
});

const steinlaterne = (i: number, x: number, z: number): Bauwerk => ({ name: `laterne-${i}`, teile: [saeule(INKA, x, 0, z, 0.5, 1.2, true), quader(INKA, x, 1.2, z, 0.9, 0.2, 0.9), quader([250, 214, 130], x, 1.4, z, 0.6, 0.5, 0.6), dach(INKA_DUNKEL, x, 1.9, z, 1.3, 0.6)] });

const STREU_BERG = (saat: number) => [{ modelle: ['nature-kit/crops_bambooStageB', 'nature-kit/tree_pineTallA', 'nature-kit/rock_tallC'], anzahl: 60, groesse: [6, 10] as [number, number], saat, ring: [36, 62] as [number, number] }];
const HIMMEL_BERG = { oben: '#8fb8cc', horizont: '#dfe8e4' };

const teehaus = (): SpielOrt =>
  landOrt({
    id: 'teehaus',
    name: 'Gartentisch am Teehaus',
    text: 'Neben dem Steingarten setzt man in Ruhe Stein um Stein.',
    tisch: [0, 14],
    spiele: [
      { id: 'go', knopf: 'Go spielen' },
      { id: 'gomoku', knopf: 'Gomoku spielen' },
    ],
    schmuck: [
      [NATUR, 'pot_large', -3.8, -2.4, 2.4, 0, true],
      [NATUR, 'stone_largeA', -5, 1, 1.8, 0, true],
      [NATUR, 'stone_tallA', -4.8, 3.2, 1.2, 0, true],
      [NATUR, 'stone_smallA', 4.4, -2.6, 3],
      [NATUR, 'crops_bambooStageB', 5, 0, 3],
      [NATUR, 'crops_bambooStageA', 5.6, 1.4, 3],
      [TOWN, 'lantern', 3.8, 3.4, 2.2, 0, true],
    ],
    bauten: () => [
      biomKopie('teehaus', BAMBUSBERGE, 'teehaus'),
      // Steingarten: geharkter Kies mit drei Steingruppen.
      {
        name: 'steingarten',
        teile: [
          platte(KIES, -15, 0, 4, 9, 11),
          ...[0, 1, 2, 3, 4].map((i) => platte(WEISS, -15, 0.15, -0.4 + i * 2.2, 8.4, 0.35, 0.05)),
          natur('rock_tallC', -17, 2, 4, 0, FELS_DUNKEL, 0.1),
          natur('stone_largeA', -14, 6, 2.6, 90, FELS, 0.1),
          natur('rock_smallA', -12.4, 1, 4, 0, FELS_DUNKEL, 0.1),
        ],
      },
      steinlaterne(0, -9, -3),
      steinlaterne(1, 9, -3),
      ...([[-14, -10], [-9, -14], [10, -12], [15, -7], [16, 4], [-20, -4], [20, -16], [0, -16], [-18, -18], [17, 13], [-6, -20], [7, -21]] as const).map(([x, z], i) => bambushain(i, x, z)),
      nadel('berg-west', -22, -23, 14),
      nadel('berg-mitte', 2, -25, 19),
      nadel('berg-ost', 22, -24, 16),
    ],
    boden: '#86a45e',
    himmel: HIMMEL_BERG,
    streu: STREU_BERG(61),
  });

function pagodeTurm(x: number, z: number): Bauwerk {
  const teile: OrtTeil[] = [quader(INKA, x, 0, z, 13, 1.2, 13, true), quader(INKA, x, 0, z + 7, 4, 0.6, 1.2)];
  let y = 1.2;
  for (let i = 0; i < 5; i += 1) {
    const b = 7.6 - i * 1.15;
    teile.push(quader(WEISS, x, y, z, b, 2.6, b, i === 0), quader([70, 40, 30], x, y + 0.2, z + b / 2 + 0.02, b * 0.25, 1.6, 0.1));
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) teile.push(saeule(ROT, x + (dx * b) / 2, y, z + (dz * b) / 2, 0.45, 2.6));
    teile.push(quader(ROT, x, y + 2.6, z, b + 1.4, 0.25, b + 1.4), dach(ZIEGEL, x, y + 2.75, z, b + 4, 1.7));
    y += 3.6;
  }
  teile.push(saeule(GOLD, x, y, z, 0.5, 4), ...[1, 2, 3].map((k) => quader(GOLD, x, y + k, z, 1.6 - k * 0.3, 0.25, 1.6 - k * 0.3)));
  return { name: 'pagode', teile };
}

/** Sechszackiger Stern aus farbigen Pflastersteinen, wie das Brett der Sternhalma. */
function sternpflaster(x: number, z: number): Bauwerk {
  const farben: readonly Farbe[] = [ROT, GOLD, [70, 130, 90], [70, 100, 160], WEISS, [60, 56, 60]];
  const teile: OrtTeil[] = [];
  const s = 1.3;
  // Punkte des Sterns im Dreiecksgitter.
  for (let r = -8; r <= 8; r += 1) {
    for (let q = -8; q <= 8; q += 1) {
      const a = q;
      const b = r;
      const c = -q - r;
      const oben = a >= -4 && b >= -4 && c >= -4;
      const unten = a <= 4 && b <= 4 && c <= 4;
      if (!oben && !unten) continue;
      if (oben && unten) {
        if ((a - b) % 2 !== 0) continue;
        teile.push(platte(INKA, x + (q + r / 2) * s, 0, z + r * s * 0.866, 0.9, 0.9));
      } else {
        const ecke = [a > 4, a < -4, b > 4, b < -4, c > 4, c < -4].indexOf(true);
        teile.push(platte(farben[ecke]!, x + (q + r / 2) * s, 0, z + r * s * 0.866, 0.9, 0.9, 0.18));
      }
    }
  }
  return { name: 'sternpflaster', teile };
}

const pagode = (): SpielOrt =>
  landOrt({
    id: 'pagode',
    name: 'Sterntisch an der Pagode',
    text: 'Im Hof liegt ein Stern im Pflaster, darüber ragt die Pagode.',
    tisch: [0, 18],
    spiele: [{ id: 'chinese-checkers', knopf: 'Sternhalma spielen' }],
    schmuck: [
      [TOWN, 'lantern', -3.8, -2.4, 2.4, 0, true],
      [TOWN, 'lantern', 3.8, -2.4, 2.4, 0, true],
      [NATUR, 'pot_large', -5, 0.4, 2.4, 0, true],
      [NATUR, 'pot_large', 5, 0.4, 2.4, 0, true],
      [NATUR, 'flower_redA', -5, 2.6, 3],
      [NATUR, 'flower_purpleA', 5, 2.6, 3],
      [NATUR, 'plant_bushSmall', -5.4, -3, 3],
      [NATUR, 'plant_bushSmall', 5.4, -3, 3],
    ],
    bauten: () => [
      pagodeTurm(0, -22),
      sternpflaster(0, -2),
      // Hofmauer mit Ziegelkrone an beiden Seiten.
      ...([-1, 1] as const).map((s): Bauwerk => ({ name: `hofmauer-${s}`, teile: Array.from({ length: 8 }, (_, i) => [quader(WEISS, s * 17, 0, -18 + i * 3.4, 0.9, 2.2, 3.4, true), quader(ZIEGEL, s * 17, 2.2, -18 + i * 3.4, 1.5, 0.45, 3.5)]).flat() })),
      steinlaterne(0, -11, -12),
      steinlaterne(1, 11, -12),
      steinlaterne(2, -11, 8),
      steinlaterne(3, 11, 8),
      ...([[-24, -14], [24, -12], [-26, 4], [26, 8], [-14, -30], [15, -30]] as const).map(([x, z], i) => bambushain(i, x, z)),
      nadel('berg-west', -27, -27, 13),
      nadel('berg-ost', 27, -27, 15),
    ],
    boden: '#b3a98c',
    himmel: HIMMEL_BERG,
    streu: STREU_BERG(63),
  });

/** Felswand aus gestaffelten Nadeln als Ufer der Schlucht. */
const wand = (name: string, x: number, z: number, h: number): Bauwerk => ({
  name,
  teile: [
    natur('cliff_block_stone', x, z, [6, h, 6], 0, FELS_DUNKEL, -0.3, true),
    natur('rock_tallC', x - 2, z - 1, [h * 0.7, h * 1.4, h * 0.7], 0, FELS),
    natur('rock_tallC', x + 2, z + 1, [h * 0.6, h * 1.15, h * 0.6], 90, FELS),
    natur('tree_pineSmallA', x + 1, z + 1.6, 3.4, 0, KIEFER, h - 0.4),
    natur('tree_pineSmallA', x - 1.6, z + 2, 2.6, 0, KIEFER, h - 0.4),
    natur('hanging_moss', x, z - 0.4, [10, h * 1.6, 7], 0, KIEFER, h * 0.25),
  ],
});

/** Hängebrücke zwischen den Wänden: In der Welt hängt die echte gleich westlich über der Schlucht. */
function haengebruecke(x: number, z: number, y: number): Bauwerk {
  const teile = haengeTeile([{ x, z, ebene: y, lang: 11 }]).map((t): OrtTeil => ({ ...t, rotY: 0, scale: t.scale ?? 1, solid: false }));
  return { name: 'haengebruecke', teile: imPlatz('nebelschlucht', teile), nurMiniatur: true };
}

const nebelschlucht = (): SpielOrt =>
  landOrt({
    id: 'nebelschlucht',
    name: 'Brückentisch an der Nebelschlucht',
    text: 'Über dem Nebel schwingt die Brücke, am Tisch reihen sich vier.',
    tisch: [0, 13],
    spiele: [{ id: 'four-in-a-row', knopf: 'Vier in einer Reihe spielen' }],
    schmuck: [
      [TOWN, 'lantern', -3.8, -2.4, 2.4, 0, true],
      [TOWN, 'lantern', 3.8, -2.4, 2.4, 0, true],
      [NATUR, 'stump_old', -5, 0.6, 3, 0, true],
      [NATUR, 'log', 5, 0.4, 2.4, 0, true],
      [NATUR, 'stone_tallA', -4.8, 3, 1.4, 0, true],
      [NATUR, 'crops_bambooStageB', 5.4, 3, 3],
      [NATUR, 'fence_simple', -5.4, -3, 2.4, 0, true],
    ],
    bauten: () => [
      wand('wand-west', -15, -10, 8),
      wand('wand-ost', 15, -10, 8),
      haengebruecke(0, -10, 8),
      // Nebelschwaden unter der Brücke.
      { name: 'nebel', nurMiniatur: true, teile: ([[-6, -10, 8], [1, -8, 10], [7, -12, 7], [-2, -14, 9]] as const).map(([x, z, b], i) => platte([226, 234, 238], x, 0.2 + i * 0.3, z, b, 2.6, 0.5)) },
      nadel('nadel-west', -19, -2, 12),
      nadel('nadel-ost', 19, -1, 11),
      nadel('nadel-nordwest', -10, -18, 15),
      nadel('nadel-nordost', 11, -19, 17),
      ...([[-12, 5], [13, 6], [-20, 12], [20, 13], [-3, -20], [4, -21]] as const).map(([x, z], i) => bambushain(i, x, z)),
    ],
    boden: '#7f9a6a',
    himmel: { oben: '#a8c0cc', horizont: '#e6ecec' },
    streu: STREU_BERG(67),
  });

/** Eine Terrasse aus Trockenmauerwerk mit Wiese darauf, vorne bei `z1`. */
function terrasse(i: number, breite: number, z0: number, z1: number, h: number): OrtTeil[] {
  const mitte = (z0 + z1) / 2;
  const teile = [quader(i % 2 ? INKA : INKA_DUNKEL, 0, 0, mitte, breite, h, z1 - z0, i === 0), quader(GRAS, 0, h, mitte, breite - 0.6, 0.15, z1 - z0 - 0.6)];
  for (let x = -breite / 2 + 2; x <= breite / 2 - 2; x += 5) teile.push(quader(INKA_DUNKEL, x, h - 2.4, z1 + 0.15, 0.5, 2.4, 0.3));
  return teile;
}

/** Steinhaus mit steilem Strohdach. */
const steinhaus = (x: number, y: number, z: number): OrtTeil[] => [
  quader(INKA, x, y, z, 3.4, 2.2, 2.6),
  quader([56, 48, 40], x, y, z + 1.32, 0.8, 1.4, 0.1),
  bunt([196, 162, 90], TOWN, 'roof-gable', x, y + 2.2, z, [3.4, 3, 2.8], 90),
];

const wolkenstadt = (): SpielOrt =>
  landOrt({
    id: 'wolkenstadt',
    name: 'Terrassentisch der Wolkenstadt',
    text: 'Zwischen Terrassen und Wasserfällen sitzen sechs am Brett.',
    tisch: [0, 16],
    spiele: [
      { id: 'six-player-chess', knopf: 'Sechser-Schach spielen' },
      { id: 'category-sprint', knopf: 'Kategorien-Sprint spielen' },
    ],
    schmuck: [
      [TOWN, 'pillar-stone', -4, -2, [3, 1.6, 3], 0, true],
      [TOWN, 'pillar-stone', 4, -2, [3, 1.6, 3], 0, true],
      [NATUR, 'stone_largeA', -5, 1, 1.8, 0, true],
      [NATUR, 'pot_large', 5, 0.6, 2.4, 0, true],
      [NATUR, 'flower_yellowA', -4.6, 3, 3],
      [NATUR, 'flower_purpleA', 4.8, 2.8, 3],
      [NATUR, 'grass_leafsLarge', 5.4, -3, 5],
    ],
    bauten: () => {
      const stadt: Bauwerk = {
        name: 'terrassen',
        teile: [
          ...terrasse(0, 44, -30, -6, 2.6),
          ...terrasse(1, 36, -30, -12, 5.2),
          ...terrasse(2, 28, -30, -18, 7.8),
          ...terrasse(3, 18, -30, -24, 10.4),
          ...[-18, -11, 11, 18].flatMap((x) => steinhaus(x, 2.7, -9)),
          ...[-13, -5, 5, 13].flatMap((x) => steinhaus(x, 5.3, -15)),
          ...[-8, 8].flatMap((x) => steinhaus(x, 7.9, -21)),
          ...steinhaus(0, 10.5, -27),
          // Treppe in der Mitte.
          ...Array.from({ length: 16 }, (_, i) => quader(INKA, 0, i * 0.65, -4 - i * 1.25, 3, 0.65, 1.4)),
        ],
      };
      const fall = (name: string, x: number): Bauwerk => ({
        name,
        teile: [
          quader(INKA_DUNKEL, x, 0, -24, 5, 13, 8, true),
          quader(WASSER, x, 0, -19.9, 2.4, 13, 0.25),
          quader(WEISS, x - 0.5, 0, -19.7, 0.4, 13, 0.1),
          quader(WEISS, x + 0.7, 0, -19.7, 0.25, 13, 0.1),
          quader(WASSER, x, 13, -23, 2.4, 0.2, 7),
          quader(WASSER, x, 0, -17.5, 5, 0.2, 5),
          quader(WEISS, x, 0.2, -19, 3.4, 0.6, 1.4),
        ],
      });
      return [
        stadt,
        fall('fall-west', -26),
        fall('fall-ost', 26),
        // Die Berge dahinter.
        ...([[-18, -32.5, 22], [-2, -33, 28], [16, -32.5, 20]] as const).map(([x, z, h], i): Bauwerk => ({ name: `gipfel-${i}`, teile: [natur('rock_tallC', x, z, [16, h, 10], i * 180, [96, 128, 96], -1), natur('rock_tallC', x + 3, z + 0.5, [10, h * 0.7, 8], 0, [118, 140, 110], -1)] })),
        { name: 'tiere', teile: ([[-25, -2], [24, -6], [-29, 10]] as const).map(([x, z]) => teil('cube-pets', 'animal-deer', x, 0, z, 1.2, 0)) },
      ];
    },
    boden: '#7ea35c',
    himmel: { oben: '#6fa8e0', horizont: '#eef4f8' },
    streu: [{ modelle: ['nature-kit/rock_tallC', 'nature-kit/tree_pineTallA', 'nature-kit/rock_largeA'], anzahl: 45, groesse: [5, 10], saat: 71, ring: [42, 64] }],
  });

export const FERN_OST = (): SpielOrt[] => [teehaus(), pagode(), nebelschlucht(), wolkenstadt()];
