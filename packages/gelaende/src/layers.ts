/**
 * Drei Schichten, von unten nach oben: das Grundgelände für alle (`ground`), die gemeinsamen Abbauberge auf dem Server (`shared`)
 * und der Stand einer Gruppe oder eines Einzelnen (`group`). Verändert wird nur in Gebieten aus ganzen Kacheln. Beim Erschließen
 * werden die Höhen eines Gebiets ganzzahlig festgeschrieben; danach zählt nur noch diese Abschrift, nicht die Höhenfunktion der Welt.
 */
import { HEIGHT_MAX, HEIGHT_MIN, TILE_CELLS, CELL_M, locate, toCm, type Cm } from './grid';
import { MATERIAL_VERSION } from './material';

export type EditableLayer = 'shared' | 'group';
export type Layer = 'ground' | EditableLayer;

/** Fassung dieses Vertrags. Steigt, wenn alte Stände anders gelesen werden müssten. */
export const TERRAIN_FORMAT = 1;

/** Gebiet aus `tw × th` Kacheln ab Kachel `(tx, tz)`. */
export interface Region {
  /** Feste Kennung, nie neu vergeben. */
  id: string;
  layer: EditableLayer;
  /** Gruppe bzw. Einzelstand, dem das Gebiet gehört; bei `shared` leer. */
  owner: string;
  tx: number;
  tz: number;
  tw: number;
  th: number;
}

/** 8 × 8 Kacheln = 512 × 512 m. */
export const MAX_REGION_TILES = 64;

/** Welche Fassungen ein gespeichertes Gebiet benutzt hat. */
export interface LayerStamp {
  format: number;
  /** Fassung der Höhenfunktion, aus der die Abschrift stammt. */
  ground: number;
  /** `Strata.version` des Gesteins. */
  strata: number;
  /** `MATERIAL_VERSION`. */
  material: number;
  /** Zählt jede Änderung im Gebiet, nie rückwärts. */
  revision: number;
}

/** Fassungen, die die Welt selbst vergibt. */
export type WorldVersions = Pick<LayerStamp, 'ground' | 'strata'>;

export const newStamp = (world: WorldVersions): LayerStamp =>
  ({ format: TERRAIN_FORMAT, ground: world.ground, strata: world.strata, material: MATERIAL_VERSION, revision: 0 });

/**
 * `current`: alles gleich. `older`: lesbar; die festgeschriebenen Höhen gelten weiter, auch wenn die Landschaft drumherum neu ist.
 * `newer`: von einer neueren App geschrieben, liegen lassen und nie überschreiben. `invalid`: kein Stempel.
 */
export type StampState = 'current' | 'older' | 'newer' | 'invalid';

export function stampState(stamp: unknown, world: WorldVersions): StampState {
  if (typeof stamp !== 'object' || stamp === null) return 'invalid';
  const s = stamp as LayerStamp;
  const pairs: [unknown, number][] = [[s.format, TERRAIN_FORMAT], [s.ground, world.ground], [s.strata, world.strata], [s.material, MATERIAL_VERSION]];
  if (![...pairs.map(([v]) => v), s.revision].every((v) => typeof v === 'number' && Number.isInteger(v) && v >= 0)) return 'invalid';
  if (pairs.some(([v, now]) => (v as number) > now)) return 'newer';
  return pairs.some(([v, now]) => (v as number) < now) ? 'older' : 'current';
}

export function inRegion(r: Region, i: number, j: number): boolean {
  const { tx, tz } = locate(i, j);
  return tx >= r.tx && tx < r.tx + r.tw && tz >= r.tz && tz < r.tz + r.th;
}

/**
 * Darf der Punkt sich ändern? Die äußerste Punktreihe bleibt, wie sie ist: Dort stößt das Gebiet an das Grundgelände,
 * sonst risse das Netz auf. Material, das gegen den Rand rutscht, bleibt davor liegen.
 */
export function editable(r: Region, i: number, j: number): boolean {
  return i > r.tx * TILE_CELLS && i < (r.tx + r.tw) * TILE_CELLS - 1 && j > r.tz * TILE_CELLS && j < (r.tz + r.th) * TILE_CELLS - 1;
}

/**
 * Dieselbe Regel für offenes Land aus einzelnen Kacheln: Veränderlich ist ein Punkt, wenn alle Kacheln offen sind, die er und
 * seine acht Nachbarn berühren. Für ein einzelnes Rechteck ergibt das genau `editable`.
 */
export function editableIn(open: (tx: number, tz: number) => boolean, i: number, j: number): boolean {
  const west = Math.floor((i - 1) / TILE_CELLS);
  const east = Math.floor((i + 1) / TILE_CELLS);
  const north = Math.floor((j - 1) / TILE_CELLS);
  const south = Math.floor((j + 1) / TILE_CELLS);
  return open(west, north) && open(east, north) && open(west, south) && open(east, south);
}

/** Haben zwei Gebiete eine Kachel gemeinsam? */
export const overlap = (a: Region, b: Region): boolean => a.tx < b.tx + b.tw && b.tx < a.tx + a.tw && a.tz < b.tz + b.th && b.tz < a.tz + a.th;

export type RegionRefusal = 'shape' | 'owner' | 'size' | 'id' | 'shared' | 'overlap';

/**
 * Darf das Gebiet neu dazukommen? Gruppen dürfen nie in gemeinsame Abbauberge hinein, auch nicht umgekehrt. Gebiete verschiedener
 * Gruppen dürfen sich überdecken: Jede Gruppe sieht nur ihren eigenen Stand.
 */
export function checkRegion(existing: readonly Region[], r: Region): RegionRefusal | null {
  if (![r.tx, r.tz, r.tw, r.th].every(Number.isInteger) || r.tw < 1 || r.th < 1) return 'shape';
  if ((r.layer === 'shared') !== (r.owner === '')) return 'owner';
  if (r.tw * r.th > MAX_REGION_TILES) return 'size';
  if (existing.some((e) => e.id === r.id)) return 'id';
  for (const e of existing) {
    if (!overlap(e, r)) continue;
    if (e.layer !== r.layer) return 'shared';
    if (e.owner === r.owner) return 'overlap';
  }
  return null;
}

/** Das Gebiet, das für die Betrachter einer Gruppe an diesem Punkt gilt; `null` = Grundgelände. */
export function regionAt(regions: readonly Region[], owner: string, i: number, j: number): Region | null {
  return regions.find((r) => (r.layer === 'shared' || r.owner === owner) && inRegion(r, i, j)) ?? null;
}

/** Festgeschriebene Höhen eines Gebiets, Zeile für Zeile über alle Kacheln. */
export interface FrozenGround {
  width: number;
  height: number;
  cm: Int16Array;
}

export const regionIndex = (r: Region, i: number, j: number): number => (j - r.tz * TILE_CELLS) * r.tw * TILE_CELLS + (i - r.tx * TILE_CELLS);

/**
 * Schreibt die Höhen beim Erschließen fest. `groundM` ist die Höhenfunktion der Welt in Metern. Das geschieht genau einmal und auf
 * einem Gerät (bzw. dem Server); alle anderen bekommen die Abschrift, denn ihre Kommazahlen können in der letzten Stelle abweichen.
 */
export function freezeGround(r: Region, groundM: (x: number, z: number) => number): FrozenGround {
  const width = r.tw * TILE_CELLS;
  const height = r.th * TILE_CELLS;
  const cm = new Int16Array(width * height);
  for (let b = 0; b < height; b++) {
    for (let a = 0; a < width; a++) cm[b * width + a] = toCm(groundM((r.tx * TILE_CELLS + a) * CELL_M, (r.tz * TILE_CELLS + b) * CELL_M));
  }
  return { width, height, cm };
}

/** Passt eine Abschrift aus fremden Daten zum Gebiet? */
export function validGround(r: Region, g: FrozenGround): boolean {
  return g.width === r.tw * TILE_CELLS && g.height === r.th * TILE_CELLS && g.cm.length === g.width * g.height
    && g.cm.every((h: Cm) => h >= HEIGHT_MIN && h <= HEIGHT_MAX);
}
