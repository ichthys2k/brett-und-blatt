/*
 * Würfelgebäude als Höhenplan: `heights[z][x]` Würfel übereinander, z = 0 ist die vordere Reihe. Daraus die Ansichten
 * von oben (Grundriss), vorne (Aufriss), rechts und links als Kästchenbilder. Rein, ohne DOM.
 */
import type { Rng } from '@brett-und-blatt/engine';

export type Heights = number[][];
export type View = 'oben' | 'vorne' | 'rechts' | 'links';
export const VIEWS: readonly { id: View; label: string }[] = [
  { id: 'oben', label: 'Grundriss (von oben)' },
  { id: 'vorne', label: 'Aufriss (von vorne)' },
  { id: 'rechts', label: 'Ansicht von rechts' },
  { id: 'links', label: 'Ansicht von links' },
];
export const MAX_HEIGHT = 3;

const column = (values: number[], rows: number) => values.map((h) => Array.from({ length: rows }, (_, r) => r >= rows - h));

/** Bild einer Ansicht: Zeilen von oben nach unten, `true` = Kästchen belegt. Beim Grundriss liegt vorne unten. */
export function viewOf(heights: Heights, view: View): boolean[][] {
  if (view === 'oben') return [...heights].reverse().map((row) => row.map((h) => h > 0));
  const width = heights[0]!.length;
  // Von vorne je Spalte das höchste; von rechts je Reihe (vorne links), von links gespiegelt.
  const front = Array.from({ length: width }, (_, x) => Math.max(...heights.map((row) => row[x]!)));
  const side = heights.map((row) => Math.max(...row));
  const tops = view === 'vorne' ? front : view === 'rechts' ? side : [...side].reverse();
  const columns = column(tops, MAX_HEIGHT);
  return Array.from({ length: MAX_HEIGHT }, (_, r) => columns.map((c) => c[r]!));
}

/** Schneidet leere Ränder ab, damit nur die Form zählt, nicht ihre Lage im Raster. */
export function trimView(view: boolean[][]): string {
  const rows = view.flatMap((row, r) => (row.some(Boolean) ? [r] : []));
  const cols = view[0]!.flatMap((_, c) => (view.some((row) => row[c]) ? [c] : []));
  if (!rows.length) return '';
  return view
    .slice(rows[0], rows[rows.length - 1]! + 1)
    .map((row) => row.slice(cols[0], cols[cols.length - 1]! + 1).map((v) => (v ? '#' : '.')).join(''))
    .join('/');
}

export const sameView = (a: boolean[][], b: boolean[][]): boolean => trimView(a) === trimView(b);

export const emptyHeights = (cols: number, rows: number): Heights => Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));

const connected = (h: Heights): boolean => {
  const cells = h.flatMap((row, z) => row.flatMap((v, x) => (v ? [`${x},${z}`] : [])));
  const seen = new Set(cells.slice(0, 1));
  const queue = [...seen];
  while (queue.length) {
    const [x, z] = queue.pop()!.split(',').map(Number) as [number, number];
    for (const n of [`${x + 1},${z}`, `${x - 1},${z}`, `${x},${z + 1}`, `${x},${z - 1}`])
      if (cells.includes(n) && !seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
  }
  return seen.size === cells.length;
};

/** Zusammenhängendes Gebäude mit verschiedenen Höhen. `rows` ist die Tiefe. */
export function randomBuilding(rng: Rng, cols: number, rows: number): Heights {
  for (;;) {
    const h = emptyHeights(cols, rows).map((row) => row.map(() => (rng.chance(0.55) ? 1 + rng.int(MAX_HEIGHT) : 0)));
    const values = h.flat().filter((v) => v > 0);
    if (values.length >= 3 && new Set(values).size >= 2 && h.every((row) => row.some(Boolean)) && connected(h)) return h;
  }
}

/** Erfüllt ein Gebäude alle vorgegebenen Ansichten? Jede passende Bauweise zählt. */
export const matchesViews = (built: Heights, target: Heights, views: readonly View[]): boolean =>
  views.every((v) => sameView(viewOf(built, v), viewOf(target, v)));
