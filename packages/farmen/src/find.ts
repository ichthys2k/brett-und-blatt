/**
 * Gehege und Felder erkennen. Ein Gehege ist eine Fläche, aus der man waagerecht und senkrecht nicht an den Rand der Baufläche
 * kommt, ohne durch einen Zaun oder ein Tor zu gehen (wie bei Minecraft hält auch eine schräge Reihe). Ein Feld ist eine
 * zusammenhängende Fläche gehackter Felder. Die Reihenfolge der Ergebnisse ist fest (Zeile für Zeile).
 */
import { cellKey, inArea, isBarrier, validArea, type CellKey, type FarmArea, type FarmCells } from './cells';
import { cellGround, FIELD_MAX_RISE, PASTURE_MAX_RISE, FENCE_MAX_RISE, type FarmGround } from './ground';

export interface Pen {
  /** Das erste Feld in Zeilenfolge; ändert sich, wenn das Gehege nach Norden oder Westen wächst. */
  id: CellKey;
  cells: CellKey[];
  /** Tore am Rand. Ohne Tor kommt kein Tier hinein. */
  gates: number;
  /** Weidefläche in m²: innen, trocken, nicht gehackt und fast eben. */
  flat: number;
  /** Wie `flat`, dazu die Hanglagen, auf denen nur Ziegen stehen. */
  hillside: number;
}

export interface Field {
  id: CellKey;
  cells: CellKey[];
  /** So viele Felder tragen noch: trocken, eben und Erde oder Lehm (Graben kann das ändern). */
  usable: number;
}

export interface Farms {
  pens: Pen[];
  fields: Field[];
  /** Zaunenden, die zu keinem Gehege gehören: Dort ist vermutlich die Lücke. */
  openEnds: CellKey[];
}

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export function findFarms(cells: FarmCells, area: FarmArea, ground: FarmGround): Farms {
  if (!validArea(area)) throw new Error('Ungültige Baufläche');
  // Ein leerer Rand rundum, damit auch Zäune am Rand der Baufläche einen Ring schließen.
  const width = area.w + 2;
  const height = area.d + 2;
  /** 0 frei, 1 Zaun oder Tor, 2 schon besucht. */
  const seen = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  for (const [key, piece] of Object.entries(cells)) {
    const [x, z] = key.split(',').map(Number) as [number, number];
    if (isBarrier(piece) && inArea(area, x, z)) seen[(z - area.z + 1) * width + x - area.x + 1] = 1;
  }
  const keyOf = (at: number) => cellKey((at % width) - 1 + area.x, Math.floor(at / width) - 1 + area.z);
  const flood = (start: number): number[] => {
    const found: number[] = [];
    let top = 0;
    seen[start] = 2;
    stack[top++] = start;
    while (top > 0) {
      const at = stack[--top]!;
      found.push(at);
      const col = at % width;
      for (const [dx, dz] of STEPS) {
        const next = at + dz * width + dx;
        if (col + dx < 0 || col + dx >= width || next < 0 || next >= seen.length || seen[next]) continue;
        seen[next] = 2;
        stack[top++] = next;
      }
    }
    return found.sort((a, b) => a - b);
  };
  flood(0);

  const pens: Pen[] = [];
  /** Zäune und Tore, die an ein Gehege stoßen, auch nur über Eck. */
  const bordering = new Set<CellKey>();
  for (let start = 0; start < seen.length; start++) {
    if (seen[start]) continue;
    const found = flood(start).map(keyOf);
    const gates = new Set<CellKey>();
    let flat = 0;
    let hillside = 0;
    for (const key of found) {
      const [x, z] = key.split(',').map(Number) as [number, number];
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const near = cellKey(x + dx, z + dz);
          if (!isBarrier(cells[near])) continue;
          bordering.add(near);
          if (cells[near] === 'gate' && (!dx || !dz)) gates.add(near);
        }
      }
      if (cells[key]) continue;
      const { rise, wet } = cellGround(ground, x, z);
      if (wet || rise > FENCE_MAX_RISE) continue;
      hillside++;
      if (rise <= PASTURE_MAX_RISE) flat++;
    }
    pens.push({ id: found[0]!, cells: found, gates: gates.size, flat, hillside });
  }

  const fields: Field[] = [];
  const openEnds: CellKey[] = [];
  const sorted = Object.keys(cells)
    .map((key) => key.split(',').map(Number) as [number, number])
    .filter(([x, z]) => inArea(area, x, z))
    .sort(([ax, az], [bx, bz]) => az - bz || ax - bx);
  const taken = new Set<CellKey>();
  for (const [x, z] of sorted) {
    const key = cellKey(x, z);
    if (isBarrier(cells[key])) {
      const neighbours = STEPS.filter(([dx, dz]) => isBarrier(cells[cellKey(x + dx, z + dz)])).length;
      if (neighbours < 2 && !bordering.has(key)) openEnds.push(key);
      continue;
    }
    if (cells[key] !== 'field' || taken.has(key)) continue;
    const patch: [number, number][] = [[x, z]];
    taken.add(key);
    for (let k = 0; k < patch.length; k++) {
      for (const [dx, dz] of STEPS) {
        const nx = patch[k]![0] + dx;
        const nz = patch[k]![1] + dz;
        const next = cellKey(nx, nz);
        if (cells[next] !== 'field' || taken.has(next) || !inArea(area, nx, nz)) continue;
        taken.add(next);
        patch.push([nx, nz]);
      }
    }
    patch.sort(([ax, az], [bx, bz]) => az - bz || ax - bx);
    const usable = patch.filter(([px, pz]) => {
      const { rise, wet, soil } = cellGround(ground, px, pz);
      return !wet && soil && rise <= FIELD_MAX_RISE;
    }).length;
    fields.push({ id: cellKey(patch[0]![0], patch[0]![1]), cells: patch.map(([px, pz]) => cellKey(px, pz)), usable });
  }
  return { pens, fields, openEnds };
}

export type Animal = 'chicken' | 'sheep' | 'goat' | 'cow';

/** Platz je Tier und kleinste Weide in m². Startwerte. Bienen brauchen kein Gehege. */
export const PASTURE: Record<Animal, { space: number; min: number }> = {
  chicken: { space: 2, min: 4 },
  sheep: { space: 6, min: 12 },
  goat: { space: 6, min: 12 },
  cow: { space: 12, min: 24 },
};
/** Mehr Tiere hält kein Gehege; darüber baut man ein zweites. */
export const MAX_ANIMALS_PER_PEN = 24;

/** So viele Tiere dieser Art haben Platz; 0 ohne Tor oder auf zu kleiner Fläche. */
export function animalRoom(pen: Pen, animal: Animal): number {
  const { space, min } = PASTURE[animal];
  const area = animal === 'goat' ? pen.hillside : pen.flat;
  return pen.gates && area >= min ? Math.min(MAX_ANIMALS_PER_PEN, Math.floor(area / space)) : 0;
}
