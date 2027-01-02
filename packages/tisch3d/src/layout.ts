/**
 * Lage der Stellen auf dem Tisch (Tisch-Baukasten S1, #964): reine Rechnung, ohne three.js.
 * Ursprung ist die Mitte der Tischplatte (y = 0 = Oberseite); +z zeigt zum eigenen Platz.
 */
import type { HillSpec, RackZone, Spot, Zone } from '@brett-und-blatt/engine';

export type Vec3 = [number, number, number];

/** Höhe der Brettoberfläche über der Tischplatte (Platte 16 mm, wie bisher). */
export const BOARD_TOP = 0.018;
/** Abstand der Steine einer Vorratsreihe (m). */
export const ROW_STEP = 0.042;
/** Gestell: Unterkante über der Tischplatte und Versatz nach hinten. */
export const RACK_BASE = 0.03;
export const RACK_Z = -0.05;

/** Höhe des Bergs über seiner Wiese im Abstand `r` von der Mitte (m): sanft auslaufend, oben flach. */
export function hillHeight(hill: Pick<HillSpec, 'foot' | 'top' | 'height'>, r: number): number {
  const t = Math.max(0, Math.min(1, (hill.foot - r) / (hill.foot - hill.top)));
  return hill.height * (0.5 * t + 0.5 * t * t * (3 - 2 * t));
}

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
      return [x + (zone.at?.[0] ?? 0), BOARD_TOP, z + (zone.at?.[1] ?? 0)];
    }
    case 'points': {
      const [x, z] = zone.points[at] ?? [0, 0];
      return [x, BOARD_TOP + (zone.hill ? hillHeight(zone.hill, Math.hypot(x, z)) : 0), z];
    }
    case 'rack':
      return target ? [rackColumnX(zone, at), RACK_BASE + (zone.rows * zone.cell) / 2, RACK_Z] : rackCell(zone, at);
    case 'supply':
      if (zone.style === 'row') return [zone.at[0], BOARD_TOP, zone.at[1] + at * ROW_STEP];
      return [zone.at[0], zone.style === 'single' ? (zone.y ?? 0) : 0, zone.at[1]];
    case 'buttons':
      return zone.buttons[at]?.at ?? [0, 0, 0];
    default:
      // Kartenzonen: Lage hängt von der Zahl der Karten ab, siehe `cardSpotPosition` in cards.tsx.
      return [0, 0, 0];
  }
}

/** Kleinster Abstand zweier Punkte einer Zone (m); so weit darf eine runde Trefferfläche höchstens reichen, ohne den Nachbarn zu treffen. */
export function pointSpacing(points: readonly (readonly [number, number])[]): number {
  let best = Infinity;
  for (let i = 0; i < points.length; i++)
    for (let k = i + 1; k < points.length; k++) {
      const d = Math.hypot(points[i]![0] - points[k]![0], points[i]![1] - points[k]![1]);
      if (d > 1e-6 && d < best) best = d;
    }
  return best;
}

/** Zone zu einer Stelle. */
export const zoneOf = (zones: readonly Zone[], spot: Spot): Zone | undefined => zones.find((z) => z.id === spot.zone);

/** Richtung für den räumlichen Fokus (Steuerkreuz, Pfeiltasten); „oben“ ist vom eigenen Platz weg (−z). */
export type FocusDirection = 'up' | 'down' | 'left' | 'right';

/** Ein Ziel für den Fokus: Kennung und Lage auf dem Tisch (bei Gestellen zählt die Höhe als −z). */
export interface FocusPoint {
  key: string;
  x: number;
  z: number;
}

/**
 * Nächstes Ziel in Pfeilrichtung (Tisch-Baukasten S2, #965): Kandidaten liegen in der Richtung
 * (Winkel höchstens 60° zur Achse); bevorzugt wird das nächste, Abweichung zur Seite zählt doppelt.
 * Ohne Fokus beginnt er beim Ziel, das dem eigenen Platz am nächsten liegt (größtes z, dann kleinstes x).
 */
export function stepFocus(points: readonly FocusPoint[], current: string | null, dir: FocusDirection): string | null {
  if (points.length === 0) return null;
  const here = points.find((p) => p.key === current);
  if (!here) return [...points].sort((a, b) => b.z - a.z || a.x - b.x)[0]!.key;
  const [ax, az] = dir === 'up' ? [0, -1] : dir === 'down' ? [0, 1] : dir === 'left' ? [-1, 0] : [1, 0];
  let best: FocusPoint | null = null;
  let bestScore = Infinity;
  for (const p of points) {
    if (p.key === here.key) continue;
    const dx = p.x - here.x;
    const dz = p.z - here.z;
    const along = dx * ax + dz * az;
    const side = Math.abs(dx * az - dz * ax);
    if (along <= 1e-6 || side > along * Math.tan(Math.PI / 3)) continue;
    const score = along + 2 * side;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best ? best.key : here.key;
}
