/*
 * Würfel-Aufgaben der Faltwerkstatt: Würfel zuordnen, Augenzahlen, Lage der Flächen, Ecken beschriften, Ecke färben.
 * Grundlage ist die Lage jeder Netzfläche am gefalteten Würfel. Die bedruckte Seite zeigt nach außen.
 */
import { cellsToRects, cuboidNet, foldNet, hingeSide, Rng, type NetRect } from '@brett-und-blatt/engine';
import { CUBE_NET_LIST, turn, type Level } from './faltAufgaben';

export type Vec = readonly [number, number, number];
/** Lage einer Fläche: `r` zeigt im Netz nach rechts, `d` nach unten, `n` aus dem Würfel heraus. */
export interface Frame {
  r: Vec;
  d: Vec;
  n: Vec;
}

const neg = (a: Vec): Vec => [-a[0] || 0, -a[1] || 0, -a[2] || 0];
const same = (a: Vec, b: Vec) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Fläche 0 liegt vorne (x nach rechts, y nach oben, z zum Betrachter), die anderen klappen nach hinten. */
export function frames(faces: readonly NetRect[]): Frame[] {
  const out: (Frame | undefined)[] = faces.map(() => undefined);
  out[0] = { r: [1, 0, 0], d: [0, -1, 0], n: [0, 0, 1] };
  const queue = [0];
  while (queue.length) {
    const p = queue.shift()!;
    const { r, d, n } = out[p]!;
    faces.forEach((face, i) => {
      if (out[i]) return;
      const side = hingeSide(faces[p]!, face);
      if (!side) return;
      out[i] =
        side === 'right' ? { r: neg(n), d, n: r } : side === 'left' ? { r: n, d, n: neg(r) } : side === 'bottom' ? { r, d: neg(n), n: d } : { r, d: n, n: neg(d) };
      queue.push(i);
    });
  }
  return out as Frame[];
}

export const randomCubeNet = (rng: Rng): NetRect[] => cellsToRects(turn(rng.pick(CUBE_NET_LIST), rng));

/** Ecke einer Fläche: (0,0) links oben, (1,1) rechts unten. */
export type CornerAt = readonly [0 | 1, 0 | 1];
export const CORNERS: readonly CornerAt[] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

/** Raumecke (je Achse -1 oder 1), auf die eine Ecke einer Netzfläche fällt. */
export function cornerPoint(frame: Frame, [x, y]: CornerAt): Vec {
  const sx = x ? 1 : -1;
  const sy = y ? 1 : -1;
  return [0, 1, 2].map((k) => frame.n[k]! + sx * frame.r[k]! + sy * frame.d[k]!) as unknown as Vec;
}

/* ---------- Würfel zuordnen ---------- */

export const PATTERNS = ['orange', 'gruen', 'blau', 'punkt', 'kreuz', 'weiss'] as const;
export type Pattern = (typeof PATTERNS)[number];
export interface CubeView {
  top: Pattern;
  front: Pattern;
  right: Pattern;
}

/** Alle 24 Arten, drei Seiten eines Würfels mit diesem Netz zu sehen. */
export function possibleViews(faces: readonly NetRect[], paint: readonly Pattern[]): CubeView[] {
  const f = frames(faces);
  const out: CubeView[] = [];
  f.forEach((top, t) =>
    f.forEach((front, v) =>
      f.forEach((right, r) => {
        if (same(cross(right.n, top.n), front.n)) out.push({ top: paint[t]!, front: paint[v]!, right: paint[r]! });
      }),
    ),
  );
  return out;
}

const viewKey = (v: CubeView) => `${v.top} ${v.front} ${v.right}`;

export function matchTask(rng: Rng, level: Level): { faces: NetRect[]; paint: Pattern[]; options: CubeView[]; fits: boolean[] } {
  for (;;) {
    const faces = randomCubeNet(rng);
    // Schwer: Muster kommen mehrfach vor, deshalb muss man auf die Lage achten.
    const paint =
      level === 'leicht'
        ? rng.shuffle(PATTERNS)
        : rng.shuffle(rng.shuffle(PATTERNS).slice(0, 3).flatMap((p) => [p, p]));
    const views = possibleViews(faces, paint);
    const known = new Set(views.map(viewKey));
    const options: CubeView[] = [];
    const count = level === 'leicht' ? 3 : 4;
    for (let tries = 0; options.length < count && tries < 200; tries++) {
      const base = rng.pick(views);
      const wrong: CubeView = rng.chance(0.5) ? { ...base, front: base.right, right: base.front } : { ...base, right: rng.pick(paint) };
      const next = options.length === 0 ? base : options.length === 1 ? wrong : rng.chance(0.5) ? base : wrong;
      if (options.length === 1 && known.has(viewKey(next))) continue;
      if (!options.some((o) => viewKey(o) === viewKey(next))) options.push(next);
    }
    if (options.length < count) continue;
    const shuffled = rng.shuffle(options);
    return { faces, paint, options: shuffled, fits: shuffled.map((o) => known.has(viewKey(o))) };
  }
}

/* ---------- Augenzahlen ---------- */

/** Spielwürfel: Gegenüber liegen zusammen sieben Augen. `hidden` sind die gesuchten Flächen, je Paar höchstens eine. */
export function pipTask(rng: Rng, level: Level): { faces: NetRect[]; pips: number[]; hidden: number[] } {
  const faces = randomCubeNet(rng);
  const result = foldNet(faces);
  const values = rng.shuffle([1, 2, 3]).map((v) => (rng.chance(0.5) ? v : 7 - v));
  const pips = result.sides.map((s) => (s! % 2 ? 7 - values[s! >> 1]! : values[s! >> 1]!));
  const onePerPair = [0, 1, 2].map((axis) => rng.pick(result.sides.flatMap((s, i) => (s! >> 1 === axis ? [i] : []))));
  return { faces, pips, hidden: rng.shuffle(onePerPair).slice(0, level === 'leicht' ? 2 : 3) };
}

/* ---------- Lage der Flächen ---------- */

export type Place = 'u' | 'o' | 'v' | 'h' | 'l' | 'r';
export const PLACE_NAMES: Record<Place, string> = { u: 'unten', o: 'oben', v: 'vorne', h: 'hinten', l: 'links', r: 'rechts' };
// Seitennummern aus `foldNet`: Die Flächen klappen zum Betrachter hoch, im Netz unten ist vorne.
const PLACES: readonly Place[] = ['l', 'r', 'h', 'v', 'u', 'o'];

/** Die erste Fläche der Rückgabe klebt unten auf dem Tisch; gefragt ist die Lage aller anderen. */
export function placeTask(rng: Rng): { faces: NetRect[]; places: Place[] } {
  const net = randomCubeNet(rng);
  const bottom = rng.int(net.length);
  const faces = [net[bottom]!, ...net.filter((_, i) => i !== bottom)];
  return { faces, places: foldNet(faces).sides.map((s) => PLACES[s!]!) };
}

/* ---------- Ecken beschriften ---------- */

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const;
export type Letter = (typeof LETTERS)[number];

/** Raumecke zum Buchstaben: ABCD unten (A vorne links, dann gegen den Uhrzeigersinn), EFGH darüber. */
export function letterAt([x, y, z]: Vec): Letter {
  const base = z > 0 ? (x < 0 ? 0 : 1) : x > 0 ? 2 : 3;
  return LETTERS[base + (y > 0 ? 4 : 0)]!;
}

export interface NetPoint {
  x: number;
  y: number;
  letter: Letter;
}

/** Alle Eckpunkte eines Würfelnetzes mit ihrem Buchstaben; Fläche 0 ist die Vorderfläche. */
export function netPoints(faces: readonly NetRect[]): NetPoint[] {
  const f = frames(faces);
  const points = new Map<string, NetPoint>();
  faces.forEach((face, i) =>
    CORNERS.forEach((at) => {
      const x = face.x + at[0];
      const y = face.y + at[1];
      points.set(`${x},${y}`, { x, y, letter: letterAt(cornerPoint(f[i]!, at)) });
    }),
  );
  return [...points.values()].sort((a, b) => a.y - b.y || a.x - b.x);
}

export function letterTask(rng: Rng, level: Level): { faces: NetRect[]; points: NetPoint[]; given: number[]; asked: number[] } {
  const net = randomCubeNet(rng);
  const front = rng.int(net.length);
  const faces = [net[front]!, ...net.filter((_, i) => i !== front)];
  const points = netPoints(faces);
  const { x, y } = faces[0]!;
  const at = (px: number, py: number) => points.findIndex((p) => p.x === px && p.y === py);
  // A, B und E stehen wie im Heft an der Vorderfläche.
  const given = [at(x, y + 1), at(x + 1, y + 1), at(x, y)];
  const open = rng.shuffle(points.map((_, i) => i).filter((i) => !given.includes(i)));
  return { faces, points, given, asked: (level === 'leicht' ? open.slice(0, 4) : open).sort((a, b) => a - b) };
}

/* ---------- Ecke färben ---------- */

/** Eine Flächenecke im Netz, als „Fläche:Ecke“. */
export type FaceCorner = `${number}:${number}`;

/** Die drei Flächenecken, die am gefalteten Würfel an derselben Raumecke liegen; gesucht wird von einer aus. */
export function tipTask(rng: Rng): { faces: NetRect[]; wanted: FaceCorner[]; given: FaceCorner } {
  const faces = randomCubeNet(rng);
  const f = frames(faces);
  const start = cornerPoint(f[rng.int(6)]!, rng.pick(CORNERS));
  const wanted = faces.flatMap((_, i) => CORNERS.flatMap((at, c): FaceCorner[] => (same(cornerPoint(f[i]!, at), start) ? [`${i}:${c}`] : [])));
  return { faces, wanted, given: rng.pick(wanted) };
}

/* ---------- Kanten beschriften (Quader) ---------- */

/** Die zwölf Kanten zwischen den Ecken A bis H: unten a–d, senkrecht e–h, oben i–l. */
export const EDGES = {
  a: 'AB',
  b: 'BC',
  c: 'CD',
  d: 'AD',
  e: 'AE',
  f: 'BF',
  g: 'CG',
  h: 'DH',
  i: 'EF',
  j: 'FG',
  k: 'GH',
  l: 'EH',
} as const;
export type Edge = keyof typeof EDGES;
export const EDGE_NAMES = Object.keys(EDGES) as Edge[];

export interface NetSide {
  /** Mitte der Seite im Netz. */
  x: number;
  y: number;
  edge: Edge;
}

/** Alle Flächenseiten eines Quadernetzes (Faltkanten einmal) mit der Körperkante, die daraus wird. */
export function netSides(faces: readonly NetRect[]): NetSide[] {
  const f = frames(faces);
  const sides = new Map<string, NetSide>();
  faces.forEach((face, i) =>
    CORNERS.forEach((from, c) => {
      const to = CORNERS[(c + 1) % 4]!;
      const x = face.x + ((from[0] + to[0]) / 2) * face.w;
      const y = face.y + ((from[1] + to[1]) / 2) * face.h;
      const ends = [letterAt(cornerPoint(f[i]!, from)), letterAt(cornerPoint(f[i]!, to))].sort().join('');
      sides.set(`${x},${y}`, { x, y, edge: EDGE_NAMES.find((e) => EDGES[e] === ends)! });
    }),
  );
  return [...sides.values()].sort((a, b) => a.y - b.y || a.x - b.x);
}

export function edgeTask(rng: Rng, level: Level): { faces: NetRect[]; size: [number, number, number]; sides: NetSide[]; given: number[]; asked: number[] } {
  const cells = turn(rng.pick(CUBE_NET_LIST), rng);
  const front = rng.int(cells.length);
  const faces = cuboidNet([cells[front]!, ...cells.filter((_, i) => i !== front)], rng.shuffle([2, 3, 4]) as [number, number, number]);
  // Tiefe: Die vier Nachbarn der Vorderfläche zeigen mit einer Kante nach hinten.
  const near = faces.findIndex((face, i) => i > 0 && hingeSide(faces[0]!, face) !== null);
  const side = hingeSide(faces[0]!, faces[near]!)!;
  const depth = side === 'left' || side === 'right' ? faces[near]!.w : faces[near]!.h;
  const sides = netSides(faces);
  const { x, y, w, h } = faces[0]!;
  const at = (px: number, py: number) => sides.findIndex((s) => s.x === px && s.y === py);
  // a und e stehen an der Vorderfläche (unten und links).
  const given = [at(x + w / 2, y + h), at(x, y + h / 2)];
  const open = rng.shuffle(sides.map((_, i) => i).filter((i) => !given.includes(i)));
  return { faces, size: [w, h, depth], sides, given, asked: (level === 'leicht' ? open.slice(0, 4) : open.slice(0, 9)).sort((a, b) => a - b) };
}

/* ---------- Linien übertragen ---------- */

/** Diagonale auf einer Netzfläche: `/` von links unten nach rechts oben, `\` von links oben nach rechts unten. */
export type Slant = '/' | '\\';

/** Die beiden Raumecken der Diagonale. */
export function diagonalEnds(frame: Frame, slant: Slant): [Vec, Vec] {
  return slant === '/' ? [cornerPoint(frame, [0, 1]), cornerPoint(frame, [1, 0])] : [cornerPoint(frame, [0, 0]), cornerPoint(frame, [1, 1])];
}

/** Fläche 0 ist vorne; `lines` nennt je bemalter Fläche die Diagonale. */
export function lineTask(rng: Rng, level: Level): { faces: NetRect[]; bottom: number; lines: Record<number, Slant> } {
  const net = randomCubeNet(rng);
  const front = rng.int(net.length);
  const faces = [net[front]!, ...net.filter((_, i) => i !== front)];
  const bottom = frames(faces).findIndex((f) => f.n[1] === -1);
  const painted = rng.shuffle([0, 1, 2, 3, 4, 5]).slice(0, level === 'leicht' ? 2 : 4);
  const lines: Record<number, Slant> = {};
  for (const i of painted) lines[i] = rng.chance(0.5) ? '/' : '\\';
  return { faces, bottom, lines };
}
