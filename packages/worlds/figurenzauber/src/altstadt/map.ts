/*
 * „Altstadt“: ein Marktplatz zwischen Häusern, deren Dächer ein zweites Stockwerk bilden. Oben führen Stege von Haus zu
 * Haus, dazwischen bleiben Lücken zum Springen; dazu Kirchturm, Hinterhof, Speicher mit Zeittür, Fallgatter im
 * Torbogen des Rathauses, Markise als Trampolin und zwei Geheimwege. Nur Daten wie bei den anderen Karten: Alles, was
 * die Sicht versperrt, ist ein Kasten und wird genau so gezeichnet.
 *
 * Maße in Metern, x nach Osten, z nach Süden; y = 0 ist die Gasse, 5 die meisten Dächer, 7,6 die Turmspitze.
 * Bewegung (Profil „präzise“): Sprung 1,76 m, mit Kantengriff 3 m, Wandlauf darüber hinaus, geduckt 0,8 m hoch.
 */
import { SMOOTH, box, ladder, wall, type Rect } from '../boxes';
import type { FzBox, FzMap } from '../map';
import type { Vec3 } from '../types';

/** Haus aus einem Block: glatte Wände bis unters begehbare Dach. */
const block = (look: string, area: Rect, top = 5): FzBox[] => [box(look, area, 0, top - 0.4, SMOOTH), box('dach', area, top - 0.4, top)];
const crate = (x: number, z: number, size: number): FzBox => box('k:platformer-kit/crate', [x - size / 2, x + size / 2, z - size / 2, z + size / 2], 0, size);
const barrel = (x: number, z: number): FzBox => box('k:pirate-kit/barrel', [x - 0.45, x + 0.45, z - 0.45, z + 0.45], 0, 1.1);
/** Marktstand: Tresen als Deckung. */
const stall = (x: number, z: number): FzBox[] => [box('holz', [x - 1.3, x + 1.3, z - 0.5, z + 0.5], 0, 1.1), box('stoff', [x - 1.3, x - 1.1, z - 0.5, z + 0.5], 1.1, 1.7)];
/** Steg zwischen zwei Dächern. */
const plank = (area: Rect): FzBox => box('holz', area, 4.7, 5);

const ground: FzBox[] = [box('boden', [-24, 24, -24, 24], -0.4, 0), box('strasse', [-24, 24, 24, 30], -0.4, 0), box('grund', [-24, 24, -24, 24], -1, -0.4)];

/** Stadtmauer mit dem Südtor. */
const townWall: FzBox[] = [
  ...wall('mauer', 'z', [-24.6, 24], [-24.6, -24], 0, 4, [], SMOOTH),
  ...wall('mauer', 'z', [-24.6, 24], [24, 24.6], 0, 4, [], SMOOTH),
  ...wall('mauer', 'x', [-24.6, 24.6], [-24.6, -24], 0, 4, [], SMOOTH),
  ...wall('mauer', 'x', [-24.6, 24.6], [24, 24.6], 0, 4, [[-2, 2, 0, 3.2]], SMOOTH),
];

/** Rathaus im Norden mit Torbogen (Fallgatter), darüber die Dachreiter. */
const townHall: FzBox[] = [
  box('rathaus', [-8, -1.5, -20, -12], 0, 4.6, SMOOTH),
  box('rathaus', [1.5, 8, -20, -12], 0, 4.6, SMOOTH),
  box('rathaus', [-1.5, 1.5, -20, -12], 2.8, 4.6, SMOOTH),
  box('dach', [-8, 8, -20, -12], 4.6, 5),
  box('turm', [-5.6, -4.2, -19, -17.6], 5, 6.6),
  box('turm', [4.2, 5.6, -19, -17.6], 5, 6.6),
];

/** Bäckerei (Nordwest), Gasthof (West), Speicher (Nordost, innen begehbar), Kontor (Ost), Mühlhaus (Südost). */
const houses: FzBox[] = [
  ...block('haus', [-20, -12, -20, -10]),
  ...block('gasthof', [-20, -12, -6, 6]),
  // Mühlhaus: ohne glatte Wände, für den Wandsprung am Kaminpfeiler.
  box('haus', [12, 20, 10, 20], 0, 4.6),
  box('dach', [12, 20, 10, 20], 4.6, 5),
  // Kontor: Die Westseite trägt den Wandlauf.
  box('kontor', [12, 12.6, -6, 6], 0, 3.4, { run: true }),
  box('kontor', [12.6, 20, -6, 6], 0, 3.4, SMOOTH),
  box('dach', [12, 20, -6, 6], 3.4, 3.8),
  // Speicher: Lager mit Zeittür im Westen und Klappe zum Durchkriechen im Süden.
  ...wall('speicher', 'z', [-19.6, -10.4], [12, 12.4], 0, 4.6, [[-16, -14, 0, 2.6]], SMOOTH),
  ...wall('speicher', 'z', [-19.6, -10.4], [19.6, 20], 0, 4.6, [], SMOOTH),
  ...wall('speicher', 'x', [12, 20], [-20, -19.6], 0, 4.6, [], SMOOTH),
  ...wall('speicher', 'x', [12, 20], [-10.4, -10], 0, 4.6, [[15, 16.4, 0, 1]], SMOOTH),
  box('dach', [12, 20, -20, -10], 4.6, 5),
  box('k:platformer-kit/crate', [17.6, 19, -19.2, -17.8], 0, 1.4),
  box('k:platformer-kit/crate', [13.2, 14.4, -12.4, -11.2], 0, 1.2),
  // Kamine als Deckung auf den Dächern.
  box('turm', [-19, -17.8, -13.4, -12.2], 5, 6.4),
  box('turm', [-15, -13.8, 1.6, 2.8], 5, 6.4),
  box('turm', [16.6, 17.8, -1, 0.2], 3.8, 5.2),
  box('turm', [17.6, 18.8, 11.2, 12.4], 5, 6.4),
  // Kaminpfeiler 2,1 m vor dem Mühlhaus: zwischen beiden springt man hoch.
  box('turm', [9.3, 9.9, 11.6, 15.4], 0, 5),
];

const planks: FzBox[] = [
  // Gasthof – Bäckerei – Rathaus – Speicher.
  plank([-16.6, -15.4, -10, -6]),
  plank([-12, -8, -16.6, -15.4]),
  plank([8, 12, -16.6, -15.4]),
];

/** Hinterhof der Schmiede: Mauern ohne Dach, hinein über die Leiter oder durch das Loch in der Ostmauer. */
const smithy: FzBox[] = [
  ...wall('schmiede', 'x', [-20, -12], [10, 10.5], 0, 2.8),
  ...wall('schmiede', 'x', [-20, -12], [19, 20], 0, 2.8),
  ...wall('schmiede', 'z', [10.5, 19], [-20, -19.5], 0, 2.8),
  ...wall('schmiede', 'z', [10.5, 19], [-12.5, -12], 0, 2.8, [[14, 15.4, 0, 1]]),
  // Kriechloch: länger als die Mauer.
  box('holz', [-13.2, -11.3, 13.6, 14], 0, 1.3, SMOOTH),
  box('holz', [-13.2, -11.3, 15.4, 15.8], 0, 1.3, SMOOTH),
  box('holz', [-13.2, -12.5, 14, 15.4], 1, 1.3),
  box('holz', [-12, -11.3, 14, 15.4], 1, 1.3),
  box('stein', [-18.6, -17, 11.4, 13], 0, 0.9),
  barrel(-18.8, 18.6),
  barrel(-17.8, 18.8),
];

/** Kirchturm im Süden: zwei Stufen; die Westseite der unteren trägt den Wandlauf. */
const church: FzBox[] = [
  box('turm', [-3, 0, 13, 19], 0, 3.8, { run: true }),
  box('turm', [0, 3, 13, 19], 0, 3.8, SMOOTH),
  box('turm', [-1.6, 1.6, 14.4, 17.6], 3.8, 7.6, SMOOTH),
];

/** Markt und Gassen: Brunnen, Stände, Kisten, die Markise als Trampolin. */
const market: FzBox[] = [
  box('stein', [-1.6, 1.6, -6, -3.4], 0, 1.2),
  box('turm', [-0.3, 0.3, -5, -4.4], 1.2, 2.8),
  ...stall(-7, 14),
  ...stall(7, 14),
  ...stall(-4.2, -2.8),
  ...stall(4.2, -2.8),
  // Markise vor dem Rathaus: wer darauftritt, fliegt hoch.
  { ...box('stoff', [-7, -5, -11.4, -9.4], 0, 0.3), bounce: 14.8 },
  box('k:fantasy-town-kit/cart', [-13.6, -11.6, 6.6, 8.2], 0, 1.2),
  crate(13.5, 8, 1.4),
  crate(-23.2, -5, 1.4),
  crate(23.2, 6, 1.4),
  crate(23.2, -23.2, 1.4),
  crate(-23.2, 23.2, 1.4),
  crate(8, -23.2, 1.4),
  barrel(-10, -22.8),
  barrel(-8.9, -22.8),
  barrel(10.6, 22.8),
  box('hecke', [-10, -6, 20.6, 21.6], 0, 1.7),
  box('hecke', [6, 10, 20.6, 21.6], 0, 1.7),
];

export const ALTSTADT: FzMap = {
  id: 'altstadt',
  name: 'Altstadt',
  playMs: 240_000,
  bounds: { min: [-25, -1, -25], max: [25, 20, 30] },
  solids: [...ground, ...townWall, ...townHall, ...houses, ...planks, ...smithy, ...church, ...market],
  spawns: Array.from({ length: 32 }, (_, i): Vec3 => [-7 + (i % 8) * 2, 0, [-1, 1.2, 3.4, 5.6][Math.floor(i / 8)]!]),
  seals: [
    { id: 'turm', pos: [0, 7.6, 16.8] },
    { id: 'rathaus', pos: [2.5, 5, -17] },
    { id: 'hof', pos: [-16, 0, 15] },
    { id: 'lager', pos: [16.5, 0, -16.5] },
  ],
  exit: { pos: [0, 0, 27], radius: 1.6, gate: box('gatter', [-2, 2, 24.05, 24.55], 0, 3.2), lift: true },
  winches: [
    { id: 'muehle', name: 'Winde auf dem Mühlhaus', pos: [15.5, 5, 16], radius: 1.1 },
    { id: 'baecker', name: 'Winde auf der Bäckerei', pos: [-18, 5, -18], radius: 1.1 },
  ],
  doors: [
    { id: 'zeittor', box: box('gatter', [-1.5, 1.5, -16.3, -15.7], 0, 2.8), timer: { openMs: 9000, closedMs: 7000 }, lift: true },
    // Zeitschalter: eine Platte je Seite der Lagertür.
    { id: 'lagertor', box: box('gatter', [12.05, 12.35, -16, -14], 0, 2.6), plate: { pos: [9.6, 0, -12.6], radius: 0.9 }, back: { pos: [14.4, 0, -17.4], radius: 0.9 }, holdMs: 6000, lift: true },
  ],
  secrets: [
    // Brunnenschacht aufs Gasthofdach.
    { id: 'brunnen', a: [0, 0, -7.2], b: [-18, 5, -3] },
    // Lose Bretter im Hinterhof auf das Kontordach.
    { id: 'bretter', a: [-21.8, 0, 15], b: [18, 3.8, 3.5] },
  ],
  traces: [
    { id: 'kriechloch', box: box('', [-12.6, -12, 14, 15.4], -0.1, 1), noise: 'duct' },
    { id: 'klappe', box: box('', [15, 16.4, -10.5, -9.9], -0.1, 1), noise: 'duct' },
    { id: 'markise', box: box('', [-7, -5, -11.4, -9.4], 0.2, 1.6), noise: 'spring' },
    { id: 'dachziegel', box: box('', [-8, 8, -20, -12], 4.9, 8), noise: 'tiles' },
  ],
  ladders: [
    // Bäckerei von der Nordgasse, Gasthof und Speicher von außen.
    ladder([-16, -20], [0, 0, -1], 0, 5.2),
    ladder([-20, 0], [-1, 0, 0], 0, 5.2),
    ladder([20, -15], [1, 0, 0], 0, 5.2),
    // Kontor und Mühlhaus von Osten.
    ladder([20, 0], [1, 0, 0], 0, 4),
    ladder([20, 16], [1, 0, 0], 0, 5.2),
    // Hinterhof: über die Mauer, von beiden Seiten.
    ladder([-16, 20], [0, 0, 1], 0, 3),
    ladder([-16, 19], [0, 0, -1], 0, 3),
    // Kirchturm: je Stufe eine Leiter.
    ladder([0, 19], [0, 0, 1], 0, 4),
    ladder([0, 14.4], [0, 0, -1], 3.8, 7.8),
  ],
  crawls: [box('', [-13.6, -10.9, 14, 15.4], 0, 1), box('', [15, 16.4, -11.1, -9.3], 0, 1)],
  barriers: [
    box('grenze', [-25.2, -24.6, -25, 30], 4, 22, SMOOTH),
    box('grenze', [24.6, 25.2, -25, 30], 4, 22, SMOOTH),
    box('grenze', [-25, 25, -25.2, -24.6], 4, 22, SMOOTH),
    box('grenze', [-25, 25, 29.4, 30], 0, 22, SMOOTH),
    box('grenze', [-25.2, -24, 24, 30], 0, 22, SMOOTH),
    box('grenze', [24, 25.2, 24, 30], 0, 22, SMOOTH),
    box('grenze', [-24.6, -2, 24, 24.6], 4, 22, SMOOTH),
    box('grenze', [2, 24.6, 24, 24.6], 4, 22, SMOOTH),
  ],
};
