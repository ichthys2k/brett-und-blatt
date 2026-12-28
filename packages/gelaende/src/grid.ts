/**
 * Raster und Maße des abbaubaren Geländes. Alles, was gespeichert oder zwischen Geräten verglichen wird, ist eine ganze Zahl.
 *
 * Ein Rasterpunkt `(i, j)` liegt bei `(2·i, 2·j)` Metern (x nach Osten, z nach Süden) und steht für die Säule von 2 × 2 m um ihn herum.
 * Die Punkte liegen damit genau auf den Eckpunkten des Geländenetzes der Welt (Kacheln von 64 m). Zwischen vier Punkten liegen
 * 2 × 2 Baufelder der Fabrik (je 1 m): Wer eine Fläche ebnet, ebnet alle Punkte in ihr und an ihrem Rand.
 */

/** Abstand der Rasterpunkte in Metern. Trägt laut Abbau-Probe auch auf schwachen Geräten; bei einer Änderung `TILE_CELLS` mitziehen. */
export const CELL_M = 2;
/** Punkte je Kante einer Kachel; 32 · 2 m = 64 m wie die Kacheln des Geländenetzes. */
export const TILE_CELLS = 32;
export const TILE_M = CELL_M * TILE_CELLS;

/** Höhen sind Zentimeter. */
export type Cm = number;
export const CM_PER_M = 100;
/** Grenzen jeder Höhe; passt in `Int16Array`. */
export const HEIGHT_MIN: Cm = -5_000;
export const HEIGHT_MAX: Cm = 30_000;

/**
 * Menge: 1 Einheit = 1 cm Höhe einer Säule. Eine Ware ist ein Kubikmeter, also 25 Einheiten. Gutgeschrieben werden immer
 * Einheiten, der Rest unter einer Ware bleibt stehen (`toWares`); so geht beim Graben nichts verloren.
 */
export const UNITS_PER_WARE = CM_PER_M / (CELL_M * CELL_M);

export function toWares(units: number): { wares: number; rest: number } {
  const wares = Math.floor(units / UNITS_PER_WARE);
  return { wares, rest: units - wares * UNITS_PER_WARE };
}

/** Höhe in Metern (Kommazahl der Welt) als ganze Zentimeter, auf die Grenzen beschränkt. */
export function toCm(metres: number): Cm {
  // `+ 0` macht aus -0 eine gewöhnliche 0, sonst unterscheiden sich gleiche Höhen im Vergleich.
  return Math.min(HEIGHT_MAX, Math.max(HEIGHT_MIN, Math.round(metres * CM_PER_M))) + 0;
}

export type TileKey = `${number},${number}`;
export const tileKey = (tx: number, tz: number): TileKey => `${tx},${tz}`;

/** Kachel eines Punkts und seine Nummer darin (Zeile für Zeile, 0 bis 1023). Gilt auch für negative Punkte. */
export function locate(i: number, j: number): { tx: number; tz: number; index: number } {
  const tx = Math.floor(i / TILE_CELLS);
  const tz = Math.floor(j / TILE_CELLS);
  return { tx, tz, index: (j - tz * TILE_CELLS) * TILE_CELLS + (i - tx * TILE_CELLS) };
}

/** Nächster Rasterpunkt zu einer Stelle der Welt. */
export const nearestPoint = (x: number, z: number): { i: number; j: number } => ({ i: Math.round(x / CELL_M) + 0, j: Math.round(z / CELL_M) + 0 });
