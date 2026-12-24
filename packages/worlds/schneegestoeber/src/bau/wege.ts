import { ZONE, type Building } from './orte';
import { blockedAt, climbable, floorAt, heightAt, type MapSpec } from '../map';

/*
 * Wege der Bots durch und um ein Bauwerk: ein feines Raster (0,5 m) mit mehreren Ebenen, das nach und nach aus denselben Regeln entsteht
 * wie die Bewegung (`blockedAt`, `floorAt`). Ein Knoten ist ein Rasterpunkt auf einer Standfläche; Verbindungen gehen durch Türen,
 * Rampen hinauf und Kanten hinunter. Das grobe Raster in `nav.ts` kennt nur das Gelände dazwischen.
 */

const GRID = 0.5;
/** Etwas mehr als der Radius der Figur, damit niemand an Türrahmen schrammt. */
const MARGIN = 0.42;
const MAX_NODES = 6000;
/** Auf einer Arena-Karte deckt das Raster das ganze Spielfeld. */
const MAX_NODES_ARENA = 30_000;

interface Node {
  id: number;
  i: number;
  j: number;
  y: number;
  links: readonly Node[] | null;
}
interface Field {
  map: MapSpec;
  x0: number;
  z0: number;
  w: number;
  h: number;
  cells: Map<number, Node[]>;
  count: number;
}
const fields = new WeakMap<Building, Field>();

export interface Point {
  x: number;
  y: number;
  z: number;
}

function fieldOf(map: MapSpec, b: Building): Field {
  let f = fields.get(b);
  if (!f) {
    const [x0, z0] = [b.x0 - ZONE, b.z0 - ZONE];
    f = { map, x0, z0, w: Math.floor((b.x1 + ZONE - x0) / GRID) + 1, h: Math.floor((b.z1 + ZONE - z0) / GRID) + 1, cells: new Map(), count: 0 };
    fields.set(b, f);
  }
  return f;
}

/** Knoten des Rasterpunkts für jemanden, der von Höhe `y` kommt; `null`, wenn dort kein Platz ist. */
function nodeAt(f: Field, i: number, j: number, y: number): Node | null {
  if (i < 0 || j < 0 || i >= f.w || j >= f.h) return null;
  const x = f.x0 + i * GRID;
  const z = f.z0 + j * GRID;
  const floor = floorAt(f.map, x, z, y);
  // Auf Rampen kommt die Figur schon höher an, als der letzte Rasterpunkt lag. Beim Sturz muss oben und unten Platz sein
  // und die Kante ein Stück hinter ihr liegen, sonst bliebe sie oben stehen.
  if (blockedAt(f.map, [], x, z, MARGIN, true, floor) || (y - floor > 0.6 && (blockedAt(f.map, [], x, z, MARGIN, true, y) || [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]].some(([dx, dz]) => floorAt(f.map, x + dx!, z + dz!, y) > floor + 0.6)))) return null;
  const key = j * f.w + i;
  let cell = f.cells.get(key);
  if (!cell) f.cells.set(key, (cell = []));
  let node = cell.find((n) => Math.abs(n.y - floor) < 0.3);
  if (!node) cell.push((node = { id: f.count++, i, j, y: floor, links: null }));
  return node;
}

function linksOf(f: Field, n: Node): readonly Node[] {
  if (n.links) return n.links;
  const out: Node[] = [];
  const [x, z] = [f.x0 + n.i * GRID, f.z0 + n.j * GRID];
  const step = (di: number, dj: number): Node | null => {
    const m = nodeAt(f, n.i + di, n.j + dj, n.y);
    if (!m) return null;
    const [mx, mz] = [f.x0 + m.i * GRID, f.z0 + m.j * GRID];
    return m.y > heightAt(f.map, mx, mz) + 0.05 || climbable(f.map, x, z, mx, mz) ? m : null;
  };
  const side = { e: step(1, 0), w: step(-1, 0), s: step(0, 1), n: step(0, -1) };
  for (const m of [side.e, side.w, side.s, side.n]) if (m) out.push(m);
  // Schräg nur, wenn beide geraden Nachbarn frei sind.
  for (const [a, b, di, dj] of [[side.e, side.s, 1, 1], [side.e, side.n, 1, -1], [side.w, side.s, -1, 1], [side.w, side.n, -1, -1]] as const) {
    if (!a || !b || Math.abs(a.y - n.y) > 0.4 || Math.abs(b.y - n.y) > 0.4) continue;
    const m = step(di, dj);
    if (m) out.push(m);
  }
  n.links = out;
  return out;
}

/** Freier Knoten möglichst nah am Punkt. */
function nearest(f: Field, p: Point): Node | null {
  const ci = Math.max(0, Math.min(f.w - 1, Math.round((p.x - f.x0) / GRID)));
  const cj = Math.max(0, Math.min(f.h - 1, Math.round((p.z - f.z0) / GRID)));
  for (let r = 0; r <= 4; r += 1) {
    let best: Node | null = null;
    let near = Infinity;
    for (let dj = -r; dj <= r; dj += 1) {
      for (let di = -r; di <= r; di += 1) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const n = nodeAt(f, ci + di, cj + dj, p.y);
        if (!n) continue;
        const d = (f.x0 + n.i * GRID - p.x) ** 2 + (f.z0 + n.j * GRID - p.z) ** 2 + (n.y - p.y) ** 2 * 4;
        if (d < near) [best, near] = [n, d];
      }
    }
    if (best) return best;
  }
  return null;
}

/**
 * Weg in der Randzone eines Bauwerks von `a` nach `b` (liegt `b` draußen: zum nächsten Punkt am Rand der Zone). Ist das Ziel nicht
 * erreichbar, endet er so nah wie möglich. `null`, wenn schon der Start nicht frei ist.
 */
export function wayThrough(map: MapSpec, building: Building, a: Point, b: Point): Point[] | null {
  const f = fieldOf(map, building);
  const start = nearest(f, a);
  if (!start) return null;
  const goal = nearest(f, b);
  const to = goal ? { i: goal.i, j: goal.j, y: goal.y } : { i: (b.x - f.x0) / GRID, j: (b.z - f.z0) / GRID, y: b.y };
  const guess = (n: Node): number => Math.hypot(n.i - to.i, n.j - to.j) + Math.abs(n.y - to.y);
  const g = new Map<Node, number>([[start, 0]]);
  const from = new Map<Node, Node>();
  const closed = new Set<Node>();
  // Eimer nach gerundeten Kosten statt eines Haufens: kleine Zahlen, fester Schritt.
  const buckets: Node[][] = [];
  let low = 0;
  const push = (n: Node, cost: number): void => {
    const k = Math.floor(cost * 2);
    (buckets[k] ??= []).push(n);
    if (k < low) low = k;
  };
  low = Math.floor(guess(start) * 2);
  push(start, guess(start));
  let best = start;
  let bestAway = guess(start);
  const most = map.arena ? MAX_NODES_ARENA : MAX_NODES;
  while (low < buckets.length && closed.size < most) {
    const n = buckets[low]?.pop();
    if (!n) {
      low += 1;
      continue;
    }
    if (closed.has(n)) continue;
    closed.add(n);
    const away = guess(n);
    if (away < bestAway) [best, bestAway] = [n, away];
    if (n === goal) break;
    for (const m of linksOf(f, n)) {
      if (closed.has(m)) continue;
      const cost = g.get(n)! + Math.hypot(m.i - n.i, m.j - n.j) + Math.abs(m.y - n.y) * 0.5;
      if ((g.get(m) ?? Infinity) <= cost) continue;
      g.set(m, cost);
      from.set(m, n);
      push(m, cost + guess(m));
    }
  }
  const out: Point[] = [];
  for (let n: Node | undefined = best; n && n !== start; n = from.get(n)) out.push({ x: f.x0 + n.i * GRID, y: n.y, z: f.z0 + n.j * GRID });
  return out.reverse();
}
