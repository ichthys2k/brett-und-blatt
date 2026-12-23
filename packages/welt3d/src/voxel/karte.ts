import { CHUNK_SIZE, type ChunkData } from '../light/types';
import { BLOCK_AIR, BLOCK_WATER, getVoxelBlockDef } from './chunks';

/*
 * Spalten-Scan für die Geländekarte: aus den echten geladenen Blöcken (auch Gebautes und Abgebautes) wird je Spalte
 * eines Chunks die oberste Blockart, ihre Höhe und bei Wasser die Tiefe. Rein, ohne three, React und DOM.
 * Mit `maxY` lässt sich für spätere Höhenebenen (Höhlenansicht) eine Schnitthöhe wählen.
 */

/** Kachel einer 16×16-Spalte; Index `z * 16 + x`. Höhe = y des obersten Blocks, Blockart 0 = nichts gefunden. */
export interface MapColumnTile {
  blocks: Uint8Array;
  heights: Uint8Array;
  depth: Uint8Array;
}

export interface ColumnScanOptions {
  /** Unterste und oberste Chunk-Ebene der Welt (`grid.bounds`). */
  minCy: number;
  maxCy: number;
  /** Oberste betrachtete Blockhöhe (einschließlich); fehlt sie, zählt die ganze Welthöhe. */
  maxY?: number;
}

/** Die Chunks der Spalte, unterster zuerst; `null`, solange nicht alle Ebenen geladen sind. Erzeugt nichts. */
export function columnChunks(
  getChunk: (coord: readonly [number, number, number]) => ChunkData | undefined,
  cx: number,
  cz: number,
  minCy: number,
  maxCy: number,
): ChunkData[] | null {
  const out: ChunkData[] = [];
  for (let cy = minCy; cy <= maxCy; cy += 1) {
    const chunk = getChunk([cx, cy, cz]);
    if (!chunk) return null;
    out.push(chunk);
  }
  return out;
}

export function scanColumnTile(chunks: readonly ChunkData[], { minCy, maxCy, maxY }: ColumnScanOptions): MapColumnTile {
  const area = CHUNK_SIZE * CHUNK_SIZE;
  const tile: MapColumnTile = { blocks: new Uint8Array(area), heights: new Uint8Array(area), depth: new Uint8Array(area) };
  const bottom = minCy * CHUNK_SIZE;
  const top = Math.min(maxY ?? Infinity, (maxCy + 1) * CHUNK_SIZE - 1);
  // Blockindex im Chunk: x + z * 16 + y * 256; die unteren acht Bit sind also gerade der Kachelindex.
  const at = (i: number, y: number): number => chunks[Math.floor(y / CHUNK_SIZE) - minCy]!.blocks[i + (y % CHUNK_SIZE) * area]!;
  for (let i = 0; i < area; i += 1) {
    for (let y = top; y >= bottom; y -= 1) {
      const id = at(i, y);
      if (id === BLOCK_AIR) continue;
      tile.blocks[i] = id;
      tile.heights[i] = y;
      if (id === BLOCK_WATER) {
        let d = 1;
        while (y - d >= bottom && at(i, y - d) === BLOCK_WATER) d += 1;
        tile.depth[i] = d;
      }
      break;
    }
  }
  return tile;
}

/** Farbe eines Blocks auf der Karte als `#rrggbb` (die Farbe, mit der er auch in der Hand erscheint). */
export const mapBlockColor = (id: number): string => getVoxelBlockDef(id).handColor;

/*
 * Höhenebenen der Karte: Unter der Erde merkt sie sich nur, was man selbst in der Nähe hatte. Die Flutfüllung läuft ab der
 * eigenen Figur durch Luft (nie durch Wände) und nimmt die angrenzenden Wände mit – keine Röntgenansicht.
 */

/** Durch diese Blöcke sieht und geht man: Luft, Wasser, Leitern. */
export function mapOpenBlock(id: number): boolean {
  const def = getVoxelBlockDef(id);
  return !def.solid || def.climbable === true;
}

/** Blockart an einer Weltzelle, `-1`, solange dort nichts geladen ist. */
export type MapCellGetter = (x: number, y: number, z: number) => number;

/** Liest geladene Chunks, ohne welche zu erzeugen. */
export function mapCellGetter(getChunk: (coord: readonly [number, number, number]) => ChunkData | undefined): MapCellGetter {
  let lx = NaN;
  let ly = NaN;
  let lz = NaN;
  let chunk: ChunkData | undefined;
  return (x, y, z) => {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cy = Math.floor(y / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    if (cx !== lx || cy !== ly || cz !== lz) chunk = getChunk([(lx = cx), (ly = cy), (lz = cz)]);
    return chunk ? chunk.blocks[x - cx * CHUNK_SIZE + (z - cz * CHUNK_SIZE) * CHUNK_SIZE + (y - cy * CHUNK_SIZE) * CHUNK_SIZE * CHUNK_SIZE]! : -1;
  };
}

/** So weit (Schritte durch Luft) wird von der eigenen Figur aus aufgedeckt. */
export const MAP_REVEAL_RANGE = 10;

/**
 * Sichtbare Zellen ab Füßen und Kopf, flach als `x, y, z, Blockart, …`: alle offenen Zellen bis `range` Schritte weit
 * und jeder Block, der an eine davon grenzt.
 */
export function floodVisibleCells(get: MapCellGetter, pos: readonly [number, number, number], range = MAP_REVEAL_RANGE): number[] {
  const [sx, sy, sz] = [Math.floor(pos[0]), Math.floor(pos[1] + 0.1), Math.floor(pos[2])];
  const reach = range + 2;
  const n = 2 * reach + 1;
  const seen = new Uint8Array(n * n * (n + 2));
  const out: number[] = [];
  let ring: number[] = [];
  const visit = (x: number, y: number, z: number, next: number[] | null): void => {
    const i = x - sx + reach + (z - sz + reach) * n + (y - sy + reach) * n * n;
    if (seen[i]) return;
    const id = get(x, y, z);
    if (id < 0) return;
    const open = mapOpenBlock(id);
    // Offene Zellen jenseits der Reichweite bleiben unbekannt.
    if (open && !next) return;
    seen[i] = 1;
    out.push(x, y, z, id);
    if (open) next!.push(x, y, z);
  };
  for (const dy of [0, 1]) visit(sx, sy + dy, sz, ring);
  // Steckt man in Stufe oder Tür, zählt der Kopf.
  if (ring.length === 0) ring.push(sx, sy + 1, sz);
  for (let step = 0; ring.length > 0; step += 1) {
    const next: number[] = [];
    const further = step < range ? next : null;
    for (let i = 0; i < ring.length; i += 3) {
      const [x, y, z] = [ring[i]!, ring[i + 1]!, ring[i + 2]!];
      visit(x + 1, y, z, further);
      visit(x - 1, y, z, further);
      visit(x, y + 1, z, further);
      visit(x, y - 1, z, further);
      visit(x, y, z + 1, further);
      visit(x, y, z - 1, further);
    }
    ring = next;
  }
  return out;
}

/** So hoch über dem Kopf wird nach einem Dach gesucht. */
const ROOF_REACH = 24;

/**
 * Ist ein großes Dach über dem Kopf? Geprüft wird ein 5×5-Fleck an neun Stellen: die eigene Spalte und mindestens sechs
 * der neun brauchen einen festen Block darüber. Ein Baum oder Überhang reicht so nicht (dazu zählt die Tiefe, `stepCaveView`).
 */
export function mapRoofed(get: MapCellGetter, pos: readonly [number, number, number]): boolean {
  const [x, y, z] = [Math.floor(pos[0]), Math.floor(pos[1] + 0.1), Math.floor(pos[2])];
  const covered = (cx: number, cz: number): boolean => {
    for (let dy = 1; dy <= ROOF_REACH; dy += 1) {
      const id = get(cx, y + dy, cz);
      if (id > 0 && !mapOpenBlock(id)) return true;
    }
    return false;
  };
  if (!covered(x, z)) return false;
  let count = 0;
  for (const dz of [-2, 0, 2]) for (const dx of [-2, 0, 2]) if (covered(x + dx, z + dz)) count += 1;
  return count >= 6;
}
