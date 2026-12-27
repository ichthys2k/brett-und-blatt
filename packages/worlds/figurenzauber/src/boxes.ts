/* Bausteine der Karten-Datenmodule: Kästen aus Grenzen, Wände mit Öffnungen, Leitern. */
import type { FzBox, FzLadder } from './map';
import type { Vec3 } from './types';

export type Rect = [x0: number, x1: number, z0: number, z1: number];
export type Wall = NonNullable<FzBox['wall']>;
/** Öffnung in einer Wand: Anfang und Ende entlang der Wand, Unter- und Oberkante. */
export type Hole = [from: number, to: number, y0: number, y1: number];

export const SMOOTH: Wall = { noJump: true, noLedge: true };
const r = (v: number) => Math.round(v * 1000) / 1000;

export function box(look: string, [x0, x1, z0, z1]: Rect, y0: number, y1: number, wall?: Wall): FzBox {
  return { x: r((x0 + x1) / 2), y: r(y0), z: r((z0 + z1) / 2), w: r(x1 - x0), h: r(y1 - y0), d: r(z1 - z0), look, ...(wall ? { wall } : {}) };
}

/** Rechtecke ohne die Aussparungen (Decken und Böden mit Luken). */
export function cut(area: Rect, holes: readonly Rect[]): Rect[] {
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

/** Wand entlang `axis` (Dicke `t0`–`t1` quer dazu) mit Türen und Fenstern. */
export function wall(look: string, axis: 'x' | 'z', [from, to]: [number, number], [t0, t1]: [number, number], y0: number, y1: number, holes: readonly Hole[] = [], tags?: Wall): FzBox[] {
  const at = (a: number, b: number, lo: number, hi: number) => box(look, axis === 'x' ? [a, b, t0, t1] : [t0, t1, a, b], lo, hi, tags);
  const out: FzBox[] = [];
  let pos = from;
  for (const [a, b, lo, hi] of [...holes].sort((p, q) => p[0] - q[0])) {
    if (a > pos) out.push(at(pos, a, y0, y1));
    if (lo > y0) out.push(at(a, b, y0, lo));
    if (hi < y1) out.push(at(a, b, hi, y1));
    pos = b;
  }
  if (to > pos) out.push(at(pos, to, y0, y1));
  return out;
}

/** Leiter an einer Wandfläche: `face` ist der Punkt an der Wand, `n` zeigt von ihr weg. */
export function ladder(face: [number, number], n: Vec3, y0: number, y1: number): FzLadder {
  const [fx, fz] = face;
  const thick = 0.4;
  return { x: r(fx + (n[0] * thick) / 2), y: y0, z: r(fz + (n[2] * thick) / 2), w: n[0] ? thick : 1, h: r(y1 - y0), d: n[2] ? thick : 1, n };
}
