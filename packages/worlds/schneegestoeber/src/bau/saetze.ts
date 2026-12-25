import type { Rise, Skin, Trim } from './teile';

/*
 * Bausätze: wenige wiederverwendete Bauten in eigenen Koordinaten. Mitte im Ursprung, Höhe 0 = Fußboden, Eingang nach +z. Alles ist
 * frei erfunden und bildet nichts nach. Maße: Türen mindestens 1,5 m breit und 2,1 m hoch, Fenster ab 1 m Brüstung (man wirft
 * hindurch, steigt aber nicht ein), Rampen 1,5 m breit.
 */

export type KitId = 'huette' | 'scheune' | 'fachwerk' | 'turm' | 'ruine' | 'hoehle' | 'wasserfall' | 'gasthof' | 'haeusle' | 'burgrest' | 'pferch' | 'schloss' | 'quelle' | 'geruest' | 'sprungturm';
/** Parcours-Bausätze: Wege nach oben, die nur Menschen gehen; Bots laufen außen vorbei. */
export const PARCOURS = ['geruest', 'sprungturm'] as const;
export const isParcours = (kit: string): boolean => (PARCOURS as readonly string[]).includes(kit);

/** Bauteil des Bausatzes; `y0 <= 0` reicht am Hang bis unter das Gelände. */
export interface KitPart {
  /** Sprungfeder und Laufwand (`teile.ts`). */
  bounce?: number;
  run?: boolean;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y0: number;
  y1: number;
  up?: Rise;
  lo?: number;
  skin: Skin;
  snow?: boolean;
  /** Folgt dem Gelände: Höhen zählen vom Boden unter der Mitte des Teils (Mauern im Hof). */
  land?: boolean;
  /** Welcher Gebäudeteil (`Kit.mods`) die Höhe 0 festlegt. */
  mod?: number;
}

export interface KitSpot {
  x: number;
  z: number;
  y: number;
  /** Auf dem Gelände statt auf dem Fußboden. */
  land?: boolean;
  mod?: number;
}

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface Kit {
  id: KitId;
  /** Grundriss für Abstände und Sockel (halbe Kantenlängen). */
  hw: number;
  hd: number;
  /** Gebäudeteile mit eigener Fußbodenhöhe; ohne Angabe gilt der ganze Grundriss. */
  mods?: readonly Rect[];
  parts: readonly KitPart[];
  trims: readonly (Trim & { mod?: number })[];
  /** Leitern: Punkt an der Wand, Richtung von ihr weg, unten und oben. */
  ladders?: readonly { x: number; z: number; out: Rise; y0: number; y1: number; mod?: number }[];
  /** Plätze für Funde. */
  loot: readonly KitSpot[];
  /** Türen: Mitte der Schwelle an der Außenwand und Richtung nach draußen; dort setzt `orte.ts` eine Rampe an. */
  doors: readonly { x: number; z: number; out: Rise; w: number; y?: number; mod?: number }[];
  /** Funde hier sind besser als am übrigen Ort. */
  fine: boolean;
}

type Hole = readonly [from: number, to: number, low: number, high: number];

/** Wand mit Öffnungen, längs x (`along = 'x'`) oder z, Mitte bei `at`. */
function wall(along: 'x' | 'z', at: number, from: number, to: number, y0: number, y1: number, holes: readonly Hole[], skin: Skin, thick = 0.3): KitPart[] {
  const out: KitPart[] = [];
  const add = (a: number, b: number, lo: number, hi: number): void => {
    if (b - a < 0.01 || hi - lo < 0.01) return;
    out.push(along === 'x' ? { x0: a, x1: b, z0: at - thick / 2, z1: at + thick / 2, y0: lo, y1: hi, skin } : { x0: at - thick / 2, x1: at + thick / 2, z0: a, z1: b, y0: lo, y1: hi, skin });
  };
  let x = from;
  for (const [a, b, lo, hi] of holes) {
    add(x, a, y0, y1);
    add(a, b, y0, y0 + lo);
    add(a, b, y0 + hi, y1);
    x = b;
  }
  add(x, to, y0, y1);
  return out;
}

const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, skin: Skin, more: Partial<KitPart> = {}): KitPart => ({ x0, x1, z0, z1, y0, y1, skin, ...more });
const ramp = (x0: number, x1: number, z0: number, z1: number, lo: number, y1: number, up: Rise, skin: Skin, more: Partial<KitPart> = {}): KitPart => ({ x0, x1, z0, z1, y0: lo - 0.12, lo, y1, up, skin, ...more });

/** Satteldach aus zwei Keilen; First längs x oder z. */
function roof(along: 'x' | 'z', hw: number, hd: number, y: number, rise: number, over = 0.45): KitPart[] {
  const [w, d] = [hw + over, hd + over];
  const lo = y + 0.18;
  return along === 'x'
    ? [ramp(-w, w, -d, 0, lo, y + rise, 1, 'dach', { y0: y, snow: true }), ramp(-w, w, 0, d, lo, y + rise, 3, 'dach', { y0: y, snow: true })]
    : [ramp(-w, 0, -d, d, lo, y + rise, 0, 'dach', { y0: y, snow: true }), ramp(0, w, -d, d, lo, y + rise, 2, 'dach', { y0: y, snow: true })];
}

/** Holme und Sprossen einer Leiter vor einer Wand (nur Bild). */
function rungs(x: number, z: number, out: Rise, y0: number, y1: number): Trim[] {
  const [nx, nz] = [out === 0 ? 1 : out === 2 ? -1 : 0, out === 1 ? 1 : out === 3 ? -1 : 0];
  const [tx, tz] = [-nz, nx];
  const at = (side: number, y: number): [number, number, number] => [x + nx * 0.14 + tx * side, y, z + nz * 0.14 + tz * side];
  const steps = Math.floor((y1 - y0) / 0.4);
  return [
    bar(at(-0.3, y0), at(-0.3, y1 + 0.3), 0.09, 'holz'), bar(at(0.3, y0), at(0.3, y1 + 0.3), 0.09, 'holz'),
    ...Array.from({ length: steps }, (_, i) => bar(at(-0.3, y0 + 0.4 * (i + 1)), at(0.3, y0 + 0.4 * (i + 1)), 0.07, 'holz')),
  ];
}

const slab = (hw: number, hd: number): KitPart => box(-hw, hw, -hd, hd, -0.2, 0, 'boden');

const bar = (a: Trim['a'], b: Trim['b'], w: number, skin: Skin): Trim => ({ a, b, w, skin });
/** Rahmen um eine Öffnung auf der Außenseite der Wand (`face` = Lage der Wandfläche). */
function frame(along: 'x' | 'z', face: number, [a, b, lo, hi]: Hole, y: number, skin: Skin): Trim[] {
  const p = (u: number, v: number): readonly [number, number, number] => (along === 'x' ? [u, v, face] : [face, v, u]);
  const out = [bar(p(a - 0.07, y + hi), p(b + 0.07, y + hi), 0.14, skin), bar(p(a, y + lo), p(a, y + hi), 0.14, skin), bar(p(b, y + lo), p(b, y + hi), 0.14, skin)];
  if (lo > 0.2) out.push(bar(p(a - 0.12, y + lo), p(b + 0.12, y + lo), 0.18, skin));
  return out;
}

/** Laterne unter der Decke: macht Innenräume von draußen erkennbar. */
const lamp = (x: number, y: number, z: number): Trim[] => [bar([x, y, z], [x, y - 0.28, z], 0.24, 'glut'), bar([x, y + 0.4, z], [x, y, z], 0.05, 'dunkel')];

/* ---------- Möbel: Deckung und Blickfang, für Regeln und Bild dieselben Kästen ---------- */

/** Tisch auf einem Mittelfuß: Bälle fliegen darunter hindurch, darauf steigt man nicht. */
const table = (x0: number, x1: number, z0: number, z1: number, y = 0): KitPart[] => {
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  return [box(x0, x1, z0, z1, y + 0.72, y + 0.84, 'holz'), box(x - 0.22, x + 0.22, z - 0.22, z + 0.22, y, y + 0.72, 'dunkel')];
};
/** Bank: niedrig genug, um darüberzusteigen. */
const bench = (x0: number, x1: number, z0: number, z1: number, y = 0): KitPart => box(x0, x1, z0, z1, y, y + 0.44, 'holz');
/** Zwei Kisten übereinander, die obere kleiner. */
const crates = (x0: number, x1: number, z0: number, z1: number, y = 0): KitPart[] => [box(x0, x1, z0, z1, y, y + 0.85, 'kiste'), box(x0 + 0.12, x1 - 0.2, z0 + 0.16, z1 - 0.12, y + 0.85, y + 1.45, 'kiste')];
/** Bett mit heller Decke. */
const bed = (x0: number, x1: number, z0: number, z1: number, y = 0): KitPart[] => [box(x0, x1, z0, z1, y, y + 0.5, 'dunkel'), box(x0 + 0.08, x1 - 0.08, z0 + 0.08, z1 - 0.08, y + 0.5, y + 0.72, 'weiss')];

/* ---------- Hütte: ein Raum, eine Tür, drei Fenster ---------- */

function huette(): Kit {
  const [hw, hd, h] = [3.4, 2.9, 2.6];
  const door: Hole = [-0.8, 0.8, 0, 2.1];
  const back: Hole = [-0.9, 0.9, 1, 2];
  const side: Hole = [-0.7, 0.7, 1, 2];
  const [x, z] = [hw - 0.15, hd - 0.15];
  return {
    id: 'huette', hw, hd, fine: false,
    parts: [
      slab(hw, hd), ...wall('x', z, -hw, hw, 0, h, [door], 'holz'), ...wall('x', -z, -hw, hw, 0, h, [back], 'holz'), ...wall('z', x, -z + 0.15, z - 0.15, 0, h, [side], 'holz'),
      ...wall('z', -x, -z + 0.15, z - 0.15, 0, h, [side], 'holz'), ...roof('x', hw, hd, h, 1.9),
      ...bed(-3.05, -2.15, -2.55, -0.9), box(2.3, 3.1, -2.6, -1.9, 0, 1.5, 'stein'), ...table(-3.1, -2.2, 1.2, 2.6), bench(-1.95, -1.6, 1.3, 2.6), ...crates(2.2, 3.05, 1.75, 2.55),
    ],
    trims: [
      ...frame('x', hd, door, 0, 'dunkel'), ...frame('x', -hd, back, 0, 'weiss'), ...frame('z', hw, side, 0, 'weiss'), ...frame('z', -hw, side, 0, 'weiss'),
      // Vorstehende Balkenköpfe an den Ecken und Fugen der Balkenlagen.
      ...[-1, 1].flatMap((sx) => [-1, 1].flatMap((sz) => [0.3, 0.9, 1.5, 2.1].map((y) => bar([sx * (hw - 0.3), y, sz * (hd - 0.15)], [sx * (hw + 0.22), y, sz * (hd - 0.15)], 0.24, 'dunkel')))),
      bar([2.7, 1.5, -2.25], [2.7, 5, -2.25], 0.5, 'stein'), bar([2.7, 0.3, -1.93], [2.7, 0.75, -1.93], 0.4, 'glut'), ...lamp(0, 2.2, 0),
    ],
    loot: [{ x: 1.6, z: 1.4, y: 0 }, { x: -1.4, z: -1.6, y: 0 }],
    doors: [{ x: 0, z: hd, out: 1, w: 1.6 }],
  };
}

/* ---------- Scheune: zwei Tore, Heuboden mit Rampe ---------- */

function scheune(): Kit {
  const [hw, hd, h] = [4.6, 6.6, 4.9];
  const gate: Hole = [-1.7, 1.7, 0, 2.6];
  const hatch: Hole = [-1.7, 1.7, 0, 2.6];
  const loft: Hole = [-1, 1, 3.8, 4.75];
  const low: Hole = [2.2, 4, 1, 2];
  const high: Hole = [-5, -3.4, 3.8, 4.75];
  const [x, z] = [hw - 0.15, hd - 0.15];
  const front = wall('x', z, -hw, hw, 0, h, [gate], 'rot');
  // Die Luke des Heubodens sitzt über dem hinteren Tor.
  const rear = [...wall('x', -z, -hw, hw, 0, 3.1, [hatch], 'rot'), ...wall('x', -z, -hw, hw, 3.1, h, [[-1, 1, 0.8, 1.65]], 'rot')];
  return {
    id: 'scheune', hw, hd, fine: false,
    parts: [
      slab(hw, hd), ...front, ...rear, ...wall('z', x, -z + 0.15, z - 0.15, 0, h, [high, low], 'rot'), ...wall('z', -x, -z + 0.15, z - 0.15, 0, h, [high], 'rot'), ...roof('z', hw, hd, h, 3, 0.5),
      // Heuboden über der hinteren Hälfte, Rampe an der Westwand.
      box(-4.3, 4.3, -6.3, -0.8, 2.7, 2.9, 'boden'), ramp(-4.3, -2.7, -0.8, 4.6, 0, 2.9, 3, 'boden'),
      box(-1.4, 0.2, -1.6, -0.9, 2.9, 3.7, 'heu'), box(1.6, 4.3, -1.6, -0.9, 2.9, 3.7, 'heu'),
      box(2, 2.95, 4.5, 5.8, 0, 1.1, 'heu'), box(2.95, 4.3, 4.6, 6, 0, 1.3, 'heu'), box(3, 4.2, 4.7, 5.8, 1.3, 2.2, 'heu'), box(-4.3, -2.9, -5.4, -4, 0, 1.3, 'heu'),
      ...crates(3.1, 4.2, -6, -5), ...table(3.4, 4.25, -2.8, -0.9), bench(2.85, 3.2, -2.6, -1.1), box(-1.1, 0.1, -0.7, 0.2, 0, 0.9, 'heu'),
    ],
    trims: [
      ...frame('x', hd, gate, 0, 'weiss'), ...frame('x', -hd, hatch, 0, 'weiss'), ...frame('x', -hd, loft, 0.1, 'weiss'), ...frame('z', hw, low, 0, 'weiss'), ...frame('z', hw, high, 0, 'weiss'), ...frame('z', -hw, high, 0, 'weiss'),
      // Offene Torflügel mit Andreaskreuz.
      ...[-1, 1].flatMap((s) => [bar([s * 1.8, 0.1, hd + 0.08], [s * 3.4, 2.5, hd + 0.08], 0.12, 'weiss'), bar([s * 3.4, 0.1, hd + 0.08], [s * 1.8, 2.5, hd + 0.08], 0.12, 'weiss'), bar([s * 3.45, 0, hd + 0.08], [s * 3.45, 2.6, hd + 0.08], 0.12, 'weiss'), bar([s * 1.8, 2.55, hd + 0.08], [s * 3.5, 2.55, hd + 0.08], 0.12, 'weiss')]),
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => bar([sx * hw, 0, sz * hd], [sx * hw, h, sz * hd], 0.2, 'weiss'))),
      ...lamp(0, 2.5, -3.4), ...lamp(0, 4.6, 2), ...rungs(0.9, -0.8, 1, 0, 2.9),
    ],
    ladders: [{ x: 0.9, z: -0.8, out: 1, y0: 0, y1: 2.9 }],
    loot: [{ x: 1.2, z: -4.6, y: 0 }, { x: 0, z: 4.6, y: 0 }, { x: 3, z: -4.4, y: 2.9 }, { x: -2.6, z: -5, y: 2.9 }],
    doors: [{ x: 0, z: hd, out: 1, w: 3.4 }, { x: 0, z: -hd, out: 3, w: 3.4 }],
  };
}

/* ---------- Fachwerkhaus: zwei Geschosse, zwei Türen ---------- */

function fachwerk(): Kit {
  const [hw, hd] = [4.8, 4.1];
  const [f, h] = [2.9, 5.5];
  const door: Hole = [-2.2, -0.6, 0, 2.1];
  const rear: Hole = [1.6, 3.2, 0, 2.1];
  const south: Hole = [1.6, 3.2, 1, 2.1];
  const east: Hole = [-1, 0.6, 1, 2.1];
  const up1: Hole = [-2.4, -0.8, 1, 2.1];
  const up2: Hole = [1.2, 2.8, 1, 2.1];
  const [x, z] = [hw - 0.15, hd - 0.15];
  const [ix, iz] = [hw - 0.3, hd - 0.3];
  const upper = h - f;
  const posts = [-hw, -2.6, -0.4, 1.2, 3.4, hw];
  const face = (s: number): number => s * (hd + 0.02);
  return {
    id: 'fachwerk', hw, hd, fine: false,
    parts: [
      slab(hw, hd),
      ...wall('x', z, -hw, hw, 0, f, [door, south], 'putz'), ...wall('x', -z, -hw, hw, 0, f, [rear], 'putz'), ...wall('z', x, -iz, iz, 0, f, [east], 'putz'), ...wall('z', -x, -iz, iz, 0, f, [], 'putz'),
      ...wall('x', z, -hw, hw, f, h, [up1, up2], 'putz'), ...wall('x', -z, -hw, hw, f, h, [up1, up2], 'putz'), ...wall('z', x, -iz, iz, f, h, [east], 'putz'), ...wall('z', -x, -iz, iz, f, h, [[-0.4, 1.2, 1, 2.1]], 'putz'),
      // Trennwand mit Durchgang, Rampe an der Westwand, Decke mit Treppenloch darüber.
      ...wall('z', 0.6, -iz, iz, 0, 2.7, [[0.2, 1.9, 0, 2.2]], 'putz', 0.2),
      ramp(-ix, -3, -1.8, 3, 0, f, 3, 'boden'),
      box(-2.85, ix, -iz, iz, 2.7, f, 'boden'), box(-ix, -2.85, -iz, -1.8, 2.7, f, 'boden'), box(-ix, -2.85, 2.2, iz, 2.7, f, 'boden'),
      ...roof('x', hw, hd, h, 3.1),
      // Unten Stube mit Ofen, Tisch und Bank, daneben Vorräte; oben Bett, Truhe und Tisch.
      ...table(2.3, 3.7, -1.9, -0.9), bench(2.4, 3.6, -0.65, -0.3), box(0.8, 1.6, 2.75, 3.75, 0, 1.7, 'stein'), ...crates(-0.45, 0.4, -3.75, -2.95),
      box(1.2, 2.8, 2.6, 3.4, f, f + 0.8, 'dunkel'), ...bed(3.5, 4.45, -3.75, -1.9, f), ...table(-0.7, 0.8, -1.5, -0.6, f), bench(-0.6, 0.7, -0.35, 0, f),
    ],
    trims: [
      ...[-1, 1].flatMap((s) => [
        ...posts.map((p) => bar([p, 0, face(s)], [p, h, face(s)], 0.2, 'dunkel')),
        ...[0.12, f - 0.05, h - 0.1].map((y) => bar([-hw, y, face(s)], [hw, y, face(s)], 0.22, 'dunkel')),
        bar([-hw, f, face(s)], [-2.6, h - 0.2, face(s)], 0.15, 'dunkel'), bar([hw, f, face(s)], [3.4, h - 0.2, face(s)], 0.15, 'dunkel'), bar([-0.4, h - 0.2, face(s)], [1.2, f, face(s)], 0.15, 'dunkel'),
        ...[-hd, -1.4, 1.4, hd].map((p) => bar([s * (hw + 0.02), 0, p], [s * (hw + 0.02), h, p], 0.2, 'dunkel')),
        ...[0.12, f - 0.05, h - 0.1].map((y) => bar([s * (hw + 0.02), y, -hd], [s * (hw + 0.02), y, hd], 0.22, 'dunkel')),
        bar([s * (hw + 0.02), f, -hd], [s * (hw + 0.02), h - 0.2, -1.4], 0.15, 'dunkel'), bar([s * (hw + 0.02), f, hd], [s * (hw + 0.02), h - 0.2, 1.4], 0.15, 'dunkel'),
      ]),
      ...frame('x', hd + 0.02, south, 0, 'weiss'), ...frame('x', hd + 0.02, up1, f, 'weiss'), ...frame('x', hd + 0.02, up2, f, 'weiss'), ...frame('x', -hd - 0.02, up1, f, 'weiss'), ...frame('x', -hd - 0.02, up2, f, 'weiss'),
      ...frame('x', hd + 0.02, door, 0, 'rot'), ...frame('x', -hd - 0.02, rear, 0, 'rot'), ...frame('z', hw + 0.02, east, 0, 'weiss'), ...frame('z', hw + 0.02, east, f, 'weiss'),
      bar([2.4, h + 1, -1.6], [2.4, h + 3.6, -1.6], 0.7, 'stein'), bar([1.2, 0.3, 2.8], [1.2, 0.8, 2.8], 0.4, 'glut'), ...lamp(-1.2, 2.4, 0.6), ...lamp(2.6, 2.4, 1), ...lamp(0.4, h - 0.45, 0),
    ],
    loot: [{ x: -1, z: -2.6, y: 0 }, { x: 3.4, z: 2.6, y: 0 }, { x: -1, z: 2.4, y: f }, { x: 2.4, z: -2.6, y: f }],
    doors: [{ x: -1.4, z: hd, out: 1, w: 1.6 }, { x: 2.4, z: -hd, out: 3, w: 1.6 }],
  };
}

/* ---------- Turm: drei Geschosse und eine offene Plattform ---------- */

const STOREY = 3;

/** Turm mit `floors` Geschossen über dem Erdgeschoss; Rampen abwechselnd an West- und Ostwand. */
function tower(hw: number, floors: number, skin: Skin, ruined = false): KitPart[] {
  const t = 0.4;
  const i = hw - t;
  const c = hw - t / 2;
  const slit: Hole = [-0.55, 0.55, 1, 2.2];
  const parts: KitPart[] = [box(-hw, hw, -hw, hw, -0.2, 0, 'boden')];
  const [low, high] = [i - 0.65, -i + 1.15];
  for (let f = 0; f < floors; f += 1) {
    const y = f * STOREY;
    const y1 = y + STOREY;
    parts.push(...wall('x', c, -hw, hw, y, y1, [f === 0 ? [-0.8, 0.8, 0, 2.2] : slit], skin, t), ...wall('x', -c, -hw, hw, y, y1, [slit], skin, t), ...wall('z', c, -i, i, y, y1, [slit], skin, t), ...wall('z', -c, -i, i, y, y1, [slit], skin, t));
    // Gerade Geschosse: Rampe im Westen nach Norden, ungerade im Osten nach Süden.
    const west = f % 2 === 0;
    const [x0, x1] = west ? [-i, -i + 1.5] : [i - 1.5, i];
    parts.push(west ? ramp(x0, x1, high, low, y, y1, 3, 'boden') : ramp(x0, x1, -low, -high, y, y1, 1, 'boden'));
    const hole = 0.18 * (low - high);
    const [h0, h1] = west ? [high, low - hole] : [-low + hole, -high];
    const [inner0, inner1] = west ? [-i + 1.65, i] : [-i, i - 1.65];
    parts.push(box(inner0, inner1, -i, i, y1 - 0.2, y1, 'boden'));
    const [s0, s1] = west ? [-i, -i + 1.65] : [i - 1.65, i];
    parts.push(box(s0, s1, -i, h0, y1 - 0.2, y1, 'boden'), box(s0, s1, h1, i, y1 - 0.2, y1, 'boden'));
  }
  // Brüstung mit Zinnen: Deckung im Hocken, Werfen über die niedrigen Stellen.
  const y = floors * STOREY;
  for (const [n, s] of [-1, 1].entries()) {
    const gap = ruined && n === 0;
    parts.push(box(-hw, gap ? 0.8 : hw, s * c - t / 2, s * c + t / 2, y, y + 0.9, skin), box(s * c - t / 2, s * c + t / 2, -i, i, y, y + 0.9, skin));
    for (const m of [-hw + 0.5, 0, hw - 0.5]) {
      if (gap && m > 0) continue;
      parts.push(box(m - 0.5, m + 0.5, s * c - t / 2, s * c + t / 2, y + 0.9, y + 1.7, skin, { snow: true }));
      if (Math.abs(m) < 0.1 && !gap) parts.push(box(s * c - t / 2, s * c + t / 2, m - 0.5, m + 0.5, y + 0.9, y + 1.7, skin, { snow: true }));
    }
  }
  return parts;
}

function turm(): Kit {
  const hw = 3.6;
  const door: Hole = [-0.8, 0.8, 0, 2.2];
  return {
    id: 'turm', hw, hd: hw, fine: true,
    parts: [...tower(hw, 3, 'stein'), ...table(1.6, 3, -2.7, -1.7), bench(1.7, 2.9, -1.45, -1.1), ...crates(-0.6, 0.35, 2.2, 3.1, STOREY), ...crates(-0.4, 0.55, -3.1, -2.2, 2 * STOREY)],
    trims: [
      ...frame('x', hw, door, 0, 'dunkel'), ...[0, 1, 2].flatMap((f) => lamp(0, f * STOREY + 2.5, 0)),
      ...[3, 6, 9].flatMap((y) => [-1, 1].flatMap((s) => [bar([-hw, y, s * hw], [hw, y, s * hw], 0.22, 'putz'), bar([s * hw, y, -hw], [s * hw, y, hw], 0.22, 'putz')])),
      bar([2.9, 9, -2.9], [2.9, 13.5, -2.9], 0.12, 'dunkel'), bar([2.9, 13.2, -2.85], [2.9, 13.2, -1.2], 0.5, 'rot'),
      // Leiter an der Rückwand bis über die Brüstung.
      ...rungs(1.7, -hw, 3, -0.6, 3 * STOREY + 0.9),
    ],
    ladders: [{ x: 1.7, z: -hw, out: 3, y0: -3, y1: 3 * STOREY + 0.9 }],
    loot: [{ x: 0.4, z: 0.4, y: 0 }, { x: -1.6, z: -2.2, y: STOREY }, { x: 0.6, z: 0.6, y: 2 * STOREY }, { x: 1.4, z: -1.4, y: 3 * STOREY }, { x: 1.2, z: 1.6, y: 3 * STOREY }],
    doors: [{ x: 0, z: hw, out: 1, w: 1.6 }],
  };
}

/* ---------- Ruine: Mauerring auf dem Berg, Hof, Bergfried, dachlose Halle, Wehrgang ---------- */

const shift = (list: readonly KitPart[], x: number, z: number, mod: number): KitPart[] => list.map((p) => ({ ...p, mod, x0: p.x0 + x, x1: p.x1 + x, z0: p.z0 + z, z1: p.z1 + z }));

function ruine(): Kit {
  const [hw, hd] = [14, 28];
  const t = 0.7;
  const parts: KitPart[] = [];
  /** Mauerzug aus kurzen Stücken wechselnder Höhe; jedes steht auf dem Gelände unter ihm. */
  const run = (along: 'x' | 'z', at: number, from: number, heights: readonly number[], len = 4): void => {
    heights.forEach((h, i) => {
      if (h <= 0) return;
      const [a, b] = [from + i * len, from + (i + 1) * len];
      parts.push(along === 'x' ? box(a, b, at - t, at + t, 0, h, 'stein', { land: true, snow: true }) : box(at - t, at + t, a, b, 0, h, 'stein', { land: true, snow: true }));
    });
  };
  // Ring (0 = Lücke): Tor im Süden, Breschen im Osten, Westen und Norden.
  run('x', hd - t, -hw, [4.2, 5, 4.4, 3.2, 5.2, 0, 3]);
  run('x', -hd + t, -hw, [3, 2, 0, 3.2, 4.4, 4.8, 4]);
  run('z', hw - t, -hd + 2 * t, [4.6, 4, 2.4, 0, 1.7, 3.2, 4.4, 4.4, 3.8, 0, 2.6, 4, 3.6], 4.08);
  run('z', -hw + t, -hd + 2 * t, [3.6, 4.6, 4.8, 3.6, 1.6, 0, 2.2, 3.8, 4.6, 4.2, 2.8, 1.5, 3.6], 4.08);
  // Torpfeiler
  parts.push(box(4.6, 6, hd - 2.6, hd + 0.6, 0, 6.4, 'stein', { land: true, snow: true }), box(10, 11.4, hd - 2.6, hd + 0.6, 0, 6.4, 'stein', { land: true, snow: true }), box(4.6, 11.4, hd - 1.9, hd - 0.2, 4.2, 5.4, 'stein', { land: true, snow: true }));
  // Bergfried im Norden, Tür zum Hof
  parts.push(...shift(tower(4.2, 3, 'stein', true), -4, -13, 1));
  // Dachlose Halle im Süden: Mauern mit Fenstern, eine Ecke eingestürzt
  const hall = [
    ...wall('x', 5, -5, 5, 0, 3.4, [[-3, -1.4, 1, 2.2], [1.4, 3, 0, 2.4]], 'stein', 0.6), ...wall('x', -5, -5, 2.2, 0, 3, [[-3.4, -1.6, 0, 2.4]], 'stein', 0.6),
    ...wall('z', -5, -4.7, 4.7, 0, 3.8, [[-0.8, 0.8, 1, 2.2]], 'stein', 0.6), ...wall('z', 5, -1.8, 4.7, 0, 2.6, [[0.6, 2.2, 1, 2]], 'stein', 0.6),
    box(4.4, 5.3, -3.6, -1.8, 0, 1.4, 'stein', { snow: true }), box(-2, -1, 0.5, 3, 0, 1.1, 'stein', { snow: true }),
  ];
  parts.push(...shift(hall, 5.6, 9, 2));
  // Wehrgang an der Westmauer des Hofs: Plattform mit Rampe
  parts.push(box(-hw + 2 * t, -10.2, 4, 14, 0, 2.2, 'boden', { mod: 3 }), box(-10.4, -10.2, 4, 10, 2.2, 3, 'holz', { mod: 3 }));
  // Hof: Brunnen, Mauerstümpfe, gefallene Quader
  parts.push(
    // Der Brunnen ist abgedeckt und damit massiv: In einem offenen Schacht bliebe man stecken.
    box(1.2, 3.4, -4.2, -1.8, 0, 0.9, 'stein', { land: true }), box(1.5, 3.1, -3.9, -2.1, 0.9, 1, 'dunkel', { land: true }),
    box(-11, -7.6, -3.6, -2.8, 0, 1.6, 'stein', { land: true, snow: true }), box(7.4, 8.2, -9, -4.6, 0, 2, 'stein', { land: true, snow: true }), box(3.6, 7.4, -9, -8.2, 0, 1.4, 'stein', { land: true, snow: true }),
    box(-7.6, -6.2, 9, 10.2, 0, 1.5, 'stein', { land: true, snow: true }), box(-5, -3.8, 19.4, 20.8, 0, 1.3, 'stein', { land: true, snow: true }), box(7, 8.4, -21, -19.6, 0, 1.5, 'stein', { land: true, snow: true }), box(2, 3.2, 19.6, 20.4, 0, 1.1, 'stein', { land: true, snow: true }),
  );
  const [tx, tz] = [-4, -13];
  return {
    id: 'ruine', hw, hd, fine: true, parts,
    mods: [{ x0: -hw, x1: hw, z0: -hd, z1: hd }, { x0: tx - 4.2, x1: tx + 4.2, z0: tz - 4.2, z1: tz + 4.2 }, { x0: 0.6, x1: 10.6, z0: 4, z1: 14 }, { x0: -hw + 2 * t, x1: -10.2, z0: 4, z1: 14 }],
    trims: [
      // Brunnengestell im Hof, Laternen im Turm, Fahne auf der Plattform.
      ...[bar([1.4, -0.6, -3], [1.4, 2.3, -3], 0.14, 'dunkel'), bar([3.2, -0.6, -3], [3.2, 2.3, -3], 0.14, 'dunkel'), bar([1.2, 2.3, -3], [3.4, 2.3, -3], 0.18, 'dunkel')].map((b) => ({ ...b, mod: 2 })),
      ...[...[0, 1, 2].flatMap((f) => lamp(tx, f * STOREY + 2.5, tz)), bar([tx + 3.6, 9, tz + 3.6], [tx + 3.6, 14, tz + 3.6], 0.14, 'dunkel'), bar([tx + 3.6, 13.6, tz + 3.5], [tx + 3.6, 13.6, tz + 1.4], 0.7, 'rot')].map((b) => ({ ...b, mod: 1 })),
    ],
    loot: [
      ...([[1.6, -1.4, 3], [1.2, 1.8, 3], [0.4, 0, 2], [0.4, 0, 1], [0.4, 0.4, 0]] as const).map(([x, z, f]) => ({ x: tx + x, z: tz + z, y: f * STOREY, mod: 1 })),
      { x: 2.2, z: 11, y: 0, land: true }, { x: 8.6, z: 12, y: 0, land: true }, { x: 7, z: 7, y: 0, land: true }, { x: -11.4, z: 6, y: 2.2, mod: 3 }, { x: -11.4, z: 11, y: 2.2, mod: 3 },
      { x: 5.6, z: -7, y: 0, land: true }, { x: 9.6, z: -22, y: 0, land: true }, { x: -9, z: 23, y: 0, land: true }, { x: 9, z: 22, y: 0, land: true }, { x: 5, z: -14, y: 0, land: true },
    ],
    doors: [{ x: tx, z: tz + 4.2, out: 1, w: 1.6, mod: 1 }, { x: -11.4, z: 14, out: 1, w: 2.4, y: 2.2, mod: 3 }],
  };
}

/* ---------- Felsbauten aus einem Plan: `#` Fels, `.` Gang ---------- */

const CELL = 2;
const wobble = (i: number, j: number): number => {
  const v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/** Fels nach Plan: Säulen aus Fels, darüber eine Decke; je Feld etwas andere Höhe, damit es kein Klotz wird. */
function rock(plan: readonly string[], clear: number, height: (i: number, j: number) => number): KitPart[] {
  const [w, d] = [plan[0]!.length, plan.length];
  const out: KitPart[] = [];
  for (let j = 0; j < d; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const c = plan[j]![i];
      if (c === ' ') continue;
      const [x0, z0] = [(i - w / 2) * CELL, (j - d / 2) * CELL];
      out.push(box(x0, x0 + CELL, z0, z0 + CELL, c === '#' ? 0 : clear, Math.round(height(i, j) * 10) / 10, 'fels', { snow: true }));
    }
  }
  return out;
}

/** Zwei Eingänge, ein Knick, eine Kammer. */
const CAVE = [
  '  ###   ',
  ' ###### ',
  '##...###',
  '##....#.',
  '##.##...',
  ' #.#####',
  ' #.### #',
  ' #.# #  ',
] as const;

function hoehle(): Kit {
  const [w, d] = [CAVE[0].length, CAVE.length];
  // In der Mitte am höchsten, zum Rand hin niedriger: ein Buckel statt eines Kastens.
  const parts = rock(CAVE, 2.7, (i, j) => 5.4 + wobble(i, j) * 1.2 - 0.42 * Math.hypot(i + 0.5 - w / 2, (j + 0.5 - d / 2) * 0.9) ** 1.35);
  return {
    id: 'hoehle', hw: w, hd: d, fine: true,
    parts: [...parts.map((p) => (p.y0 > 0 ? { ...p, y1: Math.max(p.y1, 3.5) } : { ...p, y1: Math.max(p.y1, 1.8) })), box(-1.6, -0.6, -4, -2.6, 0, 1, 'fels')],
    trims: [...lamp(-1, 2.6, -2.4), ...lamp(2.6, 2.6, -1)],
    loot: [{ x: -2.6, z: -2.6, y: 0, land: true }, { x: 0.6, z: -3, y: 0, land: true }, { x: 2.4, z: -1, y: 0, land: true }, { x: -3, z: 0.8, y: 0, land: true }],
    doors: [],
  };
}

/** Felswand mit Gang hinter dem Eis; `o` = Eisvorhang. */
const FALL = [
  ' ######### ',
  '###########',
  '..........#',
  '#..ooooo...',
] as const;

function wasserfall(): Kit {
  const [w, d] = [FALL[0].length, FALL.length];
  const top = (i: number, j: number): number => 12.6 - 0.32 * Math.abs(i + 0.5 - w / 2) ** 2 + wobble(i, j) * 1.6 - (j === 0 ? 1.4 : 0) - (j === 3 ? 1.2 : 0);
  const parts: KitPart[] = [];
  FALL.forEach((row, j) =>
    [...row].forEach((c, i) => {
      if (c === ' ') return;
      const [x0, z0] = [(i - w / 2) * CELL, (j - 4) * CELL];
      const y1 = Math.round(Math.max(3.6, top(i, j)) * 10) / 10;
      if (c === 'o') {
        // Gefrorener Vorhang: dünner als ein Feld, davor stürzt das Wasser.
        const depth = 0.7 + wobble(i, 7) * 0.7;
        parts.push(box(x0, x0 + CELL, z0, z0 + depth, 0, y1 - 0.9, 'eis'), box(x0, x0 + CELL, z0, z0 + 0.6, y1 - 0.9, y1, 'fels', { snow: true }));
      } else if (!(j === 3 && c === '.')) parts.push(box(x0, x0 + CELL, z0, z0 + CELL, c === '#' ? 0 : 2.8, y1, 'fels', { snow: true }));
    }),
  );
  // Becken: Felsen ringsum als Deckung
  const stones: readonly (readonly [number, number, number, number])[] = [[-7.4, 3, 1.9, 1.7], [-5.6, 6.4, 1.6, 1.2], [-1.8, 8.4, 2.2, 1.5], [3.4, 7.6, 1.8, 1.9], [6.6, 5, 1.6, 1.3], [7.8, 1.8, 2.2, 2.2]];
  for (const [x, z, s, h] of stones) parts.push(box(x - s / 2, x + s / 2, z - s / 2, z + s / 2, 0, h, 'fels', { land: true, snow: true }));
  return {
    id: 'wasserfall', hw: w, hd: 9, fine: true, parts, trims: [...lamp(-6, 2.7, -3), ...lamp(5, 2.7, -3)],
    loot: [{ x: -3, z: -3, y: 0, land: true }, { x: 0.5, z: -3, y: 0, land: true }, { x: 4, z: -3, y: 0, land: true }, { x: -4, z: 4.6, y: 0, land: true }, { x: 4.6, z: 3.4, y: 0, land: true }],
    doors: [],
  };
}

/* ---------- Gasthof: breiter Bau mit Gaststube, Balkon über der Tür und Zimmern ---------- */

function gasthof(): Kit {
  const [hw, hd] = [7.2, 4.6];
  const [f, h] = [2.9, 5.5];
  const door: Hole = [-0.9, 0.9, 0, 2.1];
  const rear: Hole = [4, 5.6, 0, 2.1];
  const west: Hole = [-4.9, -3.3, 1, 2.1];
  const east: Hole = [2.9, 4.9, 1, 2.1];
  const side: Hole = [-1, 0.8, 1, 2.1];
  const upDoor: Hole = [-0.8, 0.8, 0, 2.1];
  const [x, z] = [hw - 0.15, hd - 0.15];
  const [ix, iz] = [hw - 0.3, hd - 0.3];
  const face = (s: number): number => s * (hd + 0.02);
  return {
    id: 'gasthof', hw, hd, fine: false,
    parts: [
      slab(hw, hd),
      ...wall('x', z, -hw, hw, 0, f, [west, door, east], 'stein'), ...wall('x', -z, -hw, hw, 0, f, [west, rear], 'stein'), ...wall('z', x, -iz, iz, 0, f, [side], 'stein'), ...wall('z', -x, -iz, iz, 0, f, [], 'stein'),
      ...wall('x', z, -hw, hw, f, h, [west, upDoor, east], 'holz'), ...wall('x', -z, -hw, hw, f, h, [west, [2.9, 4.5, 1, 2.1]], 'holz'), ...wall('z', x, -iz, iz, f, h, [side], 'holz'), ...wall('z', -x, -iz, iz, f, h, [side], 'holz'),
      // Rampe an der Westwand wie im Fachwerkhaus, oben eine Trennwand mit Durchgang.
      ramp(-ix, -ix + 1.5, -1.8, 3, 0, f, 3, 'boden'),
      box(-ix + 1.65, ix, -iz, iz, 2.7, f, 'boden'), box(-ix, -ix + 1.65, -iz, -1.8, 2.7, f, 'boden'), box(-ix, -ix + 1.65, 2.2, iz, 2.7, f, 'boden'),
      ...wall('z', 2, -iz, iz, f, h, [[-0.9, 0.9, 0, 2.1]], 'putz', 0.2),
      // Balkon über der Haustür.
      box(-2.3, 2.3, hd, hd + 1.5, 2.7, f, 'boden'), box(-2.3, 2.3, hd + 1.35, hd + 1.5, f, f + 0.9, 'dunkel'), box(-2.3, -2.15, hd, hd + 1.35, f, f + 0.9, 'dunkel'), box(2.15, 2.3, hd, hd + 1.35, f, f + 0.9, 'dunkel'),
      ...roof('x', hw, hd, h, 3.4),
      // Unten Tresen, Ofen und zwei Tische, oben Betten und eine Truhe.
      box(-1.5, 2.2, -2.7, -2.1, 0, 1.1, 'dunkel'), box(5.9, 6.9, -1.6, -0.5, 0, 1.8, 'stein'), ...table(3.2, 4.8, 1.2, 2.2), bench(3.3, 4.7, 2.45, 2.8), bench(3.3, 4.7, 0.6, 0.95), ...table(-3.6, -2.2, 0.4, 1.4),
      ...bed(5.9, 6.85, -4.25, -2.4, f), ...bed(5.9, 6.85, 2.4, 4.25, f), box(-1.6, 0, -4.25, -3.5, f, f + 0.8, 'dunkel'),
    ],
    trims: [
      ...[-1, 1].flatMap((s) => [
        ...[f, h - 0.1].map((y) => bar([-hw, y, face(s)], [hw, y, face(s)], 0.24, 'dunkel')),
        ...[-hw, -2.6, 2.4, hw].map((p) => bar([p, f, face(s)], [p, h, face(s)], 0.2, 'dunkel')),
        ...[f, h - 0.1].map((y) => bar([s * (hw + 0.02), y, -hd], [s * (hw + 0.02), y, hd], 0.24, 'dunkel')),
      ]),
      ...[west, east].flatMap((o) => [...frame('x', hd + 0.02, o, 0, 'weiss'), ...frame('x', hd + 0.02, o, f, 'weiss')]), ...frame('x', -hd - 0.02, west, 0, 'weiss'), ...frame('x', -hd - 0.02, west, f, 'weiss'),
      ...frame('x', hd + 0.02, door, 0, 'rot'), ...frame('x', hd + 0.02, upDoor, f, 'rot'), ...frame('x', -hd - 0.02, rear, 0, 'rot'), ...frame('z', hw + 0.02, side, 0, 'weiss'), ...frame('z', hw + 0.02, side, f, 'weiss'), ...frame('z', -hw - 0.02, side, f, 'weiss'),
      bar([6.4, h + 0.6, -1], [6.4, h + 3.9, -1], 0.8, 'stein'), bar([5.88, 0.3, -1.05], [5.88, 0.8, -1.05], 0.4, 'glut'), ...lamp(-1, 2.4, 0), ...lamp(4, 2.4, 0), ...lamp(-1.5, h - 0.45, 0), ...lamp(4.4, h - 0.45, 0),
      // Laternen neben der Haustür.
      bar([-1.5, 1.9, hd + 0.2], [-1.5, 2.2, hd + 0.2], 0.24, 'glut'), bar([1.5, 1.9, hd + 0.2], [1.5, 2.2, hd + 0.2], 0.24, 'glut'),
    ],
    loot: [{ x: 0.4, z: -3.4, y: 0 }, { x: 2.4, z: 3.4, y: 0 }, { x: -3.8, z: -2.8, y: 0 }, { x: -2, z: 2.6, y: f }, { x: 4, z: 0, y: f }, { x: 0, z: hd + 0.6, y: f }],
    doors: [{ x: 0, z: hd, out: 1, w: 1.8 }, { x: 4.8, z: -hd, out: 3, w: 1.6 }],
  };
}

/* ---------- Weinberghäuschen: ein kleiner Raum aus Stein ---------- */

function haeusle(): Kit {
  const [hw, hd, h] = [2.3, 2.3, 2.5];
  const door: Hole = [-0.8, 0.8, 0, 2.1];
  const window: Hole = [-0.6, 0.6, 1, 1.9];
  const [x, z] = [hw - 0.15, hd - 0.15];
  return {
    id: 'haeusle', hw, hd, fine: false,
    parts: [
      slab(hw, hd), ...wall('x', z, -hw, hw, 0, h, [door], 'stein'), ...wall('x', -z, -hw, hw, 0, h, [window], 'stein'), ...wall('z', x, -z + 0.15, z - 0.15, 0, h, [window], 'stein'), ...wall('z', -x, -z + 0.15, z - 0.15, 0, h, [], 'stein'),
      ...roof('z', hw, hd, h, 1.9, 0.35), bench(-1.99, -1.55, -1.9, 0.6), ...crates(1.1, 1.99, -1.99, -1.2),
    ],
    trims: [...frame('x', hd, door, 0, 'dunkel'), ...frame('x', -hd, window, 0, 'rot'), ...frame('z', hw, window, 0, 'rot'), ...lamp(0, 2.1, 0)],
    loot: [{ x: 0, z: -1, y: 0 }],
    doors: [{ x: 0, z: hd, out: 1, w: 1.6 }],
  };
}

/* ---------- Burgreste: niedrige Mauerzüge auf einem schmalen Grat, ein Fensterbogen, gefallene Quader ---------- */

function burgrest(): Kit {
  const [hw, hd] = [8, 15];
  const t = 0.6;
  const parts: KitPart[] = [];
  const stone = (x0: number, x1: number, z0: number, z1: number, h: number, y0 = 0): void => void parts.push(box(x0, x1, z0, z1, y0, h, 'stein', { land: true, snow: true }));
  /** Mauerzug aus 3 m langen Stücken; 0 ist eine Lücke. */
  const run = (along: 'x' | 'z', at: number, from: number, heights: readonly number[]): void => {
    heights.forEach((h, i) => {
      if (h > 0) stone(...(along === 'x' ? ([from + i * 3, from + (i + 1) * 3, at - t, at + t] as const) : ([at - t, at + t, from + i * 3, from + (i + 1) * 3] as const)), h);
    });
  };
  run('z', -hw + t, -hd + 1, [1.4, 2.6, 3.6, 2.2, 0, 0, 1.2, 2.8, 1.8]);
  run('z', hw - t, -hd + 4, [2.2, 1.3, 0, 0, 3.2, 3.8, 1.6]);
  run('x', -hd + t, -hw + 2.2, [2.4, 3.4, 0, 1.7]);
  // Rest des Palas: Wand mit hohem Fenster quer über den Grat, daneben die Ecke eines Raums.
  stone(-4.4, -2.2, 3.4, 4.6, 3.4);
  stone(-0.2, 1.8, 3.4, 4.6, 4.4);
  stone(-2.2, -0.2, 3.4, 4.6, 3.4, 2.5);
  stone(0.6, 1.8, 4.6, 7.4, 2.4);
  // Gefallene Quader
  stone(-3.4, -2, -4.6, -3.4, 1.2);
  stone(2.4, 4, -8.2, -7, 0.9);
  stone(-2.6, -1.4, 9.4, 10.8, 1.1);
  return {
    id: 'burgrest', hw, hd, fine: true, parts,
    trims: [],
    loot: [{ x: -4.6, z: -9, y: 0, land: true }, { x: 4.4, z: -4, y: 0, land: true }, { x: -1.2, z: 6.4, y: 0, land: true }, { x: 4.6, z: 6, y: 0, land: true }, { x: 0, z: -1, y: 0, land: true }],
    doors: [],
  };
}

/* ---------- Pferch neben dem Schafstall: Lattenzaun mit zwei Durchgängen, Heuraufe, Tränke ---------- */

function pferch(): Kit {
  const [hw, hd] = [9, 7];
  const parts: KitPart[] = [];
  const fence = (x0: number, x1: number, z0: number, z1: number): void => void parts.push(box(x0, x1, z0, z1, 0, 1.3, 'dunkel', { land: true, snow: true }));
  const t = 0.12;
  // Kurze Felder, damit der Zaun dem Hang folgt und nirgends zur Stufe wird; Lücken im Süden und Norden.
  for (let i = 0; i < 12; i += 1) {
    const [a, b] = [-hw + i * 1.5, -hw + (i + 1) * 1.5];
    if (i !== 4 && i !== 5) fence(a, b, hd - 2 * t, hd);
    if (i !== 8 && i !== 9) fence(a, b, -hd, -hd + 2 * t);
  }
  for (let i = 0; i < 4; i += 1) {
    const [a, b] = [-hd + 2 * t + (i * (2 * hd - 4 * t)) / 4, -hd + 2 * t + ((i + 1) * (2 * hd - 4 * t)) / 4];
    fence(-hw, -hw + 2 * t, a, b);
    fence(hw - 2 * t, hw, a, b);
  }
  parts.push(
    box(-5.6, -3.4, -2.6, -1.6, 0, 1.3, 'heu', { land: true }), box(-1, 1.6, 0.4, 1.2, 0, 0.7, 'holz', { land: true }), box(4, 5.4, 2.4, 3.8, 0, 1.3, 'heu', { land: true }), box(4.2, 5, 2.6, 3.4, 1.3, 2.1, 'heu', { land: true }),
  );
  return {
    id: 'pferch', hw, hd, fine: false, parts, trims: [],
    loot: [{ x: -3, z: 2.4, y: 0, land: true }, { x: 2.6, z: -3, y: 0, land: true }, { x: 6.6, z: 0, y: 0, land: true }],
    doors: [],
  };
}

/* ---------- Schloss auf der Felskante: Mauerring mit Torbau, hoher Turm, Palas mit Stufengiebeln und Altan über dem Tal, Kapelle, Wehrgang ---------- */

function schloss(): Kit {
  const [hw, hd] = [14, 18];
  const t = 0.5;
  const parts: KitPart[] = [];
  const stone = (x0: number, x1: number, z0: number, z1: number, h: number, y0 = 0, snow = true): void => void parts.push(box(x0, x1, z0, z1, y0, h, 'stein', { land: true, ...(snow ? { snow: true } : {}) }));
  /** Mauerzug aus Stücken von `len` Metern, abwechselnd höher und niedriger wie Zinnen; 0 ist eine Lücke. */
  const run = (along: 'x' | 'z', at: number, from: number, heights: readonly number[], len: number): void => {
    heights.forEach((h, i) => {
      const [a, b] = [from + i * len, from + (i + 1) * len];
      if (h > 0) stone(...(along === 'x' ? ([a, b, at - t, at + t] as const) : ([at - t, at + t, a, b] as const)), h);
    });
  };
  // Ring: im Norden zwischen Turm und Palas geschlossen, je eine Pforte im Osten und Westen, Tor im Süden.
  run('z', hw - t, -15, [3.6, 3.1, 3.6, 3.1, 3.6], 2);
  run('z', hw - t, -2.4, [3.6, 3.1, 3.6, 3.1, 3.6, 3.1, 3.6, 3.1, 3.6], 2.05);
  run('z', -hw + t, -15, [3.1, 3.6, 3.1, 3.6, 3.1, 3.6, 3.1, 3.6], 2);
  run('z', -hw + t, 4, [3.6, 3.1, 3.6, 3.1, 3.6, 3.1], 2);
  run('x', 16.5, -hw, [3.6, 3.1, 3.6, 3.1, 3.6], 2.12);
  run('x', 16.5, 3.4, [3.6, 3.1, 3.6, 3.1, 3.6], 2.12);
  run('x', -14.5, -5.8, [3.4, 3.4], 2);
  run('x', -14.5, 10, [3.4, 3.4], 2);
  // Torbau: zwei Pfeiler und ein Bogen mit Zinnen.
  stone(-3.4, -1.9, 15.2, hd, 5.4);
  stone(1.9, 3.4, 15.2, hd, 5.4);
  stone(-1.9, 1.9, 15.6, 17.6, 4.8, 3.3);
  for (const x of [-2.65, 0, 2.65]) stone(x - 0.55, x + 0.55, 15.6, 16.2, x === 0 ? 5.6 : 6.2, x === 0 ? 4.8 : 5.4);

  // Turm in der Nordwestecke, vier Geschosse und Plattform.
  const [tx, tz] = [-9.3, -11];
  parts.push(...shift([...tower(3.6, 4, 'stein'), ...crates(-0.6, 0.35, 2.2, 3.1, STOREY), ...table(-1, 0.4, -0.7, 0.3, 2 * STOREY)], tx, tz, 1));

  // Palas an der Felskante: unten Halle, oben Saal mit Altan zum Tal.
  const [pw, pd, f, h, rise] = [6, 4.1, 2.9, 5.9, 5];
  const [px, pz] = [4, -10.6];
  const [x, z, ix, iz] = [pw - 0.15, pd - 0.15, pw - 0.3, pd - 0.3];
  const door: Hole = [-0.9, 0.9, 0, 2.1];
  const left: Hole = [-3.6, -2.2, 1, 2.1];
  const right: Hole = [2.4, 4, 1, 2.1];
  const side: Hole = [-0.9, 0.7, 1, 2.1];
  const gable = (s: number): KitPart[] =>
    [0, 1, 2, 3, 4].map((k) => {
      const half = (pd + 0.45) * (1 - k / 5);
      const [low, top] = [k === 0 ? h : h + (rise * k) / 5 + 0.3, h + (rise * (k + 1)) / 5 + 0.3];
      return box(s < 0 ? -pw - 0.15 : pw - 0.35, s < 0 ? -pw + 0.35 : pw + 0.15, -half, half, low, top, 'putz', { snow: true });
    });
  parts.push(
    ...shift([
      slab(pw, pd),
      ...wall('x', z, -pw, pw, 0, f, [left, door, right], 'stein'), ...wall('x', -z, -pw, pw, 0, f, [left, right], 'stein'), ...wall('z', x, -iz, iz, 0, f, [side], 'stein'), ...wall('z', -x, -iz, iz, 0, f, [], 'stein'),
      ...wall('x', z, -pw, pw, f, h, [left, right], 'putz'), ...wall('x', -z, -pw, pw, f, h, [left, door, right], 'putz'), ...wall('z', x, -iz, iz, f, h, [side], 'putz'), ...wall('z', -x, -iz, iz, f, h, [side], 'putz'),
      ramp(-ix, -ix + 1.5, -1.8, 3, 0, f, 3, 'boden'),
      box(-ix + 1.65, ix, -iz, iz, 2.7, f, 'boden'), box(-ix, -ix + 1.65, -iz, -1.8, 2.7, f, 'boden'), box(-ix, -ix + 1.65, 2.2, iz, 2.7, f, 'boden'),
      // Altan zum Tal: Brüstung, über die man wirft und hinabspringt.
      box(-2.2, 2.2, -pd - 1.6, -pd, 2.7, f, 'boden'), box(-2.2, 2.2, -pd - 1.6, -pd - 1.45, f, f + 0.9, 'stein'), box(-2.2, -2.05, -pd - 1.45, -pd, f, f + 0.9, 'stein'), box(2.05, 2.2, -pd - 1.45, -pd, f, f + 0.9, 'stein'),
      ...roof('x', pw - 0.45, pd, h, rise), ...gable(-1), ...gable(1),
      // Unten lange Tafel, Kamin und Truhe, oben Saal mit Tisch und Bett.
      ...table(0.6, 3.4, -1.9, -0.9), bench(0.8, 3.2, -0.65, -0.3), box(4.9, 5.7, 1.6, 3, 0, 1.8, 'stein'), box(-1.8, -0.6, -3.8, -3.1, 0, 0.8, 'dunkel'),
      ...table(-1.4, 0.8, 0.6, 1.6, f), bench(-1.2, 0.6, 1.85, 2.2, f), ...bed(4.7, 5.65, -3.75, -1.9, f), box(2.4, 3.8, 3.1, 3.8, f, f + 0.8, 'dunkel'),
    ], px, pz, 2),
  );

  // Kapelle in der Südwestecke: ein Raum mit Bänken, Tür zum Hof im Norden.
  const [cw, cd, ch] = [4, 3, 3.2];
  const [cx, cz] = [-8.9, 11.4];
  const chapel: Hole = [-0.8, 0.8, 0, 2.2];
  const tall: Hole = [-0.6, 0.6, 1, 2.6];
  parts.push(
    ...shift([
      slab(cw, cd), ...wall('x', -cd + 0.15, -cw, cw, 0, ch, [chapel], 'putz'), ...wall('x', cd - 0.15, -cw, cw, 0, ch, [tall], 'putz'), ...wall('z', cw - 0.15, -cd + 0.3, cd - 0.3, 0, ch, [tall], 'putz'), ...wall('z', -cw + 0.15, -cd + 0.3, cd - 0.3, 0, ch, [], 'putz'),
      ...roof('x', cw, cd, ch, 3.2, 0.1), bench(1, 2.8, 0.2, 0.55), bench(1, 2.8, 1.3, 1.65), box(-3.7, -3.1, -0.9, 0.9, 0, 1, 'stein'),
    ], cx, cz, 3),
  );

  // Wehrgang an der Ostmauer mit Rampe zum Hof.
  parts.push(box(10.4, hw - 2 * t, 7, 16, 0, 1.9, 'boden', { mod: 4 }));

  // Hof: abgedeckter Brunnen, Holzstapel, Prellsteine.
  parts.push(
    box(2.4, 4.6, 1.6, 3.8, 0, 0.9, 'stein', { land: true }), box(2.7, 4.3, 1.9, 3.5, 0.9, 1, 'dunkel', { land: true }),
    box(-9.8, -7.2, -1.2, 0, 0, 1.4, 'holz', { land: true, snow: true }), box(5.4, 7, 10, 11.4, 0, 1.4, 'kiste', { land: true, snow: true }), box(-2.6, -1.4, 4.6, 5.8, 0, 1.2, 'stein', { land: true, snow: true }),
  );
  const at = (list: readonly Trim[], dx: number, dz: number, mod: number): (Trim & { mod: number })[] => list.map((b) => ({ ...b, mod, a: [b.a[0] + dx, b.a[1], b.a[2] + dz], b: [b.b[0] + dx, b.b[1], b.b[2] + dz] }));
  return {
    id: 'schloss', hw, hd, fine: true, parts,
    mods: [{ x0: -hw, x1: hw, z0: -hd, z1: hd }, { x0: tx - 3.6, x1: tx + 3.6, z0: tz - 3.6, z1: tz + 3.6 }, { x0: px - pw, x1: px + pw, z0: pz - pd, z1: pz + pd }, { x0: cx - cw, x1: cx + cw, z0: cz - cd, z1: cz + cd }, { x0: 10.4, x1: hw - 2 * t, z0: 7, z1: 16 }],
    trims: [
      ...at([
        ...frame('x', 3.6, [-0.8, 0.8, 0, 2.2], 0, 'dunkel'), ...[0, 1, 2, 3].flatMap((n) => lamp(0, n * STOREY + 2.5, 0)),
        // Kranzgesims unter den Zinnen und Fahne.
        ...[-1, 1].flatMap((s) => [bar([-3.6, 11.9, s * 3.7], [3.6, 11.9, s * 3.7], 0.34, 'putz'), bar([s * 3.7, 11.9, -3.6], [s * 3.7, 11.9, 3.6], 0.34, 'putz')]),
        bar([2.9, 12, -2.9], [2.9, 17, -2.9], 0.12, 'dunkel'), bar([2.9, 16.6, -2.85], [2.9, 16.6, -0.9], 0.7, 'rot'),
      ], tx, tz, 1),
      ...at([
        ...[left, right].flatMap((o) => [...frame('x', pd + 0.02, o, 0, 'weiss'), ...frame('x', pd + 0.02, o, f, 'rot'), ...frame('x', -pd - 0.02, o, 0, 'weiss'), ...frame('x', -pd - 0.02, o, f, 'rot')]),
        ...frame('x', pd + 0.02, door, 0, 'dunkel'), ...frame('x', -pd - 0.02, door, f, 'dunkel'), ...frame('z', pw + 0.02, side, 0, 'weiss'), ...frame('z', pw + 0.02, side, f, 'rot'), ...frame('z', -pw - 0.02, side, f, 'rot'),
        ...[-1, 1].map((s) => bar([-pw, f, s * (pd + 0.02)], [pw, f, s * (pd + 0.02)], 0.2, 'stein')),
        bar([4.88, 0.3, 2.3], [4.88, 0.8, 2.3], 0.4, 'glut'), ...lamp(0, 2.4, 0), ...lamp(3, 2.4, 1), ...lamp(-2, h - 0.45, 0), ...lamp(3.4, h - 0.45, 0),
      ], px, pz, 2),
      ...at([...frame('x', -cd, chapel, 0, 'dunkel'), ...frame('x', cd, tall, 0, 'rot'), ...frame('z', cw, tall, 0, 'rot'), ...lamp(0, 2.7, 0), bar([0, ch + 3, 0], [0, ch + 4.6, 0], 0.14, 'dunkel'), bar([-0.5, ch + 4, 0], [0.5, ch + 4, 0], 0.14, 'dunkel')], cx, cz, 3),
    ],
    loot: [
      ...([[0.6, 1.8, 4], [1.4, -1.6, 4], [0.4, 1.4, 3], [0.4, 1.4, 1], [0.4, 0.4, 0]] as const).map(([lx, lz, n]) => ({ x: tx + lx, z: tz + lz, y: n * STOREY, mod: 1 })),
      { x: px - 1, z: pz + 1.6, y: 0, mod: 2 }, { x: px + 3.6, z: pz + 0.6, y: 0, mod: 2 }, { x: px + 2.6, z: pz - 1.6, y: f, mod: 2 }, { x: px + 3.4, z: pz + 1.6, y: f, mod: 2 }, { x: px, z: pz - pd - 0.8, y: f, mod: 2 },
      { x: cx - 1.6, z: cz + 1.4, y: 0, mod: 3 }, { x: cx + 0.2, z: cz + 0.8, y: 0, mod: 3 }, { x: 11.8, z: 10, y: 1.9, mod: 4 }, { x: 11.8, z: 14.4, y: 1.9, mod: 4 },
      { x: 1, z: 10, y: 0, land: true }, { x: 8, z: -1, y: 0, land: true }, { x: -4, z: -3, y: 0, land: true },
    ],
    doors: [{ x: tx, z: tz + 3.6, out: 1, w: 1.6, mod: 1 }, { x: px, z: pz + pd, out: 1, w: 1.8, mod: 2 }, { x: cx, z: cz - cd, out: 3, w: 1.6, mod: 3 }, { x: 11.7, z: 7, out: 3, w: 2.4, y: 1.9, mod: 4 }],
  };
}

/* ---------- Karstquelle: Felsen im Halbrund um ein gefasstes Becken, daneben ein offenes Dach ---------- */

function quelle(): Kit {
  const parts: KitPart[] = [];
  const land = { land: true } as const;
  // Felsen hinter dem Becken, zur Mitte hin am höchsten.
  const back: readonly (readonly [number, number, number, number, number])[] = [[-6.4, -4.2, -3.2, -1, 1.6], [-4.8, -2.4, -5, -2.8, 2.6], [-2.4, 0.2, -5.6, -3.4, 3.6], [0.2, 2.8, -5.4, -3.4, 3.2], [2.8, 5, -4.8, -2.8, 2.3], [4.4, 6.4, -2.8, -0.8, 1.5]];
  for (const [x0, x1, z0, z1, h] of back) parts.push(box(x0, x1, z0, z1, 0, h, 'fels', { ...land, snow: true }));
  // Becken: flaches Eis, eine Einfassung, über die man steigt.
  parts.push(box(-3, 3.4, -3.4, 1.6, 0, 0.14, 'eis', land), box(-3.4, 3.8, 1.6, 2, 0, 0.42, 'stein', land), box(-3.4, -3, -2.8, 1.6, 0, 0.42, 'stein', land), box(3.4, 3.8, -2.8, 1.6, 0, 0.42, 'stein', land));
  // Dach auf vier Pfosten mit Bank und Trog.
  for (const [x, z] of [[-6.2, 3.2], [-6.2, 6], [-3, 3.2], [-3, 6]] as const) parts.push(box(x - 0.14, x + 0.14, z - 0.14, z + 0.14, 0, 2.5, 'dunkel'));
  parts.push(...roof('x', 1.8, 1.6, 2.5, 1.2, 0.3).map((p) => ({ ...p, x0: p.x0 - 4.6, x1: p.x1 - 4.6, z0: p.z0 + 4.6, z1: p.z1 + 4.6 })), bench(-5.6, -3.6, 5, 5.4));
  parts.push(box(4.6, 6, 3.6, 5, 0, 1.3, 'fels', { ...land, snow: true }));
  return {
    id: 'quelle', hw: 6.6, hd: 6.4, fine: true, parts, trims: lamp(-4.6, 2.2, 4.6),
    loot: [{ x: 0.2, z: -1.4, y: 0.14, land: true }, { x: -4.6, z: 4.2, y: 0, land: true }, { x: 2, z: 3.6, y: 0, land: true }, { x: 5, z: 1, y: 0, land: true }],
    doors: [],
  };
}

/* ---------- Parcours: eigene Wege nach oben, mit den besten Funden auf den Spitzen ---------- */

/** Tempo, mit dem eine Sprungfeder abwirft (gut 4 m hoch). */
const SPRING_SPEED = 14.5;

/** Eckpfosten und Querstreben eines Gerüstblocks (nur Bild). */
function scaffold(x0: number, x1: number, z0: number, z1: number, h: number): Trim[] {
  const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const;
  return corners.flatMap(([x, z], i) => {
    const [nx, nz] = corners[(i + 1) % 4]!;
    return [bar([x, 0, z], [x, h + 0.15, z], 0.16, 'dunkel'), bar([x, h - 0.08, z], [nx, h - 0.08, nz], 0.14, 'dunkel'), bar([x, 0.1, z], [nx, h - 0.1, nz], 0.09, 'dunkel')];
  });
}

/** Klettergerüst: drei Stufen (springen, Kante greifen), Leiter an der Rückseite und ein Balken zum Ausguck. */
function geruest(): Kit {
  return {
    id: 'geruest', hw: 4, hd: 4, fine: true,
    parts: [
      box(-4, -1.6, 1.6, 4, 0, 1.2, 'holz', { snow: true }), box(-4, -1.6, -0.8, 1.6, 0, 2.8, 'holz', { snow: true }), box(-4, -1.6, -3.4, -0.8, 0, 4.6, 'holz', { snow: true }),
      box(-1.6, 1.8, -2.4, -1.8, 4.35, 4.6, 'dunkel'), box(1.8, 3.8, -3.1, -1.1, 0, 4.6, 'holz', { snow: true }),
    ],
    trims: [
      ...scaffold(-4, -1.6, 1.6, 4, 1.2), ...scaffold(-4, -1.6, -0.8, 1.6, 2.8), ...scaffold(-4, -1.6, -3.4, -0.8, 4.6), ...scaffold(1.8, 3.8, -3.1, -1.1, 4.6),
      ...rungs(-2.8, -3.4, 3, 0, 4.6), bar([3.6, 4.6, -2.9], [3.6, 6.6, -2.9], 0.1, 'dunkel'), bar([3.6, 6.3, -2.85], [3.6, 6.3, -1.9], 0.45, 'rot'),
    ],
    ladders: [{ x: -2.8, z: -3.4, out: 3, y0: 0, y1: 4.6 }],
    loot: [{ x: 2.8, z: -2.1, y: 4.6 }, { x: -2.8, z: -2.1, y: 4.6 }],
    doors: [],
  };
}

/** Sprungturm: Sprungfeder auf ein Podest, daneben eine hohe Wand, an der man hinauflaufen kann. */
function sprungturm(): Kit {
  return {
    id: 'sprungturm', hw: 4, hd: 4, fine: true,
    parts: [
      box(-3.4, -1.8, 1.4, 3, 0, 0.25, 'rot', { bounce: SPRING_SPEED }), box(-3.8, -1.4, -1.8, 0.6, 0, 3.4, 'holz', { snow: true }),
      box(0.6, 3.8, -3.8, -1.8, 0, 4.4, 'stein', { run: true, snow: true }),
    ],
    trims: [
      ...scaffold(-3.8, -1.4, -1.8, 0.6, 3.4),
      // Federrand und Trittspuren an der Laufwand.
      ...[[-3.4, 1.4, -1.8, 1.4], [-3.4, 3, -1.8, 3], [-3.4, 1.4, -3.4, 3], [-1.8, 1.4, -1.8, 3]].map(([ax, az, bx, bz]) => bar([ax!, 0.27, az!], [bx!, 0.27, bz!], 0.14, 'weiss')),
      ...[1.1, 2, 2.9, 3.7].flatMap((y, i) => [bar([1.2 + (i % 2) * 0.5, y, -1.77], [1.7 + (i % 2) * 0.5, y, -1.77], 0.14, 'glut'), bar([2.6 + (i % 2) * 0.5, y + 0.45, -1.77], [3.1 + (i % 2) * 0.5, y + 0.45, -1.77], 0.14, 'glut')]),
      bar([3.6, 4.4, -3.6], [3.6, 6.4, -3.6], 0.1, 'dunkel'), bar([3.6, 6.1, -3.55], [3.6, 6.1, -2.6], 0.45, 'rot'),
    ],
    loot: [{ x: 2.2, z: -2.8, y: 4.4 }, { x: -2.6, z: -0.6, y: 3.4 }],
    doors: [],
  };
}

export const KITS: Readonly<Record<KitId, Kit>> = {
  huette: huette(), scheune: scheune(), fachwerk: fachwerk(), turm: turm(), ruine: ruine(), hoehle: hoehle(), wasserfall: wasserfall(), gasthof: gasthof(), haeusle: haeusle(), burgrest: burgrest(), pferch: pferch(), schloss: schloss(), quelle: quelle(), geruest: geruest(), sprungturm: sprungturm(),
};
