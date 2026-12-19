/*
 * Treffertest und Navigation für Bildzonen (Lernart „Bild-Hotspot“, #2012; Konzept `docs/spiele/lernen-hotspot.md`, Abschnitt 5). Die Zonen sind
 * die Masken aus dem Anki-Feld „Occlusion“ (`parseOcclusion`): Rechteck, Ellipse oder Vieleck, Koordinaten als Anteil der Bildgröße (0 bis 1).
 * Alles hier sind reine Funktionen ohne Browser; die Oberfläche rechnet Pixel in Anteile um.
 */
import type { OcclusionShape } from './occlusion';

/** Flächeninhalt einer Zone (in Anteilen der Bildfläche); damit gewinnt bei Überlappung die kleinste. */
export function zoneArea(shape: OcclusionShape): number {
  if (shape.kind === 'rect') return Math.abs(shape.width * shape.height);
  if (shape.kind === 'ellipse') return Math.PI * Math.abs(shape.rx * shape.ry);
  let sum = 0;
  shape.points.forEach(([x, y], i) => {
    const [nx, ny] = shape.points[(i + 1) % shape.points.length]!;
    sum += x * ny - nx * y;
  });
  return Math.abs(sum) / 2;
}

/** Mitte einer Zone: Rechteck und Ellipse die Mitte der Form, Vieleck der Mittelwert der Ecken. */
export function zoneCenter(shape: OcclusionShape): [number, number] {
  if (shape.kind === 'rect') return [shape.left + shape.width / 2, shape.top + shape.height / 2];
  if (shape.kind === 'ellipse') return [shape.left + shape.rx, shape.top + shape.ry];
  const n = shape.points.length;
  return [shape.points.reduce((s, p) => s + p[0], 0) / n, shape.points.reduce((s, p) => s + p[1], 0) / n];
}

/** Ankerpunkt der Nummer `n` einer Tafel: die angegebene Stelle, sonst die Mitte der Form; null, wenn es die Nummer nicht gibt. */
export function zoneAnchor(board: { shapes: readonly OcclusionShape[]; anchors?: Readonly<Record<number, readonly [number, number]>> }, n: number): [number, number] | null {
  const given = board.anchors?.[n];
  if (given) return [given[0], given[1]];
  const shape = board.shapes.find((s) => s.n === n);
  return shape ? zoneCenter(shape) : null;
}

/** Liegt der Punkt in der Zone? Vieleck mit dem Strahlverfahren, Ellipse über (dx/rx)² + (dy/ry)² ≤ 1. */
function inside(shape: OcclusionShape, x: number, y: number): boolean {
  if (shape.kind === 'rect') return x >= shape.left && x <= shape.left + shape.width && y >= shape.top && y <= shape.top + shape.height;
  if (shape.kind === 'ellipse') {
    if (shape.rx <= 0 || shape.ry <= 0) return false;
    const [cx, cy] = zoneCenter(shape);
    return ((x - cx) / shape.rx) ** 2 + ((y - cy) / shape.ry) ** 2 <= 1;
  }
  let hit = false;
  const pts = shape.points;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]!;
    const [xj, yj] = pts[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Abstand eines Punkts zur Strecke (a, b). */
function segmentDistance(x: number, y: number, [ax, ay]: readonly [number, number], [bx, by]: readonly [number, number]): number {
  const [dx, dy] = [bx - ax, by - ay];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

/**
 * Abstand eines Punkts zum Rand der Zone (0 innen). `aspect` ist Breite : Höhe des Bildes: Es macht die Abstände in x und y vergleichbar,
 * der Abstand wird in Bildhöhen gemessen. Bei der Ellipse ist er eine gute Näherung, genau genug für „nächste Zone in 22 px“.
 */
function distanceTo(shape: OcclusionShape, x: number, y: number, aspect: number): number {
  if (inside(shape, x, y)) return 0;
  const scale = ([px, py]: readonly [number, number]): [number, number] => [px * aspect, py];
  if (shape.kind === 'rect') {
    const dx = Math.max(shape.left - x, 0, x - (shape.left + shape.width));
    const dy = Math.max(shape.top - y, 0, y - (shape.top + shape.height));
    return Math.hypot(dx * aspect, dy);
  }
  if (shape.kind === 'ellipse') {
    const [cx, cy] = zoneCenter(shape);
    const r = Math.hypot((x - cx) / shape.rx, (y - cy) / shape.ry);
    return Math.max(0, (r - 1) * Math.min(shape.rx * aspect, shape.ry));
  }
  const [sx, sy] = scale([x, y]);
  let best = Infinity;
  shape.points.forEach((p, i) => {
    const q = shape.points[(i + 1) % shape.points.length]!;
    best = Math.min(best, segmentDistance(sx, sy, scale(p), scale(q)));
  });
  return best;
}

/**
 * Die Zone an einem Punkt (Anteile 0 bis 1): bei Überlappung die mit der kleinsten Fläche (der Zellkern liegt im Zellplasma). Ohne Treffer
 * die nächste Zone, deren Rand höchstens `tolerance` entfernt ist (in Bildhöhen; `aspect` = Breite : Höhe des Bildes), sonst null.
 */
export function zoneAt(shapes: readonly OcclusionShape[], x: number, y: number, tolerance = 0, aspect = 1): number | null {
  let best: OcclusionShape | null = null;
  for (const s of shapes) if (inside(s, x, y) && (!best || zoneArea(s) < zoneArea(best))) best = s;
  if (best) return best.n;
  if (tolerance <= 0) return null;
  let near: { n: number; d: number } | null = null;
  for (const s of shapes) {
    const d = distanceTo(s, x, y, aspect);
    if (d <= tolerance && (!near || d < near.d)) near = { n: s.n, d };
  }
  return near ? near.n : null;
}

export type ZoneDirection = 'up' | 'down' | 'left' | 'right';

/**
 * Die nächste Zone von `from` aus in einer Richtung: Sie liegt im 90°-Kegel der Richtung (die Verschiebung quer ist nicht größer als die
 * entlang), unter mehreren gewinnt die nächste. `anchors` je Nummer. Gibt es keine, null (die Tabulatortaste erreicht trotzdem jede).
 */
export function zoneInDirection(anchors: Readonly<Record<number, readonly [number, number]>>, from: number, dir: ZoneDirection): number | null {
  const start = anchors[from];
  if (!start) return null;
  let best: { n: number; d: number } | null = null;
  for (const [key, at] of Object.entries(anchors)) {
    const n = Number(key);
    if (n === from) continue;
    const [dx, dy] = [at[0] - start[0], at[1] - start[1]];
    const along = dir === 'right' ? dx : dir === 'left' ? -dx : dir === 'down' ? dy : -dy;
    const across = dir === 'left' || dir === 'right' ? dy : dx;
    if (along <= 0 || Math.abs(across) > along) continue;
    const d = Math.hypot(dx, dy);
    if (!best || d < best.d) best = { n, d };
  }
  return best ? best.n : null;
}

/** Lage eines Punkts in Worten (3 × 3 Felder): „oben links“, „oben“, „oben rechts“, „links“, „Mitte“ … nie die Beschriftung. */
export function zonePlace([x, y]: readonly [number, number]): string {
  const col = x < 1 / 3 ? 0 : x < 2 / 3 ? 1 : 2;
  const row = y < 1 / 3 ? 0 : y < 2 / 3 ? 1 : 2;
  const names = [
    ['oben links', 'oben', 'oben rechts'],
    ['links', 'Mitte', 'rechts'],
    ['unten links', 'unten', 'unten rechts'],
  ] as const;
  return names[row]![col]!;
}
