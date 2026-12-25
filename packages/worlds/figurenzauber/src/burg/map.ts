/*
 * „Burg Lichtenstein“: eigene, vereinfachte Klötzchen-Fassung des Schlosses bei Honau – Felssporn über dem Tal, Brücke
 * mit Tor, Ringmauer mit Bastion, Vorburg und Hof, Hauptbau mit Altan, Turm, Kapelle, trockener Graben und Kasematten.
 * Nur Daten (Kästen, Leitern, Auslöser), ohne Grafik: Der Server rechnet damit die Sicht, der Client Kollision und Bild;
 * alles, was die Sicht versperrt, wird genau so gezeichnet. Das Aussehen steht in `decor.ts`.
 *
 * Maße in Metern, x nach Osten, z nach Süden; y = 0 ist der Burghof, y = −4 Graben, Kasematten und Felsband.
 * Bewegung (Profil „präzise“): Sprung 1,76 m, mit Kantengriff 3 m, Wandlauf darüber hinaus, geduckt 0,8 m hoch.
 */
import type { FzBox, FzLadder, FzMap } from '../map';
import type { Vec3 } from '../types';

type Rect = [x0: number, x1: number, z0: number, z1: number];
type Wall = NonNullable<FzBox['wall']>;

const SMOOTH: Wall = { noJump: true, noLedge: true };
const r = (v: number) => Math.round(v * 1000) / 1000;

/** Kasten aus Grenzen. */
function box(look: string, [x0, x1, z0, z1]: Rect, y0: number, y1: number, wall?: Wall): FzBox {
  return { x: r((x0 + x1) / 2), y: y0, z: r((z0 + z1) / 2), w: r(x1 - x0), h: r(y1 - y0), d: r(z1 - z0), look, ...(wall ? { wall } : {}) };
}

/** Rechtecke ohne die Aussparungen (für Fels mit Gängen und Decken mit Luken). */
function cut(area: Rect, holes: readonly Rect[]): Rect[] {
  let rects: Rect[] = [area];
  for (const [hx0, hx1, hz0, hz1] of holes) {
    rects = rects.flatMap(([x0, x1, z0, z1]): Rect[] => {
      if (hx0 >= x1 || hx1 <= x0 || hz0 >= z1 || hz1 <= z0) return [[x0, x1, z0, z1]];
      const cx0 = Math.max(x0, hx0);
      const cx1 = Math.min(x1, hx1);
      const out: Rect[] = [];
      if (x0 < cx0) out.push([x0, cx0, z0, z1]);
      if (cx1 < x1) out.push([cx1, x1, z0, z1]);
      if (z0 < hz0) out.push([cx0, cx1, z0, hz0]);
      if (hz1 < z1) out.push([cx0, cx1, hz1, z1]);
      return out;
    });
  }
  return rects;
}

/** Leiter an einer Wandfläche: `face` ist der Punkt an der Wand, `n` zeigt von ihr weg. */
function ladder(face: [number, number], n: Vec3, y0: number, y1: number): FzLadder {
  const [fx, fz] = face;
  const thick = 0.4;
  return { x: r(fx + (n[0] * thick) / 2), y: y0, z: r(fz + (n[2] * thick) / 2), w: n[0] ? thick : 1, h: r(y1 - y0), d: n[2] ? thick : 1, n };
}

const PLATEAU: Rect = [-18, 18, -30, 18];
/** Kasematten im Fels: Quergang, Längsgang zum Graben, Keller, Kriechspalt und der Stollen unter dem Hauptbau. */
const TUNNELS: Rect[] = [
  [-18, 18, -8, -5],
  [-1.5, 1.5, -5, 18],
  [-10, -1.5, 2, 9],
  [-7, -4, -30, -20],
];
/** Kriechspalt vom Quergang in den Keller (nur geduckt). */
const CRAWL: Rect = [-7, -5.6, -5, 2];
/** Luken in der Felsdecke: Schacht hinter dem Altar, Luke im Saal. */
const HATCHES: Rect[] = [
  [13, 14.4, -7.6, -6],
  [-6.2, -4.6, -25.6, -24],
];

const rock: FzBox[] = [
  // Grund unter Hof, Graben und Felsband.
  box('grund', [-22, 22, -34, 24], -5, -4),
  ...cut(PLATEAU, [...TUNNELS, CRAWL]).map((q) => box('fels', q, -4, -1)),
  // Niedrige Decke im Kriechspalt.
  box('fels', CRAWL, -3, -1),
  ...cut(PLATEAU, HATCHES).map((q) => box('hof', q, -1, 0)),
  // Der Vorplatz jenseits des Grabens.
  box('fels', [-22, 22, 24, 32], -5, 0, SMOOTH),
  // Sichtbarer Felsrand des Felsbands.
  box('rand', [-23, -22, -35, 24], -5, -2.8, SMOOTH),
  box('rand', [22, 23, -35, 24], -5, -2.8, SMOOTH),
  box('rand', [-22, 22, -35, -34], -5, -2.8, SMOOTH),
  // Rückwände der beiden Leitern, die frei im Gang stehen: Von hinten ginge es sonst unter die Decke.
  box('holz', [14.4, 14.6, -7.3, -6.3], -4, -1, SMOOTH),
  box('holz', [-5.9, -4.9, -25.8, -25.6], -4, -1, SMOOTH),
];

/** Zinnen auf einer Mauerkrone entlang x oder z. */
function merlons(look: string, from: number, to: number, at: number, along: 'x' | 'z', y: number, step = 2.4): FzBox[] {
  const out: FzBox[] = [];
  for (let v = from + 0.4; v + 0.7 <= to; v += step) {
    out.push(box(look, along === 'x' ? [v, v + 0.7, at - 0.15, at + 0.15] : [at - 0.15, at + 0.15, v, v + 0.7], y, y + 0.55));
  }
  return out;
}

/** Ringmauer der Langseiten (2,8 m: mit Sprung und Kantengriff zu erklimmen), mit Pforten an den Leitern. */
const curtain: FzBox[] = [
  ...[-1, 1].flatMap((side) => {
    const xs = (a: number, b: number): [number, number] => (side < 0 ? [a, b] : [-b, -a]);
    const [x0, x1] = xs(-18, -16.8);
    const at = side * 17.8;
    return [
      box('mauer', [x0, x1, -10, -1], 0, 2.8),
      box('mauer', [x0, x1, 1, 18], 0, 2.8),
      ...merlons('mauer', -10, -1, at, 'z', 2.8),
      ...merlons('mauer', 1, 18, at, 'z', 2.8),
      // Nördlich nur eine Brüstung über dem Abgrund.
      box('mauer', [x0 + (side < 0 ? 0 : 0.6), x1 - (side < 0 ? 0.6 : 0), -30, -10], 0, 1),
    ];
  }),
  box('mauer', [-18, -8, -30, -29.4], 0, 1),
  box('mauer', [8, 18, -30, -29.4], 0, 1),
  // Südmauer am Graben, glatt; je eine Pforte an den Grabenleitern.
  box('mauer', [-13.5, -3.5, 17, 18], 0, 4, SMOOTH),
  box('mauer', [3.5, 13.5, 17, 18], 0, 4, SMOOTH),
  box('mauer', [-16.8, -15.5, 17, 18], 0, 4, SMOOTH),
  box('mauer', [15.5, 16.8, 17, 18], 0, 4, SMOOTH),
  ...merlons('mauer', -13.5, -3.5, 17.5, 'x', 4),
  ...merlons('mauer', 3.5, 13.5, 17.5, 'x', 4),
  // Torhaus.
  box('turm', [-3.5, -2, 16.6, 18.4], 0, 6.2, SMOOTH),
  box('turm', [2, 3.5, 16.6, 18.4], 0, 6.2, SMOOTH),
  box('turm', [-2, 2, 16.6, 18.4], 3.2, 6.2, SMOOTH),
  ...merlons('turm', -3.5, 3.5, 17.5, 'x', 6.2, 1.6),
];

/** Brücke über den Graben, am Vorplatz mit einem Gatter geschlossen. */
const bridge: FzBox[] = [
  box('holz', [-2, 2, 18, 24], -0.4, 0, SMOOTH),
  box('holz', [-2.3, -2, 18.4, 24], -0.4, 0.6, SMOOTH),
  box('holz', [2, 2.3, 18.4, 24], -0.4, 0.6, SMOOTH),
  box('holz', [-2, 2, 24, 24.4], 0, 1.4, SMOOTH),
  box('turm', [-0.5, 0.5, 20.5, 21.5], -4, -0.4, SMOOTH),
];

/** Zwingermauer zwischen Vorburg und Hof (4 m, glatt): Fallgatter im Takt, Kriechgang im Westen, Leitern über die Krone. */
const inner: FzBox[] = [
  box('mauer', [-16.8, -13, 5, 6.2], 0, 4, SMOOTH),
  box('mauer', [-11.4, -1.5, 5, 6.2], 0, 4, SMOOTH),
  box('mauer', [1.5, 16.8, 5, 6.2], 0, 4, SMOOTH),
  box('mauer', [-13, -11.4, 5, 6.2], 1, 4, SMOOTH),
  // Kriechgang: länger als die Mauer.
  box('holz', [-13.4, -13, 3.6, 7.6], 0, 1.3, SMOOTH),
  box('holz', [-11.4, -11, 3.6, 7.6], 0, 1.3, SMOOTH),
  box('holz', [-13, -11.4, 3.6, 5], 1, 1.3),
  box('holz', [-13, -11.4, 6.2, 7.6], 1, 1.3),
  box('turm', [-1.5, 1.5, 5, 6.2], 2.6, 5.2, SMOOTH),
  ...merlons('mauer', -16.8, -1.5, 5.6, 'x', 4, 3.2),
  ...merlons('mauer', 1.5, 7, 5.6, 'x', 4, 2.4),
  ...merlons('mauer', 10, 16.8, 5.6, 'x', 4, 2.4),
];

/** Turm: drei Stufen mit Umgang; jede Stufe aus sich kreuzenden Kästen, damit er rund wirkt. */
export const TOWER = { x: -10.5, z: -3, stages: [{ half: 3.2, y0: 0, y1: 3.8 }, { half: 2.2, y0: 3.8, y1: 7.6 }, { half: 1.2, y0: 7.6, y1: 11.4 }] } as const;
const tower: FzBox[] = TOWER.stages.flatMap(({ half, y0, y1 }) => {
  const { x, z } = TOWER;
  const k = half * 0.62;
  const c = half * 0.85;
  // Nur die Westseite trägt den Wandlauf; die anderen Seiten sind glatt (dort die Leitern).
  return [
    box('turm', [x - half, x, z - k, z + k], y0, y1, { run: true }),
    box('turm', [x, x + half, z - k, z + k], y0, y1, SMOOTH),
    box('turm', [x - k, x + k, z - half, z - k], y0, y1, { noJump: true }),
    box('turm', [x - k, x + k, z + k, z + half], y0, y1, { noJump: true }),
    // Füllt die Ecken, damit der Umgang rundum läuft.
    box('turm', [x - c, x + c, z - c, z + c], y0, y1, SMOOTH),
  ];
});

/** Hauptbau: Saal mit drei Türen, begehbares Dach mit Altan über dem Abgrund, Anbau als Aufstieg. */
const palas: FzBox[] = [
  // Südwand mit Tür.
  box('palas', [-8, -1.2, -16.6, -16], 0, 4.6),
  box('palas', [1.2, 8, -16.6, -16], 0, 4.6),
  box('palas', [-1.2, 1.2, -16.6, -16], 2.4, 4.6),
  // Nordwand mit Tür zum Altan.
  box('palas', [-8, -1.2, -29.4, -28.8], 0, 4.6),
  box('palas', [1.2, 8, -29.4, -28.8], 0, 4.6),
  box('palas', [-1.2, 1.2, -29.4, -28.8], 2.4, 4.6),
  // West- und Ostwand, im Osten eine Tür.
  box('palas', [-8, -7.4, -28.8, -16.6], 0, 4.6),
  box('palas', [7.4, 8, -28.8, -23], 0, 4.6),
  box('palas', [7.4, 8, -21, -16.6], 0, 4.6),
  box('palas', [7.4, 8, -23, -21], 2.4, 4.6),
  // Pfeiler im Saal zur Deckung.
  box('turm', [-2.8, -2, -22.8, -22], 0, 4.6),
  box('turm', [2, 2.8, -22.8, -22], 0, 4.6),
  ...cut([-8, 8, -29.4, -16], [[5.6, 7.4, -19, -17]]).map((q) => box('dach', q, 4.6, 5)),
  // Zinnen und zwei Ecktürmchen.
  ...merlons('palas', -8, 8, -16.2, 'x', 5),
  ...merlons('palas', -28, -16, -7.8, 'z', 5, 3.4),
  ...merlons('palas', -28, -16, 7.8, 'z', 5, 3.4),
  box('turm', [-8, -6.4, -29.4, -27.8], 5, 7.4, SMOOTH),
  box('turm', [6.4, 8, -29.4, -27.8], 5, 7.4, SMOOTH),
  // Kern der spitzen Dächer (unsichtbar, steckt im Kegel).
  box('dachkern', [-7.6, -6.8, -29, -28.2], 7.4, 8.4, SMOOTH),
  box('dachkern', [6.8, 7.6, -29, -28.2], 7.4, 8.4, SMOOTH),
  // Altan: auskragend über dem Felsband.
  box('dach', [-4, 4, -32, -29.4], 4.6, 5),
  box('holz', [-4, -3.7, -32, -29.4], 5, 5.9),
  box('holz', [3.7, 4, -32, -29.4], 5, 5.9),
  box('holz', [-3.7, -1, -32, -31.7], 5, 5.9),
  box('holz', [1, 3.7, -32, -31.7], 5, 5.9),
  // Anbau: von hier mit Kantengriff aufs Dach.
  box('holz', [-10.6, -8, -24, -20], 0, 2.6),
];

/** Kapelle mit zwei Türen, Altar (dahinter der Schacht) und dem Strebepfeiler für den Wandsprung aufs Dach. */
const chapel: FzBox[] = [
  box('kapelle', [9, 9.5, -8.4, -5], 0, 4),
  box('kapelle', [9, 9.5, -3, 1], 0, 4),
  box('kapelle', [9, 9.5, -5, -3], 2.4, 4),
  box('kapelle', [15, 15.5, -8.4, 1], 0, 4),
  box('kapelle', [9.5, 15, -8.4, -7.9], 0, 4),
  box('kapelle', [9.5, 11, 0.5, 1], 0, 4),
  box('kapelle', [13, 15, 0.5, 1], 0, 4),
  box('kapelle', [11, 13, 0.5, 1], 2.4, 4),
  box('dach', [9, 15.5, -8.4, 1], 4, 4.4),
  // Altar vor dem Schacht.
  box('altar', [12.6, 14.8, -5.6, -5], 0, 1.3),
  // Glockentürmchen auf dem Dach.
  box('turm', [13.6, 15.2, -1, 0.6], 4.4, 6.4, SMOOTH),
  box('dachkern', [14, 14.8, -0.6, 0.2], 6.4, 7.4, SMOOTH),
  // Strebepfeiler, 2,1 m vor der Westwand: zwischen beiden springt man hoch.
  box('turm', [6.3, 6.9, -2.6, 1], 0, 4.4),
];

/** Bastion an der Südostecke (Winde oben) und Deckung im Freien. */
const yard: FzBox[] = [
  box('turm', [12.8, 16.8, 13, 17], 0, 2.8),
  box('kiste', [-9, -7.8, 10.2, 11.4], 0, 1.2),
  box('kiste', [-7.8, -6.6, 10.2, 11.4], 0, 1.2),
  box('kiste', [6.6, 7.8, 14, 15.2], 0, 1.2),
  box('mauer', [4, 7, 9.6, 10.2], 0, 1.6),
  box('mauer', [-3.6, -3, -12.8, -9.8], 0, 1.6),
  box('mauer', [3, 6.4, -12, -11.4], 0, 1.6),
  box('kiste', [-15.6, -14.4, -14, -12.8], 0, 1.2),
  // Verschlag auf dem Felsband und im Graben.
  box('kiste', [-21, -19.8, -20, -17], -4, -2.4),
  box('kiste', [9, 10.2, 20, 21.2], -4, -2.8),
  box('kiste', [10.2, 11.4, 20, 21.2], -4, -2.4),
  // Fässer im Keller.
  box('fass', [-4.4, -3.7, 7.8, 8.5], -4, -3),
  box('fass', [-5.2, -4.5, 7.8, 8.5], -4, -3),
  box('kiste', [-13, -11.8, -34, -32], -4, -2.4),
];

export const BURG_LICHTENSTEIN: FzMap = {
  id: 'burg',
  name: 'Burg Lichtenstein',
  playMs: 240_000,
  bounds: { min: [-23, -5, -35], max: [23, 22, 33] },
  solids: [...rock, ...curtain, ...bridge, ...inner, ...tower, ...palas, ...chapel, ...yard],
  spawns: Array.from({ length: 32 }, (_, i): Vec3 => [-10.5 + (i % 8) * 3, 0, [8, 8.9, 12.2, 13.4][Math.floor(i / 8)]!]),
  seals: [
    { id: 'turm', pos: [TOWER.x, 11.4, TOWER.z] },
    { id: 'kapelle', pos: [11, 4.4, -6] },
    { id: 'keller', pos: [-8.5, -4, 7.5] },
    { id: 'altan', pos: [0, 5, -30.6] },
  ],
  exit: { pos: [0, 0, 21.5], radius: 1.6, gate: box('gatter', [-2, 2, 17.2, 17.8], 0, 3.2), lift: true },
  winches: [
    { id: 'bastion', name: 'Winde auf der Bastion', pos: [14.8, 2.8, 15], radius: 1.1 },
    { id: 'fels', name: 'Winde an der Felsnase', pos: [-14.5, 0, -27], radius: 1.1 },
  ],
  doors: [{ id: 'zeittor', box: box('gatter', [-1.5, 1.5, 5.3, 5.9], 0, 2.6), timer: { openMs: 9000, closedMs: 7000 }, lift: true }],
  ladders: [
    // Turm: je Stufe eine Leiter.
    ladder([TOWER.x, TOWER.z + 3.2], [0, 0, 1], 0, 4),
    ladder([TOWER.x, TOWER.z - 2.2], [0, 0, -1], 3.8, 7.8),
    ladder([TOWER.x + 1.2, TOWER.z], [1, 0, 0], 7.6, 11.6),
    // Zwingermauer, von beiden Seiten.
    ladder([8.5, 6.2], [0, 0, 1], 0, 4.2),
    ladder([8.5, 5], [0, 0, -1], 0, 4.2),
    // Graben und Felsband nach oben.
    ladder([-14.5, 18], [0, 0, 1], -4, 0.2),
    ladder([14.5, 18], [0, 0, 1], -4, 0.2),
    ladder([-18, 0], [-1, 0, 0], -4, 0.2),
    ladder([18, 0], [1, 0, 0], -4, 0.2),
    // Schacht hinter dem Altar und Stollen in den Saal.
    ladder([14.4, -6.8], [-1, 0, 0], -4, 0.2),
    ladder([-5.4, -25.6], [0, 0, 1], -4, 0.2),
    // Saal aufs Dach und Kapelle von Norden.
    ladder([7.4, -18], [-1, 0, 0], 0, 5.2),
    ladder([12, -8.4], [0, 0, -1], 0, 4.6),
  ],
  crawls: [box('', [-13, -11.4, 2.9, 8.3], 0, 1), box('', [-7, -5.6, -5.7, 2.7], -4, -3)],
  barriers: [
    box('grenze', [-23.5, -22.6, -35, 33], -2.8, 25, SMOOTH),
    box('grenze', [22.6, 23.5, -35, 33], -2.8, 25, SMOOTH),
    box('grenze', [-23, 23, -35.5, -34.6], -2.8, 25, SMOOTH),
    box('grenze', [-23, -2.3, 24, 24.6], 0, 25, SMOOTH),
    box('grenze', [2.3, 23, 24, 24.6], 0, 25, SMOOTH),
    box('grenze', [-2.3, 2.3, 24.4, 25], 1.4, 25, SMOOTH),
  ],
};
