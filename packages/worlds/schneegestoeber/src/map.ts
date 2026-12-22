import { Rng } from '@brett-und-blatt/engine';
import { FIGURE_RADIUS } from './tuning';

/* Karte als reine Daten: Quadrat mit Mitte im Ursprung, x nach rechts, z nach vorn. */

export type PlaceClass = 'hot' | 'town' | 'village';

export interface Place {
  id: string;
  name: string;
  class: PlaceClass;
  x: number;
  z: number;
  r: number;
}

/** Achsparalleler Kasten als Deckung: Mitte, Breite (x), Tiefe (z), Höhe. */
export interface Box {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

/** Runder Hügel; ohne Hügel ist die Karte flach. */
export interface Hill {
  x: number;
  z: number;
  r: number;
  h: number;
}

export interface MapSpec {
  id: string;
  /** Kantenlänge. */
  size: number;
  hills?: readonly Hill[];
  places: readonly Place[];
  obstacles: readonly Box[];
  campfires: readonly { x: number; z: number }[];
}

export function heightAt(map: MapSpec, x: number, z: number): number {
  let y = 0;
  for (const hill of map.hills ?? []) {
    const d2 = (x - hill.x) ** 2 + (z - hill.z) ** 2;
    if (d2 < hill.r * hill.r) y += hill.h * (1 - d2 / (hill.r * hill.r)) ** 2;
  }
  return y;
}

export const insideBox = (b: Box, x: number, z: number, margin = 0): boolean => Math.abs(x - b.x) <= b.w / 2 + margin && Math.abs(z - b.z) <= b.d / 2 + margin;

/* Raster über die festen Kästen der Karte, damit Sichtlinien und Schritte nicht jeden Kasten prüfen. */
const CELL = 25;
const GRID_PAD = 1;
const NONE: readonly Box[] = [];
const grids = new WeakMap<readonly Box[], Map<number, Box[]>>();
const cellAxis = (v: number): number => Math.floor(v / CELL);
const cellKey = (cx: number, cz: number): number => (cx + 4096) * 8192 + cz + 4096;

function cellsOf(boxes: readonly Box[]): Map<number, Box[]> {
  let grid = grids.get(boxes);
  if (!grid) {
    grid = new Map();
    for (const b of boxes) {
      for (let cx = cellAxis(b.x - b.w / 2 - GRID_PAD); cx <= cellAxis(b.x + b.w / 2 + GRID_PAD); cx += 1) {
        for (let cz = cellAxis(b.z - b.d / 2 - GRID_PAD); cz <= cellAxis(b.z + b.d / 2 + GRID_PAD); cz += 1) {
          const key = cellKey(cx, cz);
          const list = grid.get(key);
          if (list) list.push(b);
          else grid.set(key, [b]);
        }
      }
    }
    grids.set(boxes, grid);
  }
  return grid;
}

export function blockedAt(map: MapSpec, walls: readonly Box[], x: number, z: number, margin = FIGURE_RADIUS): boolean {
  const half = map.size / 2;
  if (Math.abs(x) > half || Math.abs(z) > half) return true;
  // Spielraum bis `GRID_PAD` ist im Raster mitgedacht.
  for (const b of cellsOf(map.obstacles).get(cellKey(cellAxis(x), cellAxis(z))) ?? NONE) if (insideBox(b, x, z, margin)) return true;
  for (const b of walls) if (insideBox(b, x, z, margin)) return true;
  return false;
}

/** Schneidet die Strecke den Grundriss des Kastens? (Schnitt je Achse.) */
function crosses(b: Box, ax: number, az: number, bx: number, bz: number): boolean {
  const hw = b.w / 2;
  const hd = b.d / 2;
  if (Math.min(ax, bx) > b.x + hw || Math.max(ax, bx) < b.x - hw || Math.min(az, bz) > b.z + hd || Math.max(az, bz) < b.z - hd) return false;
  let t0 = 0;
  let t1 = 1;
  for (const [from, dir, lo, hi] of [[ax, bx - ax, b.x - hw, b.x + hw], [az, bz - az, b.z - hd, b.z + hd]] as const) {
    if (Math.abs(dir) < 1e-9) {
      if (from < lo || from > hi) return false;
      continue;
    }
    const p = (lo - from) / dir;
    const q = (hi - from) / dir;
    t0 = Math.max(t0, Math.min(p, q));
    t1 = Math.min(t1, Math.max(p, q));
    if (t0 > t1) return false;
  }
  return true;
}

/** Freie Sichtlinie in Augenhöhe: kein Kasten, der hoch genug ist, liegt dazwischen. */
export function sightLine(map: MapSpec, walls: readonly Box[], ax: number, az: number, bx: number, bz: number, eye: number): boolean {
  const grid = cellsOf(map.obstacles);
  // Die Strecke in Stücke teilen und je Stück nur die berührten Rasterfelder ansehen.
  const pieces = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(bz - az)) / CELL));
  for (let i = 0; i < pieces; i += 1) {
    const x0 = ax + ((bx - ax) * i) / pieces;
    const z0 = az + ((bz - az) * i) / pieces;
    const x1 = ax + ((bx - ax) * (i + 1)) / pieces;
    const z1 = az + ((bz - az) * (i + 1)) / pieces;
    for (let cx = cellAxis(Math.min(x0, x1)); cx <= cellAxis(Math.max(x0, x1)); cx += 1) {
      for (let cz = cellAxis(Math.min(z0, z1)); cz <= cellAxis(Math.max(z0, z1)); cz += 1) {
        for (const b of grid.get(cellKey(cx, cz)) ?? NONE) if (b.h >= eye && crosses(b, ax, az, bx, bz)) return false;
      }
    }
  }
  for (const b of walls) if (b.h >= eye && crosses(b, ax, az, bx, bz)) return false;
  return true;
}

const PLACES: readonly Place[] = [
  { id: 'mittelmarkt', name: 'Mittelmarkt', class: 'hot', x: 10, z: -20, r: 70 },
  { id: 'saegewerk', name: 'Sägewerk', class: 'hot', x: 260, z: -230, r: 55 },
  { id: 'nordweiler', name: 'Nordweiler', class: 'town', x: -250, z: -260, r: 80 },
  { id: 'bootshaeuser', name: 'Bootshäuser', class: 'town', x: 290, z: 240, r: 80 },
  { id: 'hofgut', name: 'Hofgut', class: 'village', x: -300, z: 190, r: 45 },
  { id: 'muehlwinkel', name: 'Mühlwinkel', class: 'village', x: 20, z: 330, r: 45 },
  { id: 'steinbruch', name: 'Steinbruch', class: 'village', x: -40, z: -360, r: 45 },
  { id: 'kapellenhain', name: 'Kapellenhain', class: 'village', x: 380, z: 10, r: 40 },
];

/** Häuser je Ort und einzelne Deckungen dazwischen, aus einem festen Startwert. */
function greyBoxes(): Box[] {
  const rng = Rng.fromSeed('graukarte-1km');
  const out: Box[] = [];
  for (const p of PLACES) {
    const houses = p.class === 'village' ? 5 : 9;
    for (let i = 0; i < houses; i += 1) {
      const a = (i / houses) * Math.PI * 2 + rng.next() * 0.4;
      const d = p.r * (0.3 + rng.next() * 0.6);
      out.push({ x: Math.round(p.x + Math.cos(a) * d), z: Math.round(p.z + Math.sin(a) * d), w: 5 + rng.int(6), d: 5 + rng.int(6), h: 3 });
    }
  }
  for (let i = 0; i < 90; i += 1) out.push({ x: rng.int(940) - 470, z: rng.int(940) - 470, w: 2 + rng.int(3), d: 2 + rng.int(3), h: 2 });
  return out;
}

export const GRAUKARTE_1KM: MapSpec = {
  id: 'graukarte-1km',
  size: 1000,
  places: PLACES,
  obstacles: greyBoxes(),
  campfires: [
    { x: 0, z: 70 },
    { x: -230, z: -40 },
    { x: 220, z: 60 },
    { x: -100, z: 270 },
    { x: 110, z: -250 },
  ],
};
