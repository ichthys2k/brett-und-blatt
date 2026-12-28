/**
 * Höhe der Felder. Der Kern hält für seinen Ort eine eigene Abschrift in ganzen Zentimetern, gemessen in der Feldmitte und
 * absolut wie im Höhenvertrag (`packages/gelaende`). `null` heißt: überall 0, so rechnen alle Orte ohne Gelände.
 *
 * Die Höhe entscheidet nur, wo gebaut werden darf und was miteinander verbunden ist. Tempo und Reihenfolge der Waren ändert sie
 * nicht. Eine Bahn liegt auf dem Boden, ein Haus steht eben auf dem höchsten seiner Felder. Verbunden ist nur, was höchstens
 * `MAX_RISE` auseinanderliegt; alles andere gilt, als läge dort nichts.
 *
 * Unter Gebautem ist die Höhe fest (`checkEdit`), eine bestehende Verbindung reißt also nie durch Graben ab. Eine Abschrift
 * wird nie an Ort und Stelle geändert, sondern ersetzt; Abbilder dürfen sie deshalb teilen.
 */
import { CELL_M, HEIGHT_MAX, HEIGHT_MIN } from '@brett-und-blatt/gelaende';
import type { Cm, HeightField } from '@brett-und-blatt/gelaende';
import { neighbour } from './grid';
import { MAX_RISE, MAX_UNEVEN } from './types';
import type { BeltCell, BuildingType, CellKey } from './types';

/** Höhen aller Felder oder `null` für ebenen Grund auf 0. */
export type Heights = Int16Array | null;

/** Was es braucht, um eine Höhe nachzusehen. */
export interface Relief {
  width: number;
  height: number;
  heights: Heights;
}
type Footing = Pick<BuildingType, 'width' | 'height'>;

export const validHeight = (cm: unknown): cm is Cm => Number.isInteger(cm) && (cm as number) >= HEIGHT_MIN && (cm as number) <= HEIGHT_MAX;

/** Höhe eines Felds und der Bahn darauf. Eine Brücke zählt wie die Bahn darunter. */
export const heightOf = (site: Relief, cell: CellKey): Cm => (site.heights ? site.heights[cell]! : 0);

/** Tiefstes und höchstes Feld einer Grundfläche, die ganz auf der Baufläche liegt. */
function range(site: Relief, at: CellKey, { width, height }: Footing): [low: Cm, high: Cm] {
  let [low, high] = [Infinity, -Infinity];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const h = heightOf(site, at + y * site.width + x);
      if (h < low) low = h;
      if (h > high) high = h;
    }
  }
  return [low, high];
}

/** Höhe, auf der ein Gebäude steht. */
export const levelOf = (site: Relief, at: CellKey, type: Footing): Cm => (site.heights ? range(site, at, type)[1] : 0);

/** Ist der Grund eben genug für das Gebäude? */
export function isLevel(site: Relief, at: CellKey, type: Footing): boolean {
  if (!site.heights) return true;
  const [low, high] = range(site, at, type);
  return high - low <= MAX_UNEVEN;
}

/** Schafft eine Bahn diesen Unterschied von Feld zu Feld? */
export const canClimb = (a: Cm, b: Cm): boolean => Math.abs(a - b) <= MAX_RISE;

/** Reicht eine Bahn auf `cell` an das Gebäude heran? */
export const reaches = (site: Relief, cell: CellKey, b: { at: CellKey; type: Footing }): boolean =>
  !site.heights || canClimb(heightOf(site, cell), levelOf(site, b.at, b.type));

/** Erstes Feld, das auf ein anderes Feld derselben neuen Bahn zeigt und es wegen der Steigung nicht erreicht, sonst -1. */
export function steepCell(site: Relief, cells: readonly BeltCell[]): CellKey {
  if (!site.heights) return -1;
  const laid = new Set(cells.map((c) => c.at));
  for (const { at, dir } of cells) {
    const next = neighbour(at, dir, site.width, site.height);
    if (laid.has(next) && !canClimb(heightOf(site, at), heightOf(site, next))) return at;
  }
  return -1;
}

/** Abschrift mit geänderten Feldern. Ist danach alles 0, bleibt `null`. */
export function withHeights(site: Relief, changes: readonly (readonly [cell: CellKey, cm: Cm])[]): Heights {
  const next = site.heights ? site.heights.slice() : new Int16Array(site.width * site.height);
  for (const [cell, cm] of changes) next[cell] = cm;
  return next.some((cm) => cm !== 0) ? next : null;
}

/**
 * Schreibt die Höhen einer Baufläche vom Gelände ab. `(i, j)` ist der Geländepunkt an ihrer Ecke oben links, je Punktabstand
 * liegen 2 × 2 Felder. Das Ergebnis ist die Höhe des Geländenetzes in der Feldmitte (`heightAt`), aber ganzzahlig gerundet.
 */
export function heightsFrom(field: Pick<HeightField, 'cm'>, i: number, j: number, width: number, height: number): Heights {
  const list = new Int16Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [pi, pj] = [i + Math.floor(x / CELL_M), j + Math.floor(y / CELL_M)];
      const [b, c] = [field.cm(pi + 1, pj), field.cm(pi, pj + 1)];
      // Vierfache Höhe: Die Teilung des Netzes läuft von b nach c, die Feldmitten liegen bei einem und drei Vierteln.
      const four = x % 2 === y % 2 ? 2 * field.cm(pi + (x % 2), pj + (y % 2)) + b + c : x % 2 ? 3 * b + c : b + 3 * c;
      list[y * width + x] = Math.floor((four + 2) / 4);
    }
  }
  return list.some((cm) => cm !== 0) ? list : null;
}
