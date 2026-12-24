import { blockedAt, boxesOf, climbable, heightAt, insideBox, isFlat, offMap, roofAt, slopeAt, slopeFactor, type Box, type MapSpec } from './map';
import { nearPath } from './relief';
import { MAX_SLOPE, PATH_FACTOR } from './tuning';
import type { Vec2 } from './types';

/*
 * Grobe Wegsuche der Bots über das Gelände: Raster von `NAV_CELL` Metern, Kosten = Laufzeit (Steigung, Wege), Felder mit
 * Steilhang sind gesperrt. `welt3d/src/nav` passt hier nicht: Es rechnet mit ganzzahligen Höhenstufen und einem 3D-Raster je
 * Voxel-Ebene, ohne Steigungskosten. Das Raster hängt nur an der (öffentlichen) Karte und entsteht nach und nach.
 */

export const NAV_CELL = 20;
/** Reserve unter der Grenze der Regeln, damit Bots nicht an Kanten entlangschrammen. */
const NAV_SLOPE = MAX_SLOPE * 0.8;
const MAX_NODES = 30_000;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

interface NavField {
  w: number;
  h: number;
  /** Höhe in der Feldmitte; NaN = noch nicht berechnet, `Infinity` = gesperrt. */
  height: Float32Array;
  path: Uint8Array;
  g: Float32Array;
  from: Int32Array;
  stamp: Uint32Array;
  run: number;
}
const fields = new Map<string, NavField>();

function fieldOf(map: MapSpec): NavField {
  let f = fields.get(map.id);
  if (!f) {
    const w = Math.ceil(map.size / NAV_CELL);
    const h = Math.ceil((map.depth ?? map.size) / NAV_CELL);
    const n = w * h;
    f = { w, h, height: new Float32Array(n).fill(NaN), path: new Uint8Array(n), g: new Float32Array(n), from: new Int32Array(n), stamp: new Uint32Array(n), run: 0 };
    fields.set(map.id, f);
  }
  return f;
}

const centerX = (map: MapSpec, i: number): number => (i + 0.5) * NAV_CELL - map.size / 2;
const centerZ = (map: MapSpec, j: number): number => (j + 0.5) * NAV_CELL - (map.depth ?? map.size) / 2;

function heightOf(map: MapSpec, f: NavField, i: number, j: number): number {
  const k = j * f.w + i;
  const known = f.height[k]!;
  if (!Number.isNaN(known)) return known;
  const x = centerX(map, i);
  const z = centerZ(map, j);
  let y = heightAt(map, x, z);
  for (const [dx, dz] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]] as const) if (slopeAt(map, x + dx, z + dz).steep > NAV_SLOPE) y = Infinity;
  if (boxesOf(map).some((b) => insideBox(b, x, z, 0.5)) || roofAt(map, x, z, 0.5) !== null) y = Infinity;
  f.height[k] = y;
  f.path[k] = nearPath(map, x, z) ? 1 : 0;
  return y;
}

/** Kleinster Haufen nach Kosten (Paare Schlüssel/Feld). */
class Heap {
  private readonly keys: number[] = [];
  private readonly vals: number[] = [];
  get size(): number {
    return this.keys.length;
  }
  push(key: number, val: number): void {
    const { keys, vals } = this;
    let i = keys.length;
    keys.push(key);
    vals.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p]! <= key) break;
      keys[i] = keys[p]!;
      vals[i] = vals[p]!;
      i = p;
    }
    keys[i] = key;
    vals[i] = val;
  }
  pop(): number {
    const { keys, vals } = this;
    const top = vals[0]!;
    const key = keys.pop()!;
    const val = vals.pop()!;
    const n = keys.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= n) break;
        if (c + 1 < n && keys[c + 1]! < keys[c]!) c += 1;
        if (keys[c]! >= key) break;
        keys[i] = keys[c]!;
        vals[i] = vals[c]!;
        i = c;
      }
      keys[i] = key;
      vals[i] = val;
    }
    return top;
  }
}

/** Nächstes offenes Feld um einen Punkt. */
function openCell(map: MapSpec, f: NavField, p: Vec2): [number, number] | null {
  const ci = Math.max(0, Math.min(f.w - 1, Math.floor((p.x + map.size / 2) / NAV_CELL)));
  const cj = Math.max(0, Math.min(f.h - 1, Math.floor((p.z + (map.depth ?? map.size) / 2) / NAV_CELL)));
  for (let r = 0; r <= 6; r += 1) {
    for (let dj = -r; dj <= r; dj += 1) {
      for (let di = -r; di <= r; di += 1) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const [i, j] = [ci + di, cj + dj];
        if (i >= 0 && j >= 0 && i < f.w && j < f.h && heightOf(map, f, i, j) !== Infinity) return [i, j];
      }
    }
  }
  return null;
}

/** Taugt der Punkt als frei gewähltes Ziel? Nicht im Steilhang und nichts im Weg. */
export const standable = (map: MapSpec, p: Vec2): boolean => !offMap(map, p.x, p.z) && slopeAt(map, p.x, p.z).steep <= NAV_SLOPE && !blockedAt(map, [], p.x, p.z);

/** So weit sucht `wayOut` höchstens (m, Raster 1 m). */
const OUT_REACH = 40;

/**
 * Weg Schritt für Schritt aus einer Klemme (Tritt im Steilhang, Winkel aus Kästen und Bäumen) zum nächsten freien, flacheren Punkt in
 * mindestens `far` Metern Luftlinie; `null`, wenn es keinen gibt. Breitensuche nach den Regeln des Laufens, nur auf dem Gelände.
 */
export function wayOut(map: MapSpec, walls: readonly Box[], from: Vec2, far: number): (Vec2 & { y: number })[] | null {
  const w = OUT_REACH * 2 + 1;
  const prev = new Int32Array(w * w).fill(-1);
  const at = (k: number): Vec2 => ({ x: from.x + (k % w) - OUT_REACH, z: from.z + Math.floor(k / w) - OUT_REACH });
  const start = OUT_REACH * w + OUT_REACH;
  const queue = [start];
  prev[start] = start;
  for (let n = 0; n < queue.length; n += 1) {
    const k = queue[n]!;
    const a = at(k);
    if (Math.hypot(a.x - from.x, a.z - from.z) >= far && standable(map, a)) {
      const out: (Vec2 & { y: number })[] = [];
      for (let q = k; q !== start; q = prev[q]!) out.push({ ...at(q), y: heightAt(map, at(q).x, at(q).z) });
      return out.reverse();
    }
    for (const [di, dj] of DIRS) {
      const i = (k % w) + di;
      const j = Math.floor(k / w) + dj;
      const nk = j * w + i;
      if (i < 0 || j < 0 || i >= w || j >= w || prev[nk] !== -1) continue;
      const b = at(nk);
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      if (blockedAt(map, walls, mid.x, mid.z) || blockedAt(map, walls, b.x, b.z) || !climbable(map, a.x, a.z, mid.x, mid.z) || !climbable(map, mid.x, mid.z, b.x, b.z)) continue;
      prev[nk] = k;
      queue.push(nk);
    }
  }
  return null;
}

/** Weg von `a` nach `b` als Punkte im Abstand eines Felds (ohne den Start); `null` auf flachen Karten oder ohne Weg. */
export function findWay(map: MapSpec, a: Vec2, b: Vec2): Vec2[] | null {
  if (isFlat(map)) return null;
  const f = fieldOf(map);
  const start = openCell(map, f, a);
  const goal = openCell(map, f, b);
  if (!start || !goal) return null;
  f.run += 1;
  const s = start[1] * f.w + start[0];
  const t = goal[1] * f.w + goal[0];
  const guess = (i: number, j: number): number => (Math.hypot(i - goal[0], j - goal[1]) * NAV_CELL) / PATH_FACTOR;
  const heap = new Heap();
  f.g[s] = 0;
  f.from[s] = -1;
  f.stamp[s] = f.run;
  heap.push(guess(start[0], start[1]), s);
  const closed = new Set<number>();
  while (heap.size > 0 && closed.size < MAX_NODES) {
    const k = heap.pop();
    if (closed.has(k)) continue;
    closed.add(k);
    if (k === t) break;
    const i = k % f.w;
    const j = (k - i) / f.w;
    const y = heightOf(map, f, i, j);
    for (const [di, dj] of DIRS) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= f.w || nj >= f.h) continue;
      const nk = nj * f.w + ni;
      const ny = heightOf(map, f, ni, nj);
      if (ny === Infinity || closed.has(nk)) continue;
      // Nicht schräg an einem gesperrten Feld vorbei.
      if (di !== 0 && dj !== 0 && (heightOf(map, f, ni, j) === Infinity || heightOf(map, f, i, nj) === Infinity)) continue;
      const d = Math.hypot(di, dj) * NAV_CELL;
      const slope = (ny - y) / d;
      if (slope > NAV_SLOPE) continue;
      const cost = f.g[k]! + d / (slopeFactor(slope) * (f.path[nk] && f.path[k] ? PATH_FACTOR : 1));
      if (f.stamp[nk] === f.run && f.g[nk]! <= cost) continue;
      f.stamp[nk] = f.run;
      f.g[nk] = cost;
      f.from[nk] = k;
      heap.push(cost + guess(ni, nj), nk);
    }
  }
  if (!closed.has(t)) return null;
  const out: Vec2[] = [];
  for (let k = t; k !== s && k >= 0; k = f.from[k]!) {
    const i = k % f.w;
    const p = { x: centerX(map, i), z: centerZ(map, (k - i) / f.w) };
    // Auf Wegen genau auf den Weg, damit das Lauftempo stimmt.
    const near = f.path[k] ? nearPath(map, p.x, p.z) : null;
    out.push(near && !offMap(map, near.x, near.z) ? { x: near.x, z: near.z } : p);
  }
  return out.reverse();
}
