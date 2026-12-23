/*
 * Höhenebenen der Geländekarte, reine Logik ohne React und DOM: aufgedeckte 16³-Abschnitte (Bitmaske „gesehen“ plus
 * Blockart), das Bild einer Ebene je Spalte, entdeckte Höhlenebenen und die Automatik „unter der Erde“. Aufgedeckt wird
 * nur, was die Welt per Flutfüllung ab der eigenen Figur meldet; hier wird nichts dazugeraten.
 */
import { TERRAIN_TILE, type TerrainRgb } from './terrainMap';

/** Ein Abschnitt aus 16³ Zellen, Index `x + z * 16 + y * 256`. */
export interface CaveSection {
  known: Uint8Array;
  blocks: Uint8Array;
}

export const CAVE_CELLS = TERRAIN_TILE ** 3;

export const newCaveSection = (): CaveSection => ({ known: new Uint8Array(CAVE_CELLS / 8), blocks: new Uint8Array(CAVE_CELLS) });

export const caveKnown = (s: CaveSection, i: number): boolean => (s.known[i >> 3]! & (1 << (i & 7))) !== 0;

/** Schreibt eine gesehene Zelle; `false`, wenn sie schon so bekannt war. */
export function caveSet(s: CaveSection, i: number, block: number): boolean {
  if (caveKnown(s, i) && s.blocks[i] === block) return false;
  s.known[i >> 3]! |= 1 << (i & 7);
  s.blocks[i] = block;
  return true;
}

/** Älteres (gespeichertes) unter Frisches legen: nur noch Unbekanntes wird übernommen. */
export function caveMerge(fresh: CaveSection, older: CaveSection): void {
  for (let i = 0; i < CAVE_CELLS; i += 1) if (caveKnown(older, i) && !caveKnown(fresh, i)) caveSet(fresh, i, older.blocks[i]!);
}

/** Blockart an einer Weltzelle, `-1` = nie gesehen. */
export type CaveCells = (x: number, y: number, z: number) => number;

export interface CaveRules {
  /** Luft, Wasser, Leiter: begehbar bzw. durchsichtig. */
  open: (block: number) => boolean;
  water: (block: number) => boolean;
}

export type CaveKind = 'floor' | 'water' | 'shaft' | 'above' | 'below' | 'wall' | 'unknown';

export interface CaveColumn {
  kind: CaveKind;
  /** Fußhöhe (Boden, Wasser, Gang darüber bzw. darunter). */
  y: number;
  /** Blockart des Bodens. */
  block: number;
}

/** Bis so viele Blöcke unter der Ebene gilt ein Boden als „auf dieser Ebene“. */
export const CAVE_BAND_DOWN = 4;
/** Gänge so weit darüber bzw. darunter erscheinen blass. */
export const CAVE_ABOVE = 8;
export const CAVE_BELOW = 12;

const unknownColumn: CaveColumn = { kind: 'unknown', y: 0, block: 0 };

/** Was eine Spalte auf der Schnitthöhe `level` (Höhe der Füße) zeigt. */
export function caveColumn(cell: (y: number) => number, level: number, rules: CaveRules): CaveColumn {
  const stand = (f: number): CaveColumn | null => {
    const here = cell(f);
    if (here < 0 || !rules.open(here)) return null;
    if (rules.water(here)) return { kind: 'water', y: f, block: here };
    const under = cell(f - 1);
    return under >= 0 && !rules.open(under) ? { kind: 'floor', y: f, block: under } : null;
  };
  for (let f = level + 1; f >= level - CAVE_BAND_DOWN; f -= 1) {
    const hit = stand(f);
    if (hit) return hit;
  }
  let below: CaveColumn | null = null;
  for (let f = level - CAVE_BAND_DOWN - 1; f >= level - CAVE_BELOW && !below; f -= 1) {
    const hit = stand(f);
    if (hit) below = { ...hit, kind: 'below' };
  }
  const here = cell(level);
  // Offen ohne Boden in Reichweite: Schacht oder hohe Halle.
  if (here >= 0 && rules.open(here)) return below ?? { kind: 'shaft', y: level, block: here };
  for (let f = level + 2; f <= level + CAVE_ABOVE; f += 1) {
    const hit = stand(f);
    if (hit) return { ...hit, kind: 'above' };
  }
  if (below) return below;
  for (let f = level + 1; f >= level - 1; f -= 1) {
    const id = cell(f);
    if (id >= 0 && !rules.open(id)) return { kind: 'wall', y: f, block: id };
  }
  return unknownColumn;
}

/** Nie Gesehenes unter der Erde. */
export const CAVE_UNKNOWN = '#1d1916';
const WALL: TerrainRgb = [78, 68, 60];
const SHAFT: TerrainRgb = [8, 6, 5];
const WATER: TerrainRgb = [52, 118, 196];
/** Blass und warm: ein Gang weiter oben. Blass und kühl: einer weiter unten. */
const ABOVE: TerrainRgb = [128, 106, 68];
const BELOW: TerrainRgb = [54, 82, 108];

export function caveRgb(column: CaveColumn, level: number, color: (block: number) => TerrainRgb): TerrainRgb | null {
  const depth = Math.max(0, level - column.y);
  const shade = (c: TerrainRgb, f: number): TerrainRgb => [Math.min(255, c[0] * f), Math.min(255, c[1] * f), Math.min(255, c[2] * f)];
  switch (column.kind) {
    case 'floor':
      // Hell auf der Ebene, je Block tiefer dunkler.
      return shade(color(column.block), column.y > level ? 1.3 : 1.15 - 0.13 * depth);
    case 'water':
      return shade(WATER, 1 - 0.1 * depth);
    case 'shaft':
      return SHAFT;
    case 'above':
      return ABOVE;
    case 'below':
      return BELOW;
    case 'wall':
      return WALL;
    default:
      return null;
  }
}

/** RGBA-Bild einer Spalte aus 16×16 Zellen; `null`, wenn auf dieser Ebene nichts bekannt ist. */
export function caveTilePixels(
  cells: CaveCells,
  cx: number,
  cz: number,
  level: number,
  rules: CaveRules,
  color: (block: number) => TerrainRgb,
): Uint8ClampedArray<ArrayBuffer> | null {
  const out = new Uint8ClampedArray(new ArrayBuffer(TERRAIN_TILE * TERRAIN_TILE * 4));
  let any = false;
  for (let z = 0; z < TERRAIN_TILE; z += 1) {
    for (let x = 0; x < TERRAIN_TILE; x += 1) {
      const wx = cx * TERRAIN_TILE + x;
      const wz = cz * TERRAIN_TILE + z;
      const rgb = caveRgb(caveColumn((y) => cells(wx, y, wz), level, rules), level, color);
      if (!rgb) continue;
      any = true;
      out.set([rgb[0], rgb[1], rgb[2], 255], (z * TERRAIN_TILE + x) * 4);
    }
  }
  return any ? out : null;
}

/* Entdeckte Höhlenebenen */

/** So tief unter dem gewachsenen Boden zählt ein Boden zur Höhle. */
export const CAVE_LEVEL_DEPTH = 5;
const LEVEL_MIN_CELLS = 12;
const LEVEL_GAP = 4;
const LEVEL_MAX = 6;

/** Fasst gezählte Bodenhöhen zu Ebenen zusammen: häufigste zuerst, Abstand mindestens vier; höchste Ebene vorn. */
export function caveLevelsOf(floors: ReadonlyMap<number, number>): number[] {
  const out: number[] = [];
  for (const [y, count] of [...floors].sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
    if (count < LEVEL_MIN_CELLS || out.length >= LEVEL_MAX) break;
    if (out.every((have) => Math.abs(have - y) >= LEVEL_GAP)) out.push(y);
  }
  return out.sort((a, b) => b - a);
}

/**
 * Entdeckte Höhlenebenen aus allen bekannten Abschnitten. `surface` ist die Höhe des gewachsenen Bodens einer Spalte
 * (oberster Block): Nur Böden deutlich darunter zählen.
 */
export function caveLevels(
  sections: Iterable<readonly [number, number, number, CaveSection]>,
  cells: CaveCells,
  surface: (x: number, z: number) => number,
  rules: CaveRules,
): number[] {
  const floors = new Map<number, number>();
  const heights = new Map<string, number>();
  for (const [cx, cy, cz, s] of sections) {
    for (let i = 0; i < CAVE_CELLS; i += 1) {
      if (!caveKnown(s, i) || !rules.open(s.blocks[i]!)) continue;
      const x = cx * TERRAIN_TILE + (i & 15);
      const z = cz * TERRAIN_TILE + ((i >> 4) & 15);
      const y = cy * TERRAIN_TILE + (i >> 8);
      const under = cells(x, y - 1, z);
      if (under < 0 || rules.open(under)) continue;
      const key = `${x},${z}`;
      let h = heights.get(key);
      if (h === undefined) heights.set(key, (h = surface(x, z)));
      if (h + 1 - y >= CAVE_LEVEL_DEPTH) floors.set(y, (floors.get(y) ?? 0) + 1);
    }
  }
  return caveLevelsOf(floors);
}

/* Automatik */

/** `level` = Schnitthöhe unter der Erde, `null` = Oberfläche. */
export interface CaveView {
  level: number | null;
  /** So oft hintereinander sprach die Lage für einen Wechsel. */
  votes: number;
  /** So oft hintereinander stand man eine Stufe neben der Ebene. */
  moves?: number;
}

export const CAVE_SURFACE: CaveView = { level: null, votes: 0 };

/** Ab dieser Tiefe unter dem gewachsenen Boden (mit Dach) schaltet die Karte um, unter der zweiten wieder zurück. */
export const CAVE_ENTER_DEPTH = 6;
export const CAVE_LEAVE_DEPTH = 3;
const ENTER_VOTES = 2;
const LEAVE_VOTES = 4;
const LEVEL_VOTES = 3;

/** Ein Messschritt (etwa viermal je Sekunde) mit Hysterese gegen Flackern. */
export function stepCaveView(state: CaveView, sample: { depth: number; roofed: boolean; y: number }): CaveView {
  const y = Math.floor(sample.y + 0.1);
  if (state.level === null) {
    if (!sample.roofed || sample.depth < CAVE_ENTER_DEPTH) return state.votes ? CAVE_SURFACE : state;
    return state.votes + 1 >= ENTER_VOTES ? { level: y, votes: 0 } : { level: null, votes: state.votes + 1 };
  }
  if (!sample.roofed || sample.depth < CAVE_LEAVE_DEPTH) {
    return state.votes + 1 >= LEAVE_VOTES ? CAVE_SURFACE : { level: state.level, votes: state.votes + 1 };
  }
  const step = Math.abs(y - state.level);
  // Ein Sprung oder eine einzelne Stufe verschiebt die Ebene erst, wenn man dort bleibt.
  const moves = step === 0 ? 0 : (state.moves ?? 0) + 1;
  return step >= 2 || moves >= LEVEL_VOTES ? { level: y, votes: 0 } : { level: state.level, votes: 0, moves };
}

/* Wahl in der Vollbildkarte */

/** Automatisch, Oberfläche, mitlaufend auf meiner Höhe oder eine feste Schnitthöhe. */
export type LayerChoice = 'auto' | 'surface' | 'me' | number;

/** Schnitthöhe zur Wahl; `null` = Oberfläche. */
export function layerLevel(choice: LayerChoice, auto: number | null, myY: number): number | null {
  if (choice === 'auto') return auto;
  if (choice === 'surface') return null;
  return choice === 'me' ? Math.floor(myY + 0.1) : choice;
}

/** Eine Stufe höher oder tiefer, ab der gezeigten Höhe (an der Oberfläche ab der eigenen). */
export const layerStep = (level: number | null, myY: number, step: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, (level ?? Math.floor(myY + 0.1)) + step));
