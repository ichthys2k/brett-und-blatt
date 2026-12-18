import { LINE_RANGE, movePoint, onLine, type GridPoint, type LineTask } from '@brett-und-blatt/engine';

/*
 * Gerade zeichnen (#1779): Zustand des Gitters ohne Oberfläche. Höchstens zwei gesetzte Punkte; ein dritter ersetzt den ältesten.
 */

export const GRID_CELL = 28;
export const GRID_PAD = 24;
export const GRID_SIZE = GRID_PAD * 2 + 2 * LINE_RANGE * GRID_CELL;

/** Bildkoordinaten (Bildpunkte der Zeichnung) zu einer Gitterstelle. */
export const toX = (x: number): number => GRID_PAD + (x + LINE_RANGE) * GRID_CELL;
export const toY = (y: number): number => GRID_PAD + (LINE_RANGE - y) * GRID_CELL;

/** Die nächste Gitterstelle zu einer Stelle in Bildkoordinaten, begrenzt aufs Gitter. */
export function snapToGrid(vx: number, vy: number): GridPoint {
  const clamp = (v: number) => Math.min(LINE_RANGE, Math.max(-LINE_RANGE, v));
  return { x: clamp(Math.round((vx - GRID_PAD) / GRID_CELL - LINE_RANGE)), y: clamp(Math.round(LINE_RANGE - (vy - GRID_PAD) / GRID_CELL)) };
}

export const samePoint = (p: GridPoint, q: GridPoint): boolean => p.x === q.x && p.y === q.y;

/** Setzt einen Punkt: liegt schon einer da, wird er entfernt; sonst kommt er dazu, ein dritter ersetzt den ältesten. */
export function togglePoint(points: readonly GridPoint[], p: GridPoint): GridPoint[] {
  if (points.some((q) => samePoint(q, p))) return points.filter((q) => !samePoint(q, p));
  return points.length >= 2 ? [points[1]!, p] : [...points, p];
}

/** Die Bildkoordinaten der Geraden durch zwei Punkte, über das ganze Gitter gezogen; null, wenn die Punkte gleich sind. */
export function lineSegment(p: GridPoint, q: GridPoint): { x1: number; y1: number; x2: number; y2: number } | null {
  if (samePoint(p, q)) return null;
  const reach = LINE_RANGE + 1;
  if (p.x === q.x) return { x1: toX(p.x), y1: toY(-reach), x2: toX(p.x), y2: toY(reach) };
  const slope = (q.y - p.y) / (q.x - p.x);
  const at = (x: number) => p.y + slope * (x - p.x);
  return { x1: toX(-reach), y1: toY(at(-reach)), x2: toX(reach), y2: toY(at(reach)) };
}

/** Der Zustand eines Punkts für Farbe und Beschriftung. */
export const pointState = (task: LineTask, p: GridPoint): 'ok' | 'bad' => (onLine(task, p) ? 'ok' : 'bad');

export { movePoint };
