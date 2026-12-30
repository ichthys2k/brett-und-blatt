/**
 * Was von Hand in der Welt steht: je Feld höchstens ein Stück. Die Sammlung ist reines JSON; Setzen und Wegnehmen geben eine neue
 * zurück, nichts wird nebenbei entfernt.
 */
import { cellGround, FENCE_MAX_RISE, FIELD_MAX_RISE, PASTURE_MAX_RISE, type FarmGround } from './ground';

/** Zaunstück, Tor (hält Tiere wie ein Zaun), gehacktes Ackerfeld, Brunnen und Bienenkorb. */
export type Piece = 'fence' | 'gate' | 'field' | 'well' | 'hive';
const PIECES: readonly unknown[] = ['fence', 'gate', 'field', 'well', 'hive'] satisfies Piece[];
export type CellKey = `${number},${number}`;
export type FarmCells = Readonly<Record<CellKey, Piece>>;

export const cellKey = (x: number, z: number): CellKey => `${x},${z}`;
export const isBarrier = (piece: Piece | undefined): boolean => piece === 'fence' || piece === 'gate';

/** Baufläche eines Werkorts in Feldern (Meter): [x, x+w) × [z, z+d). */
export interface FarmArea {
  x: number;
  z: number;
  w: number;
  d: number;
}

/** Größte Kantenlänge einer Fläche; wie das größte Geländegebiet (8 Kacheln). */
export const MAX_AREA_M = 512;

export const validArea = (a: FarmArea): boolean =>
  [a.x, a.z, a.w, a.d].every(Number.isInteger) && a.w >= 1 && a.d >= 1 && a.w <= MAX_AREA_M && a.d <= MAX_AREA_M;

export const inArea = (a: FarmArea, x: number, z: number): boolean => x >= a.x && x < a.x + a.w && z >= a.z && z < a.z + a.d;

export type PlaceRefusal = 'outside' | 'occupied' | 'wet' | 'steep' | 'soil';

export function placeRefusal(cells: FarmCells, area: FarmArea, ground: FarmGround, x: number, z: number, piece: Piece): PlaceRefusal | null {
  if (!Number.isInteger(x) || !Number.isInteger(z) || !inArea(area, x, z)) return 'outside';
  const old = cells[cellKey(x, z)];
  // Ein Tor darf ein Zaunstück ersetzen und umgekehrt, ohne den Ring erst zu öffnen.
  if (old && !(isBarrier(old) && isBarrier(piece) && old !== piece)) return 'occupied';
  const { rise, wet, soil } = cellGround(ground, x, z);
  if (wet) return 'wet';
  if (rise > (piece === 'field' ? FIELD_MAX_RISE : isBarrier(piece) ? FENCE_MAX_RISE : PASTURE_MAX_RISE)) return 'steep';
  if (piece === 'field' && !soil) return 'soil';
  return null;
}

export function place(cells: FarmCells, area: FarmArea, ground: FarmGround, x: number, z: number, piece: Piece): { cells: FarmCells; refusal: PlaceRefusal | null } {
  const refusal = placeRefusal(cells, area, ground, x, z, piece);
  return { cells: refusal ? cells : { ...cells, [cellKey(x, z)]: piece }, refusal };
}

/** Nimmt das Stück weg und gibt es zurück, damit es wieder in den Beutel kann. */
export function remove(cells: FarmCells, x: number, z: number): { cells: FarmCells; taken: Piece | null } {
  const { [cellKey(x, z)]: taken, ...rest } = cells;
  return taken ? { cells: rest, taken } : { cells, taken: null };
}

/** Prüft eine Sammlung aus fremden Daten (Speicher, Netz). */
export function validFarm(v: unknown, area: FarmArea): v is FarmCells {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  return Object.entries(v).every(([key, piece]) => {
    const [x, z] = key.split(',').map(Number) as [number, number];
    return Number.isInteger(x) && Number.isInteger(z) && key === cellKey(x, z) && inArea(area, x, z)
      && PIECES.includes(piece);
  });
}
