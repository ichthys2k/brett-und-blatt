/*
 * Körper der Faltwerkstatt (Prisma, Pyramide, Zylinder, Kegel) als Ecken und Flächen. Daraus entstehen das Schrägbild,
 * die Anzahl von Ecken, Kanten und Flächen und das Netz samt Faltwinkeln. Reine Logik.
 */
import { Rng } from '@brett-und-blatt/engine';

export type V3 = readonly [number, number, number];
export type P2 = readonly [number, number];

/** x nach rechts, y nach oben, z zum Betrachter. Die Ecken jeder Fläche laufen von außen gesehen gegen den Uhrzeigersinn. */
export interface Solid {
  points: V3[];
  faces: number[][];
  /** Flächen, die man beim Namen nennt: Grund- und Deckfläche bzw. Grundfläche. */
  bases: number[];
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3) => scale(a, 1 / Math.hypot(...a));

export function normal(solid: Solid, face: number): V3 {
  const [a, b, c] = solid.faces[face]!.map((i) => solid.points[i]!) as [V3, V3, V3];
  return unit(cross(sub(b, a), sub(c, a)));
}

/** Regelmäßiges Vieleck in der Bodenebene, eine Seite zeigt nach vorne. */
function ring(n: number, side: number, y: number): V3[] {
  const r = side / (2 * Math.sin(Math.PI / n));
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / n + (2 * Math.PI * i) / n;
    return [r * Math.sin(a), y, r * Math.cos(a)] as const;
  });
}

/** Stehendes Prisma über einem Vieleck (von oben gesehen gegen den Uhrzeigersinn). */
export function prismOver(outline: readonly P2[], height: number): Solid {
  const n = outline.length;
  const points: V3[] = [...outline.map(([x, z]) => [x, 0, z] as const), ...outline.map(([x, z]) => [x, height, z] as const)];
  const sides = outline.map((_, i) => [i, (i + 1) % n, ((i + 1) % n) + n, i + n]);
  const bottom = outline.map((_, i) => n - 1 - i);
  const top = outline.map((_, i) => n + i);
  return { points, faces: [...sides, bottom, top], bases: [n, n + 1] };
}

export const prism = (n: number, side = 2, height = 3): Solid => prismOver(ring(n, side, 0).map(([x, , z]) => [x, z] as const), height);

/** Trapezprisma: Die Grundfläche ist ein Trapez. */
export const trapezoidPrism = (): Solid =>
  prismOver(
    [
      [-1.6, 1],
      [1.6, 1],
      [0.8, -0.9],
      [-0.8, -0.9],
    ],
    2.4,
  );

export function pyramid(n: number, side = 2, height = 2.8): Solid {
  const points: V3[] = [...ring(n, side, 0), [0, height, 0]];
  const sides = Array.from({ length: n }, (_, i) => [i, (i + 1) % n, n]);
  const base = Array.from({ length: n }, (_, i) => n - 1 - i);
  return { points, faces: [...sides, base], bases: [n] };
}

/** Pyramidenstumpf: unten und oben verschieden große Quadrate, also kein Prisma. */
export function frustum(): Solid {
  const points: V3[] = [...ring(4, 3, 0), ...ring(4, 1.5, 2)];
  const sides = [0, 1, 2, 3].map((i) => [i, (i + 1) % 4, ((i + 1) % 4) + 4, i + 4]);
  return { points, faces: [...sides, [3, 2, 1, 0], [4, 5, 6, 7]], bases: [4, 5] };
}

export const countFaces = (s: Solid) => s.faces.length;
export const countCorners = (s: Solid) => s.points.length;
export const countEdges = (s: Solid) => s.faces.reduce((sum, f) => sum + f.length, 0) / 2;

/* ---------- Netz ---------- */

export interface NetFace {
  /** Ecken im Netz, y nach unten wie am Bildschirm. */
  points: P2[];
  parent: number | null;
  /** Faltkante zur Elternfläche. */
  hinge: [P2, P2] | null;
  /** Faltwinkel in Grad (von flach bis fertig). */
  angle: number;
  /** Fläche des Körpers, aus der diese Netzfläche entstand. */
  face: number;
}

/**
 * Klappt den Körper flach: `tree` nennt in Faltreihenfolge Paare „Fläche, Elternfläche“. Die Wurzel liegt mit ihrer
 * Außenseite nach hinten, sodass sich alle Flächen zum Betrachter hochfalten.
 */
export function unfold(solid: Solid, root: number, tree: readonly (readonly [number, number])[]): NetFace[] {
  const n = normal(solid, root);
  const first = solid.faces[root]!;
  const o = solid.points[first[0]!]!;
  const u = unit(sub(solid.points[first[1]!]!, o));
  const v = cross(n, u);
  // Koordinaten je Körperfläche, in die Ebene der Wurzel gedreht.
  const flat = new Map<number, Map<number, V3>>([[root, new Map(first.map((i) => [i, solid.points[i]!]))]]);
  // Innen gesehen (von -n), deshalb u nach rechts und v nach unten.
  const to2 = (p: V3): P2 => [dot(sub(p, o), u), dot(sub(p, o), v)];
  const out: NetFace[] = [{ points: first.map((i) => to2(solid.points[i]!)), parent: null, hinge: null, angle: 0, face: root }];
  for (const [face, parent] of tree) {
    const mine = solid.faces[face]!;
    const placed = flat.get(parent)!;
    const [a, b] = mine.filter((i) => solid.faces[parent]!.includes(i)) as [number, number];
    const A = placed.get(a)!;
    const B = placed.get(b)!;
    const e3 = unit(sub(solid.points[b]!, solid.points[a]!));
    const e = unit(sub(B, A));
    // Quer zur Kante: im Körper bzw. flach, vom Elternteil weg.
    const across3 = (p: V3) => {
      const d = sub(p, solid.points[a]!);
      return sub(d, scale(e3, dot(d, e3)));
    };
    const apex = mine.find((i) => i !== a && i !== b)!;
    const q3 = unit(across3(solid.points[apex]!));
    const parentApex = solid.faces[parent]!.find((i) => i !== a && i !== b)!;
    const toParent = sub(placed.get(parentApex)!, A);
    const away = unit(scale(sub(toParent, scale(e, dot(toParent, e))), -1));
    const coords = new Map<number, V3>(
      mine.map((i) => {
        const d = sub(solid.points[i]!, solid.points[a]!);
        const along = dot(d, e3);
        const off = dot(d, q3);
        return [i, add(add(A, scale(e, along)), scale(away, off))];
      }),
    );
    flat.set(face, coords);
    const cosine = Math.max(-1, Math.min(1, dot(normal(solid, face), normal(solid, parent))));
    out.push({
      points: mine.map((i) => to2(coords.get(i)!)),
      parent: out.findIndex((f) => f.face === parent),
      hinge: [to2(A), to2(B)],
      angle: (Math.acos(cosine) * 180) / Math.PI,
      face,
    });
  }
  return out;
}

/** Prismanetz: Mantelstreifen, Grund- und Deckfläche hängen an der ersten Mantelfläche. */
export function prismNet(solid: Solid): NetFace[] {
  const n = solid.faces.length - 2;
  const strip = Array.from({ length: n - 1 }, (_, i) => [i + 1, i] as const);
  return unfold(solid, 0, [...strip, [n, 0], [n + 1, 0]]);
}

/** Pyramidennetz als Stern um die Grundfläche. */
export function starNet(solid: Solid): NetFace[] {
  const n = solid.faces.length - 1;
  return unfold(
    solid,
    n,
    Array.from({ length: n }, (_, i) => [i, n] as const),
  );
}

/** Kegelnetz: Mantel als Fächer, die Grundfläche an einer Mantelfläche. */
export function fanNet(solid: Solid): NetFace[] {
  const n = solid.faces.length - 1;
  const mid = Math.floor(n / 2);
  const tree: [number, number][] = [];
  for (let i = mid + 1; i < n; i++) tree.push([i, i - 1]);
  for (let i = mid - 1; i >= 0; i--) tree.push([i, i + 1]);
  return unfold(solid, mid, [...tree, [n, mid]]);
}

/** Überlappen sich zwei Netzflächen? Reicht für konvexe Vielecke (Trennachsen). */
export function overlaps(a: readonly P2[], b: readonly P2[]): boolean {
  for (const poly of [a, b])
    for (let i = 0; i < poly.length; i++) {
      const [p, q] = [poly[i]!, poly[(i + 1) % poly.length]!];
      const axis: P2 = [q[1] - p[1], p[0] - q[0]];
      const span = (ps: readonly P2[]) => ps.map((x) => x[0] * axis[0] + x[1] * axis[1]);
      const [sa, sb] = [span(a), span(b)];
      if (Math.max(...sa) <= Math.min(...sb) + 1e-6 || Math.max(...sb) <= Math.min(...sa) + 1e-6) return false;
    }
  return true;
}

/* ---------- Aufgaben ---------- */

export type Family = 'Prisma' | 'Pyramide' | 'Zylinder' | 'Kegel' | 'keins davon';

export interface Body {
  id: string;
  name: string;
  family: Family;
  solid: () => Solid;
}

const POLYGON = { 3: 'Dreieck', 4: 'Quadrat', 5: 'Fünfeck', 6: 'Sechseck' } as const;

export const BODIES: readonly Body[] = [
  ...([3, 4, 5, 6] as const).map((n): Body => ({ id: `prisma${n}`, name: n === 4 ? 'Quadratprisma' : `${POLYGON[n]}sprisma`, family: 'Prisma', solid: () => prism(n, n === 3 ? 2.4 : 1.8) })),
  { id: 'trapez', name: 'Trapezprisma', family: 'Prisma', solid: trapezoidPrism },
  { id: 'pyramide3', name: 'Dreieckspyramide', family: 'Pyramide', solid: () => pyramid(3, 2.6) },
  { id: 'pyramide4', name: 'quadratische Pyramide', family: 'Pyramide', solid: () => pyramid(4, 2.4) },
  { id: 'pyramide5', name: 'Fünfeckspyramide', family: 'Pyramide', solid: () => pyramid(5, 1.9) },
  { id: 'pyramide6', name: 'Sechseckspyramide', family: 'Pyramide', solid: () => pyramid(6, 1.6) },
  { id: 'zylinder', name: 'Zylinder', family: 'Zylinder', solid: () => prism(24, 0.4, 3) },
  { id: 'kegel', name: 'Kegel', family: 'Kegel', solid: () => pyramid(24, 0.4) },
  { id: 'stumpf', name: 'Pyramidenstumpf', family: 'keins davon', solid: frustum },
];

export const bodyById = (id: string): Body => BODIES.find((b) => b.id === id)!;

export function netOf(body: Body): NetFace[] {
  const solid = body.solid();
  if (body.family === 'Pyramide') return starNet(solid);
  if (body.family === 'Kegel') return fanNet(solid);
  return prismNet(solid);
}

/** Körper, deren Netz eindeutig benannt werden kann. */
export const NET_BODIES = BODIES.filter((b) => b.family !== 'keins davon');

export type Fault = 'gut' | 'fehlt' | 'oben';

/**
 * Netz zum Beurteilen: richtig, mit einer fehlenden Fläche oder (nur Prisma) mit beiden Deckflächen auf derselben Seite.
 */
export function judgeNet(rng: Rng): { body: Body; net: NetFace[]; fault: Fault } {
  const body = rng.pick(NET_BODIES.filter((b) => b.family === 'Prisma' || b.family === 'Pyramide'));
  const net = netOf(body);
  const fault: Fault = rng.chance(0.5) ? 'gut' : body.family === 'Prisma' && rng.chance(0.6) ? 'oben' : 'fehlt';
  if (fault === 'fehlt') {
    const leaves = net.map((_, i) => i).filter((i) => i > 0 && !net.some((f) => f.parent === i));
    const gone = rng.pick(leaves);
    return { body, fault, net: net.filter((_, i) => i !== gone).map((f) => ({ ...f, parent: f.parent !== null && f.parent > gone ? f.parent - 1 : f.parent })) };
  }
  if (fault === 'oben') {
    // Die zweite Deckfläche wandert neben die erste, an eine andere Mantelfläche.
    const n = net.length - 2;
    const strip = net.slice(0, n);
    const [low, high] = [net[n]!, net[n + 1]!];
    const moved = strip.slice(1).flatMap((side, i): NetFace[] => {
      // Dieselbe Seite wie `high`: die Kante der Mantelfläche, die gegenüber von ihrem Gegenstück liegt.
      const edge = topEdge(side, high);
      return edge ? [{ ...low, parent: i + 1, hinge: edge, points: mirrorOnto(low, edge, side.points) }] : [];
    });
    const free = moved.filter((m) => net.slice(0, n + 2).every((f, i) => i === n || !overlaps(m.points, f.points)));
    if (free.length) return { body, fault, net: [...strip, high, rng.pick(free)] };
    return { body, fault: 'gut', net };
  }
  return { body, net, fault };
}

/** Kante der Mantelfläche auf der Seite, an der schon `cap` liegt. */
function topEdge(side: NetFace, cap: NetFace): [P2, P2] | null {
  const capY = cap.points.reduce((s, p) => s + p[1], 0) / cap.points.length;
  const ys = side.points.map((p) => p[1]);
  const y = capY < (Math.min(...ys) + Math.max(...ys)) / 2 ? Math.min(...ys) : Math.max(...ys);
  const edge = side.points.filter((p) => Math.abs(p[1] - y) < 1e-6);
  return edge.length === 2 ? [edge[0]!, edge[1]!] : null;
}

/** Legt die Deckfläche passend an die (waagerechte) Kante, nach außen. */
function mirrorOnto(cap: NetFace, edge: [P2, P2], side: readonly P2[]): P2[] {
  const [a, b] = cap.hinge!;
  const [p, q] = edge[0][0] < edge[1][0] ? edge : [edge[1], edge[0]];
  const start = a[0] < b[0] ? a : b;
  const inner = side.reduce((s, x) => s + x[1], 0) / side.length;
  const out = inner > p[1] ? -1 : 1;
  const mid = cap.points.reduce((s, x) => s + x[1], 0) / cap.points.length;
  const was = mid > start[1] ? 1 : -1;
  const k = Math.hypot(q[0] - p[0], q[1] - p[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]);
  return cap.points.map(([x, y]) => [p[0] + (x - start[0]) * k, p[1] + (y - start[1]) * k * out * was] as const);
}

/** Rotation um die Achse durch `o` mit Richtung `e` (Einheitsvektor), Winkel im Bogenmaß. */
function turn(p: V3, o: V3, e: V3, angle: number): V3 {
  const [x, y, z] = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const d = (e[0] * x + e[1] * y + e[2] * z) * (1 - c);
  return [
    o[0] + x * c + (e[1] * z - e[2] * y) * s + e[0] * d,
    o[1] + y * c + (e[2] * x - e[0] * z) * s + e[1] * d,
    o[2] + z * c + (e[0] * y - e[1] * x) * s + e[2] * d,
  ];
}

/** Die Flächen eines Netzes im Raum, zum Anteil `t` gefaltet (0 flach, 1 fertig); +z zeigt zum Betrachter. */
export function foldPoints(net: readonly NetFace[], t: number): V3[][] {
  return net.map((face) => {
    let points: V3[] = face.points.map(([x, y]) => [x, y, 0]);
    for (let f: NetFace | undefined = face; f?.hinge; f = f.parent === null ? undefined : net[f.parent]) {
      const [a, b] = f.hinge;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const e: V3 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length, 0];
      const mx = f.points.reduce((sum, p) => sum + p[0], 0) / f.points.length;
      const my = f.points.reduce((sum, p) => sum + p[1], 0) / f.points.length;
      const sign = Math.sign(e[0] * (my - a[1]) - e[1] * (mx - a[0]));
      points = points.map((p) => turn(p, [a[0], a[1], 0], e, (sign * f.angle * t * Math.PI) / 180));
    }
    return points;
  });
}
