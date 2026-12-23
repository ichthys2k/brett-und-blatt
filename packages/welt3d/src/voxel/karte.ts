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
