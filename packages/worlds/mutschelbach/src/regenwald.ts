import { bogen, haengeBohlen, haengeColliders, haengeHoehe, haengeTeile, type Haenge } from './bambus';
import type { Rechteck } from './ferne';
import { valueNoise } from './rng';
import { AUSBEULUNG, umriss } from './umriss';
import type { WeltTeil } from './spec';
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';

/*
 * Das dritte ferne Land (#2392): der Regenwald östlich des Savannenkessels. Die Ostschlucht führt vom Kessel zu Fuß in ein
 * tiefes Becken mit drei Höhenstufen, der Flussschlucht (Wasser), der trockenen Farnschlucht, drei Hängebrücken, dem Baumdorf
 * auf Pfählen und dem Aussichtsbaum. Geändert wird nur das Gelände östlich von x = 340 und im Einschnitt am Ostrand des
 * Kessels (`test/regenwald.test.ts` hält den Rest fest). Reine Formeln in Metern (x nach Osten, z nach Süden), ohne three und DOM.
 */

/** Begehbares Gebiet; es stößt im Westen an `FERN_GEBIET`. */
export const REGEN_GEBIET: Rechteck = { x0: 340, z0: 1900, x1: 1180, z1: 2860 };

/** So breit steigt der Waldhang ringsum zur alten Hochfläche an. */
const HANG = 100;

/** Schluchten von Norden nach Süden: Mitte in x, halbe Breite von Grund und Oberkante, Tiefe; an den Enden Rampen. */
export interface Schlucht {
  x: number;
  grund: number;
  kante: number;
  tiefe: number;
  z0: number;
  z1: number;
  rampe: number;
}

/** Die Flussschlucht führt Wasser, die Farnschlucht ist trocken. */
export const FLUSS: Schlucht = { x: 640, grund: 9, kante: 18, tiefe: 12, z0: 2010, z1: 2750, rampe: 110 };
export const FARNSCHLUCHT: Schlucht = { x: 880, grund: 6, kante: 16, tiefe: 12, z0: 2040, z1: 2720, rampe: 100 };

/** Mitten der Schluchten bei `z`: Sie schlängeln sich und laufen an ihren Brücken gerade. */
export const flussX = (z: number): number => FLUSS.x + bogen(1, z, [2420, 2600], 24);
export const farnX = (z: number): number => FARNSCHLUCHT.x + bogen(2, z, [2300], 20);

/** Höhen der drei Stufen: Talboden, mittlere Terrasse, Hochterrasse. */
export const STUFE = { tal: 10, mitte: 18, hoch: 26 } as const;

/** Wege: Der erste führt aus dem Kessel durch die Ostschlucht über zwei Brücken zum Aussichtsbaum, der zweite über die dritte Brücke zurück. */
export const URWALDWEGE: readonly (readonly (readonly [number, number])[])[] = [
  [
    [150, 2420],
    [300, 2420],
    [450, 2420],
    [560, 2420],
    [616, 2420],
    [664, 2420],
    [700, 2420],
    [750, 2400],
    [800, 2370],
    [840, 2320],
    [856, 2300],
    [904, 2300],
    [940, 2296],
    [966, 2270],
    [980, 2267.5],
  ],
  [
    [560, 2420],
    [580, 2510],
    [604, 2592],
    [616, 2600],
    [664, 2600],
    [720, 2590],
    [752, 2530],
    [752, 2460],
    [750, 2400],
  ],
];

/** Abstand zu den Wegen in Metern; weit weg nur `Infinity`. */
export function urwaldWegDistance(x: number, z: number): number {
  if (x < 100 || x > 1020 || z < 2230 || z > 2640) return Infinity;
  let best = Infinity;
  for (const weg of URWALDWEGE) {
    for (let i = 0; i + 1 < weg.length; i += 1) {
      const [ax, az] = weg[i]!;
      const [bx, bz] = weg[i + 1]!;
      const [dx, dz] = [bx - ax, bz - az];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
    }
  }
  return best;
}

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Um Schluchten und Bauten bleibt der Boden genau eben (0), sonst wellt er sich (1). */
function unruhe(x: number, z: number): number {
  const schlucht = Math.min(Math.abs(x - flussX(z)), Math.abs(x - farnX(z)));
  const dorf = Math.hypot(x - 715, z - 2488);
  const baum = Math.hypot(x - 1000, z - 2268);
  return smooth(34, 60, schlucht) * smooth(40, 60, dorf) * smooth(30, 50, baum);
}

function einschnitt(s: Schlucht, mitte: number, x: number, z: number): number {
  const von = Math.abs(x - mitte);
  if (von >= s.kante) return 0;
  const lang = smooth(s.z0, s.z0 + s.rampe, z) * (1 - smooth(s.z1 - s.rampe, s.z1, z));
  return s.tiefe * lang * Math.min(1, (s.kante - von) / (s.kante - s.grund));
}

/** Das Becken: drei Stufen mit geschwungenen Kanten, darin beide Schluchten. */
function becken(seed: number, x: number, z: number): number {
  const u = unruhe(x, z);
  // Die Stufenkanten schwingen weit aus; an Wegen, Schluchten, Bauten und auf der Tigerlichtung bleiben sie nah an ihrer Linie.
  const ruhe = u * smooth(6, 30, urwaldWegDistance(x, z)) * smooth(30, 70, Math.hypot(x - 760, z - 2680));
  const w = x + (valueNoise(seed + 81, x, z, 90) - 0.5) * 24 * u + (valueNoise(seed + 83, x, z, 150) - 0.5) * 100 * ruhe;
  let y: number = STUFE.tal + (STUFE.mitte - STUFE.tal) * smooth(780, 830, w) + (STUFE.hoch - STUFE.mitte) * smooth(930, 972, w);
  y += (valueNoise(seed + 82, x, z, 28) - 0.5) * 1.2 * u;
  return y - einschnitt(FLUSS, flussX(z), x, z) - einschnitt(FARNSCHLUCHT, farnX(z), x, z);
}

/** Höhe mit dem Regenwald aus der Höhe `h` davor. */
export function urwaldHoehe(seed: number, x: number, z: number, h: number): number {
  if (x <= REGEN_GEBIET.x0 - AUSBEULUNG) return h;
  const g = REGEN_GEBIET;
  let y = h;
  const innen = umriss(seed, g, x, z);
  if (innen > 0) y += (becken(seed, x, z) - y) * smooth(0, HANG, innen);
  // Ostschlucht: Aus dem Kessel führt ein Einschnitt durch den Hang; er trägt nur ab, nie auf.
  if (x < 520 && z > 2340 && z < 2500) {
    const boden = 9 + Math.min(1, Math.max(0, (x - 200) / 250));
    y = Math.min(y, boden + 1.5 * Math.max(0, Math.abs(z - 2420) - 6));
  }
  return y;
}

// ---------- Hängebrücken ----------

export const REGENBRUECKEN: readonly Haenge[] = [
  { x: FLUSS.x, z: 2420, ebene: STUFE.tal, lang: 21 },
  { x: FLUSS.x, z: 2600, ebene: STUFE.tal, lang: 21 },
  { x: FARNSCHLUCHT.x, z: 2300, ebene: STUFE.mitte, lang: 19 },
];

const BOHLEN = haengeBohlen(REGENBRUECKEN);

// ---------- Baumdorf und Aussichtsbaum ----------

export interface Deck {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  oben: number;
}

/** Eine Treppe nach Osten oder Westen: unten bei `von` (Höhe `tief`), oben bei `bis` (Höhe `hoch`). */
export interface Treppe {
  von: number;
  bis: number;
  z0: number;
  z1: number;
  tief: number;
  hoch: number;
  /** Bis hier hinunter ist die Treppe massiv; unter einem Steg in der Luft kann man durchlaufen. */
  grund: number;
}

export const PLATTFORMEN_REGEN: readonly Deck[] = [
  { x0: 700, x1: 712, z0: 2470, z1: 2482, oben: 14 },
  { x0: 720, x1: 730, z0: 2470, z1: 2482, oben: 16 },
  // Steg vom zweiten zum dritten Haus.
  { x0: 723.5, x1: 726.5, z0: 2482, z1: 2496, oben: 16 },
  { x0: 718, x1: 732, z0: 2496, z1: 2508, oben: 16 },
  // Aussichtsbaum auf der Hochterrasse.
  { x0: 1000, x1: 1012, z0: 2262, z1: 2276, oben: 33 },
];

export const TREPPEN_REGEN: readonly Treppe[] = [
  { von: 691.6, bis: 700, z0: 2474, z1: 2477, tief: STUFE.tal, hoch: 14, grund: STUFE.tal - 0.5 },
  { von: 712, bis: 720, z0: 2475, z1: 2478, tief: 14, hoch: 16, grund: 13.65 },
  { von: 706, bis: 718, z0: 2500, z1: 2503, tief: STUFE.tal, hoch: 16, grund: STUFE.tal - 0.5 },
  { von: 985.6, bis: 1000, z0: 2266, z1: 2269, tief: STUFE.hoch, hoch: 33, grund: STUFE.hoch - 0.5 },
];

/** Stufen einer Treppe: höchstens 25 cm hoch, damit die Figur sie ohne Sprung nimmt. */
export function stufen(t: Treppe): Deck[] {
  const n = Math.ceil((t.hoch - t.tief) / 0.25);
  return Array.from({ length: n }, (_, i) => {
    const a = t.von + ((t.bis - t.von) * i) / n;
    const b = t.von + ((t.bis - t.von) * (i + 1)) / n;
    return { x0: Math.min(a, b), x1: Math.max(a, b), z0: t.z0, z1: t.z1, oben: t.tief + ((t.hoch - t.tief) * (i + 1)) / n };
  });
}

/** Geländer der Plattformen: waagrechte Strecken mit Höhe des Decks; an Treppen und Stegen offen. */
export const GELAENDER_REGEN: readonly (readonly [x0: number, z0: number, x1: number, z1: number, oben: number])[] = [
  [700, 2470, 712, 2470, 14],
  [700, 2482, 712, 2482, 14],
  [700, 2470, 700, 2474, 14],
  [700, 2477, 700, 2482, 14],
  [712, 2470, 712, 2475, 14],
  [712, 2478, 712, 2482, 14],
  [720, 2470, 730, 2470, 16],
  [730, 2470, 730, 2482, 16],
  [720, 2470, 720, 2475, 16],
  [720, 2478, 720, 2482, 16],
  [720, 2482, 723.5, 2482, 16],
  [726.5, 2482, 730, 2482, 16],
  [723.5, 2482, 723.5, 2496, 16],
  [726.5, 2482, 726.5, 2496, 16],
  [718, 2496, 723.5, 2496, 16],
  [726.5, 2496, 732, 2496, 16],
  [732, 2496, 732, 2508, 16],
  [718, 2508, 732, 2508, 16],
  [718, 2496, 718, 2500, 16],
  [718, 2503, 718, 2508, 16],
  [1000, 2262, 1012, 2262, 33],
  [1000, 2276, 1012, 2276, 33],
  [1012, 2262, 1012, 2276, 33],
  [1000, 2262, 1000, 2266, 33],
  [1000, 2269, 1000, 2276, 33],
];

const STUFEN_ALLE = TREPPEN_REGEN.flatMap((t) => stufen(t).map((s) => ({ ...s, grund: t.grund })));
const DECKS: readonly Deck[] = [...PLATTFORMEN_REGEN, ...STUFEN_ALLE];
const DICKE = 0.35;
const GELAENDER = 1.05;

/** Oberkante von Steg, Treppe, Plattform oder Hängebrücke im Regenwald oder `null`. */
export function urwaldDeck(x: number, z: number): number | null {
  if (x < REGEN_GEBIET.x0 || z < REGEN_GEBIET.z0) return null;
  const haenge = haengeHoehe(x, z, BOHLEN);
  if (haenge !== null) return haenge;
  return DECKS.find((d) => x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1)?.oben ?? null;
}

const quader = (id: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Extract<WorldStaticColliderSpec, { kind: 'cuboid' }> => ({
  kind: 'cuboid',
  id,
  position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
  half: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2],
});

/** Feste Körper: Brücken, Plattformen, Treppenstufen und Geländer. */
export function urwaldColliders(): WorldStaticColliderSpec[] {
  const rand = (id: string, x0: number, y: number, z0: number, x1: number, z1: number): WorldStaticColliderSpec => ({
    ...quader(id, Math.min(x0, x1) - 0.08, y, Math.min(z0, z1) - 0.08, Math.max(x0, x1) + 0.08, y + GELAENDER, Math.max(z0, z1) + 0.08),
    wall: { noLedge: true },
  });
  return [
    ...haengeColliders(BOHLEN, 'regenbruecke'),
    ...PLATTFORMEN_REGEN.map((d, i) => quader(`regendeck-${i}`, d.x0, d.oben - DICKE, d.z0, d.x1, d.oben, d.z1)),
    ...STUFEN_ALLE.flatMap((s, i) => [
      quader(`regenstufe-${i}`, s.x0, s.grund, s.z0, s.x1, s.oben, s.z1),
      rand(`regenstufe-${i}-n`, s.x0 + 0.08, s.oben, s.z0 - 0.08, s.x1 - 0.08, s.z0 - 0.08),
      rand(`regenstufe-${i}-s`, s.x0 + 0.08, s.oben, s.z1 + 0.08, s.x1 - 0.08, s.z1 + 0.08),
    ]),
    ...GELAENDER_REGEN.map(([x0, z0, x1, z1, y], i) => rand(`regengelaender-${i}`, x0, y, z0, x1, z1)),
  ];
}

const FANTASY = 'fantasy-town-kit';
const teil = (model: string, x: number, y: number, z: number, scale: [number, number, number], kit = FANTASY): WeltTeil => ({ kit, model, pos: [x, y, z], scale, from: 'bruecke', solid: false });
/** Die Bohle ist 1 × 0,06 × 1 groß. */
const bretter = (d: Deck, dick = DICKE): WeltTeil => teil('planks', (d.x0 + d.x1) / 2, d.oben - dick, (d.z0 + d.z1) / 2, [d.x1 - d.x0, dick / 0.06, d.z1 - d.z0]);
const pfahl = (x: number, unten: number, z: number, oben: number, dick = 1.6): WeltTeil => teil('pillar-wood', x, unten, z, [dick, oben - unten, dick]);

/** Zeichnung von Brücken, Plattformen, Treppen und Geländern. */
export function urwaldTeile(): WeltTeil[] {
  const boden = (d: Deck) => (d.x0 > 900 ? STUFE.hoch : STUFE.tal);
  const decks = PLATTFORMEN_REGEN.flatMap((d) => {
    // In Streifen, damit die Bretter nicht zu einer glatten Fläche gestreckt werden.
    const n = Math.max(1, Math.round((d.z1 - d.z0) / 3));
    const streifen = Array.from({ length: n }, (_, i) => bretter({ ...d, z0: d.z0 + ((d.z1 - d.z0) * i) / n + 0.01, z1: d.z0 + ((d.z1 - d.z0) * (i + 1)) / n - 0.01 }));
    const ecken = [d.x0 + 0.4, d.x1 - 0.4].flatMap((x) => [d.z0 + 0.4, d.z1 - 0.4].map((z) => pfahl(x, boden(d) - 0.4, z, d.oben - DICKE)));
    return [...streifen, ...ecken];
  });
  const treppen = STUFEN_ALLE.flatMap((s, i) => [
    bretter(s, 0.3),
    ...(i % 2 === 0 ? [s.z0, s.z1].map((z) => pfahl((s.x0 + s.x1) / 2, s.grund, z, s.oben + GELAENDER, 0.7)) : []),
  ]);
  const gelaender = GELAENDER_REGEN.flatMap(([x0, z0, x1, z1, y]) => {
    const lang = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(lang / 3));
    return [
      teil('planks', (x0 + x1) / 2, y + GELAENDER - 0.1, (z0 + z1) / 2, [Math.abs(x1 - x0) || 0.12, 1.6, Math.abs(z1 - z0) || 0.12]),
      ...Array.from({ length: n + 1 }, (_, i) => pfahl(x0 + ((x1 - x0) * i) / n, y - 0.05, z0 + ((z1 - z0) * i) / n, y + GELAENDER, 0.7)),
    ];
  });
  // Dach auf dem mittleren Baumhaus.
  const haus = PLATTFORMEN_REGEN[1]!;
  const dach = [
    ...[haus.x0 + 1.5, haus.x1 - 1.5].flatMap((x) => [haus.z0 + 1.5, haus.z1 - 1.5].map((z) => pfahl(x, haus.oben, z, haus.oben + 3.2, 1.2))),
    teil('roof-point', 725, haus.oben + 3.1, 2476, [8.5, 3.4, 10]),
  ];
  return [...haengeTeile(REGENBRUECKEN), ...decks, ...treppen, ...gelaender, ...dach];
}

// ---------- Regenschauer ----------

/** Ein Schauer alle vier Minuten für eine Minute, auf allen Geräten zur selben Zeit; rein zur Ansicht und zum Hören. */
export const SCHAUER = { takt: 240_000, dauer: 60_000 } as const;
export const schauerAktiv = (ms: number): boolean => ms % SCHAUER.takt < SCHAUER.dauer;
/** Fläche des Schauers: über dem Becken, am Kesselrand läuft er aus. */
export const SCHAUER_WIRKUNG = { id: 'regenwald-schauer', a: 'regen', p: [760, 10, 2380], r: 420 } as const;
