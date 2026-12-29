import { Rng } from '@brett-und-blatt/engine';
import { isParcours, type KitId } from './bau/saetze';
import { ZONE, erect, settle, type Building, type Ladder, type SitePlan } from './bau/orte';
import { covers, cutPart, topAt, type Part } from './bau/teile';
import { nearPath, reliefOf, sampleField } from './relief';
import { DOWNHILL_MAX, BODY_HEIGHT, FIGURE_RADIUS, MAX_SLOPE, PATH_FACTOR, PATH_HALF, SLOPE_SPAN, STEP_HEIGHT, UPHILL, UPHILL_STEEP, modeTune, type ModeId, type Section } from './tuning';

/* Karte als reine Daten: Rechteck mit Mitte im Ursprung, x nach rechts, z nach vorn. */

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
  /** Fußhöhe, wenn der Kasten nicht auf dem Gelände steht (Schneewall im Haus). */
  y?: number;
}

/** Runder Hügel; ohne Hügel ist die Karte flach. */
export interface Hill {
  x: number;
  z: number;
  r: number;
  h: number;
}

/** Baum als Deckung: Stamm mit dichten unteren Ästen als Zylinder (Radius `r`), Höhe `h`. */
export interface Tree {
  x: number;
  z: number;
  r: number;
  h: number;
  /** Obstbaum einer Streuobstwiese (rund und niedrig statt Tanne); für die Regeln ein Baum wie jeder andere. */
  fruit?: true;
}

/** Kreisfläche in der Landschaft (Waldstück, Weide, Obstwiese). */
export interface Patch {
  x: number;
  z: number;
  r: number;
}

/** Worin eine Karte von den Vorgaben der Spielart abweicht; was fehlt, gilt wie in `MODES`. Reine Daten, denn die Karte steht im Spielstand. */
export interface MapRules {
  /** Angebotene Platzzahlen, aufsteigend. */
  slots?: readonly number[];
  /** Ausschnitt je Spielart: der erste Eintrag, der für die Platzzahl reicht. */
  section?: Partial<Record<ModeId, readonly (Section & { upTo: number })[]>>;
  /** Ort (Kennung), der in jedem Ausschnitt liegt. */
  landmark?: string;
  /** Orte (Kennungen), an denen zuerst Schlitten stehen; die übrigen folgen in zufälliger Reihenfolge. */
  sleds?: readonly string[];
  /** Faktor auf die Sturmzeiten je Spielart. */
  stormTime?: Partial<Record<ModeId, number>>;
  /** So viele Squads braucht eine Runde mindestens; mit zu wenigen Plätzen für die Squad-Größe wächst sie (`planOf`). */
  minSquads?: number;
  /**
   * Orte am Kartenrand, die ein zufälliger Ausschnitt selten trifft: Im Anteil `share` der Runden liegt einer davon mit allen Bauten im
   * Ausschnitt und im ersten Sturmkreis.
   */
  outskirts?: { places: readonly string[]; share: number };
  /** Ab diesem Sturmschritt formen Bots auch dicht vor Fremden Bälle (sonst wie `ModeTune.tightFrom`). */
  tightFrom?: Partial<Record<ModeId, number>>;
}

export interface MapSpec {
  id: string;
  /** Anzeigename. */
  name?: string;
  /** Kantenlänge West–Ost; ohne `depth` ist die Karte quadratisch. */
  size: number;
  /** Kantenlänge Nord–Süd. */
  depth?: number;
  /** Kennung des Höhenfelds (`relief.ts`); ohne sie ist die Karte bis auf `hills` flach. */
  relief?: string;
  /** Höhe zugefrorener Gewässer: Boden bis hierher wird als Eis gezeichnet. */
  ice?: number;
  /** Wege als Linienzüge `[x, z, x, z, …]`; auf ihnen läuft man schneller. */
  paths?: readonly (readonly number[])[];
  hills?: readonly Hill[];
  places: readonly Place[];
  obstacles: readonly Box[];
  /** Feste Bäume (für Prüfkarten); ohne Angabe wächst auf Karten mit Höhenfeld der Wald aus `treesOf`. */
  trees?: readonly Tree[];
  campfires: readonly { x: number; z: number }[];
  /** Bauten je Ort (Kennung → Bausätze); gesetzt werden sie erst mit dem Höhenfeld (`buildingsOf`). */
  sites?: Readonly<Record<string, SitePlan>>;
  /** Waldstücke zusätzlich zum Wald an Hängen und Rändern. */
  woods?: readonly Patch[];
  /** Weiden und Wiesen, auf denen kein Wald wächst. */
  clearings?: readonly Patch[];
  /** Streuobstwiesen: lockere Obstbäume statt Wald. */
  orchards?: readonly Patch[];
  rules?: MapRules;
  /** Nur bei den kleinen Karten der Spielart „Arena“. */
  arena?: ArenaSpots;
}

/** Feste Plätze einer Arena-Karte: Startpunkte im Freien und Fundplätze mit absoluter Höhe. */
export interface ArenaSpots {
  spawns: readonly { x: number; z: number }[];
  loot: readonly { x: number; y: number; z: number; fine?: boolean }[];
}

/** Ausschnitt, in dem eine Runde dieser Spielart und Größe auf der Karte spielt. */
export const sectionOf = (map: MapSpec, mode: ModeId, slots: number): Section => map.rules?.section?.[mode]?.find((s) => slots <= s.upTo) ?? modeTune(mode).section(slots);
/** Faktor auf die Sturmzeiten bei dieser Kantenlänge des Ausschnitts. */
export const stormTimeOf = (map: MapSpec, mode: ModeId, size: number): number => map.rules?.stormTime?.[mode] ?? modeTune(mode).stormTime(size);

/** Ab diesem Sturmschritt formen Bots auch dicht vor Fremden Bälle. */
export const tightFromOf = (map: MapSpec, mode: ModeId): number => map.rules?.tightFrom?.[mode] ?? modeTune(mode).tightFrom;

/** Rechteckiger Teil der Karte, in dem die Runde spielt: Mitte und Kantenlängen. */
export interface Area {
  x: number;
  z: number;
  w: number;
  d: number;
}
export const areaOf = (map: MapSpec): Area => ({ x: 0, z: 0, w: map.size, d: map.depth ?? map.size });
/** Maß für Sturm, Flug und Gleitweite: die längere Kante. */
export const areaSize = (a: Area): number => Math.max(a.w, a.d);
export const inArea = (a: Area, p: { x: number; z: number }, margin = 0): boolean => Math.abs(p.x - a.x) <= a.w / 2 - margin && Math.abs(p.z - a.z) <= a.d / 2 - margin;
export function clampTo<P extends { x: number; z: number }>(a: Area, p: P, margin = 1): { x: number; z: number } {
  const hw = a.w / 2 - margin;
  const hd = a.d / 2 - margin;
  return { x: Math.max(a.x - hw, Math.min(a.x + hw, p.x)), z: Math.max(a.z - hd, Math.min(a.z + hd, p.z)) };
}

export const isFlat = (map: MapSpec): boolean => !map.relief && !map.hills?.length;

/** Größte Steigung des Bodens (Höhe je Meter) und ihre Richtung bergauf. */
export function slopeAt(map: MapSpec, x: number, z: number): { gx: number; gz: number; steep: number } {
  if (isFlat(map)) return { gx: 0, gz: 0, steep: 0 };
  const e = SLOPE_SPAN;
  const gx = (heightAt(map, x + e, z) - heightAt(map, x - e, z)) / (2 * e);
  const gz = (heightAt(map, x, z + e) - heightAt(map, x, z - e)) / (2 * e);
  return { gx, gz, steep: Math.hypot(gx, gz) };
}

/** Tempo bei Steigung `slope` in Laufrichtung (bergab negativ). */
export const slopeFactor = (slope: number): number => (slope > 0 ? 1 / (1 + UPHILL * slope + UPHILL_STEEP * slope * slope) : Math.min(DOWNHILL_MAX, 1 - slope * 0.5));

export function pathFactor(map: MapSpec, x: number, z: number): number {
  const p = nearPath(map, x, z);
  return p && p.d <= PATH_HALF ? PATH_FACTOR : 1;
}

/** Darf man von A nach B treten? Steilhänge gehen nur abwärts. */
export function climbable(map: MapSpec, ax: number, az: number, bx: number, bz: number): boolean {
  return isFlat(map) || slopeAt(map, bx, bz).steep <= MAX_SLOPE || heightAt(map, bx, bz) <= heightAt(map, ax, az);
}

export function heightAt(map: MapSpec, x: number, z: number): number {
  let y = map.relief ? sampleField(reliefOf(map.relief), x, z) : 0;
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

/** Feste Kästen in den Rasterfeldern um einen Punkt (für Umkreise bis `CELL`). */
export function obstaclesNear(map: MapSpec, x: number, z: number, r: number): Set<Box> {
  const grid = cellsOf(boxesOf(map));
  const out = new Set<Box>();
  for (let cx = cellAxis(x - r); cx <= cellAxis(x + r); cx += 1) for (let cz = cellAxis(z - r); cz <= cellAxis(z + r); cz += 1) for (const b of grid.get(cellKey(cx, cz)) ?? NONE) out.add(b);
  return out;
}

export const offMap = (map: MapSpec, x: number, z: number): boolean => Math.abs(x) > map.size / 2 || Math.abs(z) > (map.depth ?? map.size) / 2;

/** Fuß eines Kastens: auf dem Gelände oder auf eigener Höhe. */
export const footOf = (map: MapSpec, b: Box): number => b.y ?? heightAt(map, b.x, b.z);

/**
 * Ist hier für eine Figur auf Höhe `y` (Standard: auf dem Boden) etwas im Weg? Kanten bis `STEP_HEIGHT` steigt sie hinauf, unter Decken ab
 * `BODY_HEIGHT` geht sie hindurch. `trees = false` lässt Bäume aus (an ihnen gleitet man vorbei).
 */
export function blockedAt(map: MapSpec, walls: readonly Box[], x: number, z: number, margin = FIGURE_RADIUS, trees = true, y = heightAt(map, x, z)): boolean {
  if (offMap(map, x, z)) return true;
  const step = y + STEP_HEIGHT;
  // Spielraum bis `GRID_PAD` ist im Raster mitgedacht.
  for (const b of cellsOf(boxesOf(map)).get(cellKey(cellAxis(x), cellAxis(z))) ?? NONE) if (insideBox(b, x, z, margin) && footOf(map, b) + b.h > step) return true;
  for (const b of walls) if (insideBox(b, x, z, margin) && footOf(map, b) + b.h > step && footOf(map, b) < y + BODY_HEIGHT) return true;
  if (partsBlock(map, x, z, y, margin)) return true;
  if (!trees) return false;
  const tree = treeAt(map, x, z, margin);
  return tree !== null && heightAt(map, tree.x, tree.z) + tree.h > step;
}

/** Abschnitt der Strecke (Anteile 0..1) über dem Grundriss des Kastens, sonst `null`. (Schnitt je Achse.) */
function crosses(b: Box, ax: number, az: number, bx: number, bz: number): readonly [number, number] | null {
  const hw = b.w / 2;
  const hd = b.d / 2;
  if (Math.min(ax, bx) > b.x + hw || Math.max(ax, bx) < b.x - hw || Math.min(az, bz) > b.z + hd || Math.max(az, bz) < b.z - hd) return null;
  let t0 = 0;
  let t1 = 1;
  for (const [from, dir, lo, hi] of [[ax, bx - ax, b.x - hw, b.x + hw], [az, bz - az, b.z - hd, b.z + hd]] as const) {
    if (Math.abs(dir) < 1e-9) {
      if (from < lo || from > hi) return null;
      continue;
    }
    const p = (lo - from) / dir;
    const q = (hi - from) / dir;
    t0 = Math.max(t0, Math.min(p, q));
    t1 = Math.min(t1, Math.max(p, q));
    if (t0 > t1) return null;
  }
  return [t0, t1];
}

/** Stützweite (m), in der die Sichtlinie gegen das Gelände geprüft wird. */
const RAY_STEP = 8;

/**
 * Freie Sichtlinie: kein Kasten und kein Geländerücken ragt in die Strecke zwischen den Augenhöhen. `ya` und `yb` sind absolute
 * Höhen (etwa im Gleitflug); ohne sie stehen beide mit Augenhöhe `eye` auf dem Boden.
 */
export function sightLine(map: MapSpec, walls: readonly Box[], ax: number, az: number, bx: number, bz: number, eye: number, ya = heightAt(map, ax, az) + eye, yb = heightAt(map, bx, bz) + eye): boolean {
  const hides = (b: Box): boolean => {
    const t = crosses(b, ax, az, bx, bz);
    return t !== null && footOf(map, b) + b.h >= Math.min(ya + (yb - ya) * t[0], ya + (yb - ya) * t[1]);
  };
  const reach = Math.max(Math.abs(bx - ax), Math.abs(bz - az));
  if (!isFlat(map)) {
    const n = Math.ceil(reach / RAY_STEP);
    for (let i = 1; i < n; i += 1) {
      const k = i / n;
      if (heightAt(map, ax + (bx - ax) * k, az + (bz - az) * k) > ya + (yb - ya) * k) return false;
    }
  }
  if (firstPart(map, ax, ya, az, bx, yb, bz) !== null) return false;
  const grid = cellsOf(boxesOf(map));
  const wood = treeGrid(map);
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  const shades = (t: Tree): boolean => {
    // Nächster Punkt der Strecke zum Stamm.
    const k = Math.max(0, Math.min(1, ((t.x - ax) * dx + (t.z - az) * dz) / len2));
    return (ax + dx * k - t.x) ** 2 + (az + dz * k - t.z) ** 2 <= t.r * t.r && heightAt(map, t.x, t.z) + t.h >= ya + (yb - ya) * k;
  };
  // Die Strecke in Stücke teilen und je Stück nur die berührten Rasterfelder ansehen.
  const pieces = Math.max(1, Math.ceil(reach / CELL));
  for (let i = 0; i < pieces; i += 1) {
    const x0 = ax + ((bx - ax) * i) / pieces;
    const z0 = az + ((bz - az) * i) / pieces;
    const x1 = ax + ((bx - ax) * (i + 1)) / pieces;
    const z1 = az + ((bz - az) * (i + 1)) / pieces;
    for (let cx = cellAxis(Math.min(x0, x1)); cx <= cellAxis(Math.max(x0, x1)); cx += 1) {
      for (let cz = cellAxis(Math.min(z0, z1)); cz <= cellAxis(Math.max(z0, z1)); cz += 1) {
        for (const b of grid.get(cellKey(cx, cz)) ?? NONE) if (hides(b)) return false;
        for (const t of wood.get(cellKey(cx, cz)) ?? NO_TREES) if (shades(t)) return false;
      }
    }
  }
  return !walls.some(hides);
}

/* ---------- Bauten ---------- */

const NO_BUILDINGS: readonly Building[] = [];
const erected = new Map<string, readonly Building[]>();

/** Alle Häuser, Ruinen und Höhlen der Karte (bei Karten mit Höhenfeld muss es geladen sein); auf jedem Gerät gleich. */
export function buildingsOf(map: MapSpec): readonly Building[] {
  if (!map.sites) return NO_BUILDINGS;
  let list = erected.get(map.id);
  if (!list) {
    list = settle({ id: map.id, places: map.places, campfires: map.campfires, ground: (x, z) => heightAt(map, x, z), pathNear: (x, z) => nearPath(map, x, z)?.d ?? 99 }, map.sites);
    erected.set(map.id, list);
  }
  return list;
}

/** Ganze Arena-Karten sind für die Bots ein einziges „Bauwerk“: So laufen sie überall auf dem feinen Raster (`bau/wege.ts`). */
const wholes = new Map<string, Building>();

/** Meldet fest gebaute Häuser und Hindernisse einer Karte an, statt sie aus `sites` würfeln zu lassen; `half` = begehbare halbe Kantenlänge. */
export function setBuildings(map: MapSpec, list: readonly Building[], half: number): void {
  erected.set(map.id, list);
  wholes.set(map.id, { kit: 'kenney', place: map.id, x: 0, z: 0, turn: 0, parts: [], trims: [], x0: ZONE - half, x1: half - ZONE, z0: ZONE - half, z1: half - ZONE, y1: Infinity, loot: [], fine: false });
}

const buildingGrids = new WeakMap<readonly Building[], Map<number, Building[]>>();
const inZone = (b: Building, x: number, z: number, margin = ZONE): boolean => x >= b.x0 - margin && x <= b.x1 + margin && z >= b.z0 - margin && z <= b.z1 + margin;

/** Bauten, deren Randzone das Rasterfeld des Punkts berührt. */
function buildingsNear(map: MapSpec, x: number, z: number): readonly Building[] {
  const list = buildingsOf(map);
  if (list.length === 0) return NO_BUILDINGS;
  let grid = buildingGrids.get(list);
  if (!grid) {
    grid = new Map();
    for (const b of list) {
      for (let cx = cellAxis(b.x0 - ZONE); cx <= cellAxis(b.x1 + ZONE); cx += 1) {
        for (let cz = cellAxis(b.z0 - ZONE); cz <= cellAxis(b.z1 + ZONE); cz += 1) {
          const key = cellKey(cx, cz);
          const cell = grid.get(key);
          if (cell) cell.push(b);
          else grid.set(key, [b]);
        }
      }
    }
    buildingGrids.set(list, grid);
  }
  return grid.get(cellKey(cellAxis(x), cellAxis(z))) ?? NO_BUILDINGS;
}

/** Bauwerk, in dem oder an dem (Randzone) der Punkt liegt. */
export function zoneAt(map: MapSpec, x: number, z: number): Building | null {
  if (map.arena) return wholes.get(map.id) ?? null;
  for (const b of buildingsNear(map, x, z)) if (inZone(b, x, z)) return b;
  return null;
}

const freeBoxes = new WeakMap<readonly Box[], readonly Box[]>();
/** Einzelne Kästen der Landschaft; wo ein Bauwerk steht, weichen sie. */
export function boxesOf(map: MapSpec): readonly Box[] {
  if (!map.sites) return map.obstacles;
  let list = freeBoxes.get(map.obstacles);
  if (!list) {
    list = map.obstacles.filter((o) => !buildingsOf(map).some((b) => inZone(b, o.x, o.z, ZONE + Math.max(o.w, o.d) / 2)));
    freeBoxes.set(map.obstacles, list);
  }
  return list;
}

function partsBlock(map: MapSpec, x: number, z: number, y: number, margin: number): boolean {
  for (const b of buildingsNear(map, x, z)) {
    if (!inZone(b, x, z, margin)) continue;
    for (const p of b.parts) if (covers(p, x, z, margin) && p.y0 < y + BODY_HEIGHT && topAt(p, x, z) > y + STEP_HEIGHT) return true;
  }
  return false;
}

/** Fläche, auf der eine Figur steht, die von Höhe `y` kommt: das Gelände oder die höchste Oberkante, die sie mit einem Schritt erreicht. */
export function floorAt(map: MapSpec, x: number, z: number, y: number): number {
  let floor = heightAt(map, x, z);
  for (const b of buildingsNear(map, x, z)) {
    if (!inZone(b, x, z, 0)) continue;
    for (const p of b.parts) {
      if (!covers(p, x, z)) continue;
      const top = topAt(p, x, z);
      if (top > floor && top <= y + STEP_HEIGHT) floor = top;
    }
  }
  return floor;
}

/** Unterkante der nächsten Decke über `y`. */
export function ceilingAt(map: MapSpec, x: number, z: number, y: number): number {
  let ceiling = Infinity;
  for (const b of buildingsNear(map, x, z)) for (const p of b.parts) if (p.y0 > y + STEP_HEIGHT && p.y0 < ceiling && covers(p, x, z)) ceiling = p.y0;
  return ceiling;
}

/** Oberkante des höchsten Bauteils über dem Punkt oder `null`, wenn dort nur Gelände ist. */
export function roofAt(map: MapSpec, x: number, z: number, margin = 0): number | null {
  let top: number | null = null;
  for (const b of buildingsNear(map, x, z)) for (const p of b.parts) if (covers(p, x, z, margin)) top = Math.max(top ?? -Infinity, topAt(p, x, z));
  return top;
}

/** Höhenunterschied, bis zu dem die Fläche ringsum eine landende Figur trägt. */
const PERCH_SLACK = 0.5;

/**
 * Höhe, auf der jemand aus der Luft an diesem Punkt aufkommt: das Gelände unter freiem Himmel oder ein Dach, Wehrgang oder eine
 * Plattform, die ringsum trägt. `null`, wo man nicht landen kann: an Kanten, auf Zinnen und auf Felsbauten, zwischen deren Säulen man
 * stecken bliebe. Ob dort etwas im Weg ist, prüft `blockedAt` mit dieser Höhe.
 */
export function perchAt(map: MapSpec, x: number, z: number): number | null {
  let [top, near] = [null as Part | null, false];
  for (const b of buildingsNear(map, x, z)) {
    for (const p of b.parts) {
      if (!covers(p, x, z, FIGURE_RADIUS)) continue;
      // Auf den Parcours landet niemand aus der Luft: Dorthin muss man klettern.
      if (isParcours(b.kit)) return null;
      near = true;
      if (covers(p, x, z) && (!top || topAt(p, x, z) > topAt(top, x, z))) top = p;
    }
  }
  if (!top) return near ? null : heightAt(map, x, z);
  if (top.skin === 'fels' || top.skin === 'eis') return null;
  const y = topAt(top, x, z);
  if (y < heightAt(map, x, z)) return null;
  const r = FIGURE_RADIUS;
  return [[r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => Math.abs((roofAt(map, x + dx!, z + dz!) ?? -Infinity) - y) <= PERCH_SLACK) ? y : null;
}

/**
 * Schiebt eine Figur aus Bauteilen heraus, in deren Rand sie geraten ist (etwa beim Sturz von einer Kante), höchstens `most` Meter
 * über die nächste Seite. Gibt `null` zurück, wenn sie frei steht.
 */
export function easeOut(map: MapSpec, x: number, z: number, y: number, most: number): { x: number; z: number } | null {
  const m = FIGURE_RADIUS + 1e-3;
  for (const b of buildingsNear(map, x, z)) {
    for (const p of b.parts) {
      if (!covers(p, x, z, FIGURE_RADIUS) || p.y0 >= y + BODY_HEIGHT || topAt(p, x, z) <= y + STEP_HEIGHT) continue;
      const ways = [[p.x0 - m - x, 0], [p.x1 + m - x, 0], [0, p.z0 - m - z], [0, p.z1 + m - z]] as const;
      const [dx, dz] = ways.reduce((a, c) => (Math.abs(c[0] + c[1]) < Math.abs(a[0] + a[1]) ? c : a));
      const k = Math.min(1, most / Math.max(1e-6, Math.abs(dx + dz)));
      return { x: x + dx * k, z: z + dz * k };
    }
  }
  return null;
}

/** Leitern der Bauten um den Punkt. */
export const laddersNear = (map: MapSpec, x: number, z: number): readonly Ladder[] => buildingsNear(map, x, z).flatMap((b) => b.ladders ?? []);

/** Liegt der Punkt oben auf einem Parcours? Dorthin kommt nur, wer klettert; Bots lassen solche Funde liegen. */
export const aloft = (map: MapSpec, x: number, y: number, z: number): boolean =>
  y > heightAt(map, x, z) + 0.9 && buildingsOf(map).some((b) => isParcours(b.kit) && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1);

/** Erster Treffer der Strecke auf ein Bauteil (Anteil 0..1) oder `null`; `grow` ist der Radius dessen, was da fliegt. */
export function firstPart(map: MapSpec, ax: number, ay: number, az: number, bx: number, by: number, bz: number, grow = 0): number | null {
  if (buildingsOf(map).length === 0) return null;
  let best: number | null = null;
  const seen = new Set<Building>();
  const [lx, hx, lz, hz] = [Math.min(ax, bx) - grow, Math.max(ax, bx) + grow, Math.min(az, bz) - grow, Math.max(az, bz) + grow];
  const low = Math.min(ay, by) - grow;
  const pieces = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(bz - az)) / CELL));
  for (let i = 0; i < pieces; i += 1) {
    const [x0, x1] = [ax + ((bx - ax) * i) / pieces, ax + ((bx - ax) * (i + 1)) / pieces];
    const [z0, z1] = [az + ((bz - az) * i) / pieces, az + ((bz - az) * (i + 1)) / pieces];
    for (const [x, z] of [[x0, z0], [x1, z1], [x0, z1], [x1, z0]] as const) {
      for (const b of buildingsNear(map, x, z)) {
        if (seen.has(b)) continue;
        seen.add(b);
        if (b.x0 > hx || b.x1 < lx || b.z0 > hz || b.z1 < lz || b.y1 < low) continue;
        for (const p of b.parts) {
          if (p.x0 > hx || p.x1 < lx || p.z0 > hz || p.z1 < lz || p.y1 < low) continue;
          const t = cutPart(p, ax, ay, az, bx, by, bz, grow);
          if (t !== null && (best === null || t < best)) best = t;
        }
      }
    }
  }
  return best;
}

/** Bauteile im Umkreis (als Quadrat) eines Punkts. */
export function partsNear(map: MapSpec, x: number, z: number, r: number): Part[] {
  const out: Part[] = [];
  const seen = new Set<Building>();
  for (const [px, pz] of [[x - r, z - r], [x + r, z - r], [x - r, z + r], [x + r, z + r]] as const) {
    for (const b of buildingsNear(map, px, pz)) {
      if (seen.has(b)) continue;
      seen.add(b);
      if (inZone(b, x, z, r)) for (const p of b.parts) if (covers(p, x, z, r)) out.push(p);
    }
  }
  return out;
}

/** Ein einzelnes Haus auf einer Prüfkarte ohne Höhenfeld. */
export function withBuilding(map: MapSpec, kit: KitId, x: number, z: number, turn = 0): MapSpec {
  const spec: MapSpec = { ...map, id: `${map.id}/${kit}/${x}/${z}/${turn}`, sites: {}, obstacles: [...map.obstacles] };
  erected.set(spec.id, [erect(kit, 'pruefung', x, z, turn, (px, pz) => heightAt(spec, px, pz))]);
  return spec;
}

/* ---------- Wald ---------- */

/*
 * Die Bäume gehören zur Karte, nicht zum Spielstand: Sie entstehen aus Kennung und Höhenfeld auf jedem Gerät gleich und
 * werden je Karte einmal berechnet. Regeln und 3D-Darstellung lesen dieselbe Liste.
 */

/** Rasterweite der Baumplätze (m) und Versatz darin: Zwischen zwei Stämmen bleibt immer eine Gasse. */
const TREE_CELL = 16;
const TREE_JITTER = 0.6;
export const TREE_MAX_RADIUS = 1.4;
/** Abstand der Obstbäume und Anteil der besetzten Plätze. */
const ORCHARD_CELL = 17;
const ORCHARD_SHARE = 0.72;

const step01 = (a: number, b: number, v: number): number => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Weiches Rauschen aus Sinuswellen, 0..1. */
const patches = (x: number, z: number): number => 0.5 + 0.25 * Math.sin(x * 0.013 + Math.sin(z * 0.011) * 2) + 0.25 * Math.sin(z * 0.017 + Math.sin(x * 0.009) * 2);

/** Wie weit liegt das Land im Umkreis von 60 m tiefer (Kante der Hochfläche)? */
function dropAround(map: MapSpec, x: number, z: number): number {
  const y = heightAt(map, x, z);
  let low = y;
  for (const [dx, dz] of [[60, 0], [-60, 0], [0, 60], [0, -60], [42, 42], [-42, 42], [42, -42], [-42, -42]] as const) low = Math.min(low, heightAt(map, x + dx, z + dz));
  return y - low;
}

const within = (list: readonly Patch[] | undefined, x: number, z: number): boolean => list !== undefined && list.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < p.r * p.r);

/** Wie weit liegt der Punkt in einer der Flächen (0 draußen, 1 innen)? Der Rand ist weich und etwas ausgefranst. */
function patchAt(list: readonly Patch[] | undefined, x: number, z: number): number {
  let most = 0;
  for (const p of list ?? NO_PATCHES) {
    const d = Math.hypot(p.x - x, p.z - z) + 14 * Math.sin(x * 0.05 + z * 0.02) * Math.sin(z * 0.043 - x * 0.017);
    if (d < p.r) most = Math.max(most, 1 - step01(p.r - 45, p.r, d));
  }
  return most;
}
const NO_PATCHES: readonly Patch[] = [];

/** Wie dicht steht hier Wald (0..1)? An Hängen und Rändern der Hochfläche, nicht am Fels, nicht im Talboden und in Orten. */
export function woodAt(map: MapSpec, x: number, z: number, steep: number): number {
  // Karten mit festen Bäumen (Mutschelbach) haben keinen gewachsenen Wald.
  if (!map.relief || map.trees || steep > 0.75) return 0;
  const hang = step01(0.16, 0.3, steep);
  const rim = hang < 1 ? step01(10, 24, dropAround(map, x, z)) : 0;
  let w = Math.max(hang, rim) * (1 - step01(0.62, 0.75, steep)) * (0.3 + 0.7 * step01(0.2, 0.5, patches(x, z)));
  if (map.woods) w = Math.max(w, patchAt(map.woods, x, z) * 0.85);
  if (map.clearings) w *= 1 - patchAt(map.clearings, x, z);
  if (map.orchards) w *= 1 - patchAt(map.orchards, x, z);
  if (w <= 0 || map.places.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.r + 12) ** 2)) return 0;
  return w;
}

const tenth = (v: number): number => Math.round(v * 10) / 10;

/** Darf hier ein Stamm stehen? Wege, Kästen, Bauten und Lagerfeuer bleiben frei. */
function plantable(map: MapSpec, x: number, z: number): boolean {
  if ((nearPath(map, x, z)?.d ?? 99) < 7) return false;
  if (map.obstacles.length && [...obstaclesNear(map, x, z, 4)].some((o) => insideBox(o, x, z, 3))) return false;
  return !zoneAt(map, x, z) && !map.campfires.some((f) => (f.x - x) ** 2 + (f.z - z) ** 2 < 100);
}

function growTrees(map: MapSpec): Tree[] {
  const rng = Rng.fromSeed(map.id, 'wald');
  const out: Tree[] = [];
  const hw = map.size / 2;
  const hd = (map.depth ?? map.size) / 2;
  for (let j = 0; j * TREE_CELL < hd * 2 - TREE_CELL; j += 1) {
    for (let i = 0; i * TREE_CELL < hw * 2 - TREE_CELL; i += 1) {
      // Immer gleich viele Würfe je Feld.
      const [a, b, c, d, e] = [rng.next(), rng.next(), rng.next(), rng.next(), rng.next()];
      const x = tenth(-hw + (i + 0.5 + (a - 0.5) * TREE_JITTER) * TREE_CELL);
      const z = tenth(-hd + (j + 0.5 + (b - 0.5) * TREE_JITTER) * TREE_CELL);
      if (c >= woodAt(map, x, z, slopeAt(map, x, z).steep) || !plantable(map, x, z)) continue;
      out.push({ x, z, r: tenth(1 + d * (TREE_MAX_RADIUS - 1)), h: tenth(6 + e * 4) });
    }
  }
  if (map.orchards) out.push(...growOrchards(map));
  return out;
}

/** Obstbäume in lockeren Reihen quer zur Karte; überlappen sich zwei Wiesen, gilt die erste. */
function growOrchards(map: MapSpec): Tree[] {
  const rng = Rng.fromSeed(map.id, 'obst');
  const out: Tree[] = [];
  map.orchards!.forEach((o, n) => {
    const rows = Math.floor(o.r / ORCHARD_CELL);
    for (let j = -rows; j <= rows; j += 1) {
      for (let i = -rows; i <= rows; i += 1) {
        const [a, b, c, d, e] = [rng.next(), rng.next(), rng.next(), rng.next(), rng.next()];
        const x = tenth(o.x + (i + (a - 0.5) * 0.35) * ORCHARD_CELL);
        const z = tenth(o.z + (j + (b - 0.5) * 0.35) * ORCHARD_CELL);
        if (c > ORCHARD_SHARE || (o.x - x) ** 2 + (o.z - z) ** 2 > (o.r - 4) ** 2 || within(map.orchards!.slice(0, n), x, z) || offMap(map, x, z) || !plantable(map, x, z)) continue;
        out.push({ x, z, r: tenth(1 + d * 0.3), h: tenth(3.8 + e * 1.2), fruit: true });
      }
    }
  });
  return out;
}

const NO_TREES: readonly Tree[] = [];
const grown = new Map<string, readonly Tree[]>();

/** Alle Bäume der Karte (bei Karten mit Höhenfeld muss es geladen sein). */
export function treesOf(map: MapSpec): readonly Tree[] {
  if (map.trees) return map.trees;
  if (!map.relief) return NO_TREES;
  let list = grown.get(map.id);
  if (!list) {
    list = growTrees(map);
    grown.set(map.id, list);
  }
  return list;
}

const treeGrids = new WeakMap<readonly Tree[], Map<number, Tree[]>>();

function treeGrid(map: MapSpec): Map<number, Tree[]> {
  const trees = treesOf(map);
  let grid = treeGrids.get(trees);
  if (!grid) {
    grid = new Map();
    for (const t of trees) {
      const reach = t.r + GRID_PAD;
      for (let cx = cellAxis(t.x - reach); cx <= cellAxis(t.x + reach); cx += 1) {
        for (let cz = cellAxis(t.z - reach); cz <= cellAxis(t.z + reach); cz += 1) {
          const key = cellKey(cx, cz);
          const list = grid.get(key);
          if (list) list.push(t);
          else grid.set(key, [t]);
        }
      }
    }
    treeGrids.set(trees, grid);
  }
  return grid;
}

/** Baum, dessen Stamm samt Spielraum `margin` (höchstens `GRID_PAD`) den Punkt bedeckt. */
export function treeAt(map: MapSpec, x: number, z: number, margin = 0): Tree | null {
  for (const t of treeGrid(map).get(cellKey(cellAxis(x), cellAxis(z))) ?? NO_TREES) if ((t.x - x) ** 2 + (t.z - z) ** 2 < (t.r + margin) ** 2) return t;
  return null;
}

/** Bäume in den Rasterfeldern um einen Punkt. */
export function treesNear(map: MapSpec, x: number, z: number, r: number): Set<Tree> {
  const grid = treeGrid(map);
  const out = new Set<Tree>();
  for (let cx = cellAxis(x - r); cx <= cellAxis(x + r); cx += 1) for (let cz = cellAxis(z - r); cz <= cellAxis(z + r); cz += 1) for (const t of grid.get(cellKey(cx, cz)) ?? NO_TREES) out.add(t);
  return out;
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
  name: 'Graukarte',
  size: 1000,
  places: PLACES,
  obstacles: greyBoxes(),
  // Keine Häuser, nur die Parcours (`bau/orte.ts`); wo einer steht, weichen die Kästen.
  sites: Object.fromEntries(PLACES.map((p) => [p.id, { kits: {} }])),
  campfires: [
    { x: 0, z: 70 },
    { x: -230, z: -40 },
    { x: 220, z: 60 },
    { x: -100, z: 270 },
    { x: 110, z: -250 },
  ],
};
