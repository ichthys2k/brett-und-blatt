/**
 * Lage der Stellen auf dem Tisch (Tisch-Baukasten S1, #964): reine Rechnung, ohne three.js.
 * Ursprung ist die Mitte der Tischplatte (y = 0 = Oberseite); +z zeigt zum eigenen Platz.
 */
import type { RackZone, Spot, Zone } from '@brett-und-blatt/engine';

export type Vec3 = [number, number, number];

/** Höhe der Brettoberfläche über der Tischplatte (Platte 16 mm, wie bisher). */
export const BOARD_TOP = 0.018;
/** Abstand der Steine einer Vorratsreihe (m). */
export const ROW_STEP = 0.042;
/** Gestell: Unterkante über der Tischplatte und Versatz nach hinten. */
export const RACK_BASE = 0.03;
export const RACK_Z = -0.05;

export const gridCell = (cols: number, rows: number, cell: number, at: number): [number, number] => [((at % cols) - (cols - 1) / 2) * cell, (Math.floor(at / cols) - (rows - 1) / 2) * cell];

export const rackColumnX = (zone: RackZone, col: number): number => (col - (zone.cols - 1) / 2) * zone.cell;

/** Mitte eines Felds im Gestell (Spalte ⌊i/rows⌋, Zeile i mod rows von unten). */
export function rackCell(zone: RackZone, index: number): Vec3 {
  const col = Math.floor(index / zone.rows);
  const row = index % zone.rows;
  return [rackColumnX(zone, col), RACK_BASE + (row + 0.5) * zone.cell, RACK_Z];
}

/**
 * Lage eines Objekts in seiner Zone. Bei Gestellen ist `at` ein Feld, bei Handlungen (`target`)
 * eine Spalte; die Spalte liegt dann mittig vor dem Gestell.
 */
export function spotPosition(zone: Zone, at: number, target = false): Vec3 {
  switch (zone.kind) {
    case 'grid': {
      const [x, z] = gridCell(zone.cols, zone.rows, zone.cell, at);
      return [x, BOARD_TOP, z];
    }
    case 'points': {
      const [x, z] = zone.points[at] ?? [0, 0];
      return [x, BOARD_TOP, z];
    }
    case 'rack':
      return target ? [rackColumnX(zone, at), RACK_BASE + (zone.rows * zone.cell) / 2, RACK_Z] : rackCell(zone, at);
    case 'supply':
      if (zone.style === 'row') return [zone.at[0], BOARD_TOP, zone.at[1] + at * ROW_STEP];
      return [zone.at[0], zone.style === 'single' ? (zone.y ?? 0) : 0, zone.at[1]];
    case 'buttons':
      return zone.buttons[at]?.at ?? [0, 0, 0];
  }
}

/** Zone zu einer Stelle. */
export const zoneOf = (zones: readonly Zone[], spot: Spot): Zone | undefined => zones.find((z) => z.id === spot.zone);
