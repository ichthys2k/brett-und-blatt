import { describe, expect, it } from 'vitest';
import { BLOCK_AIR, BLOCK_PLANKS, BLOCK_WATER, VoxelWorldGrid, columnChunks, mapBlockColor, scanColumnTile, voxelBoundsFor, type MapColumnTile } from '../src/light';

const streamingGrid = () => new VoxelWorldGrid('karte', voxelBoundsFor(1, true), [], { streaming: true });

function scan(grid: VoxelWorldGrid, maxY?: number): MapColumnTile {
  const { minCy, maxCy } = grid.bounds;
  for (let cy = minCy; cy <= maxCy; cy += 1) grid.ensureChunk([0, cy, 0]);
  const chunks = columnChunks((c) => grid.getChunk(c), 0, 0, minCy, maxCy)!;
  return scanColumnTile(chunks, { minCy, maxCy, ...(maxY === undefined ? {} : { maxY }) });
}

/** Räumt die Spalte `(x, z)` bis auf das Grundgestein leer. */
function clear(grid: VoxelWorldGrid, x: number, z: number): void {
  for (let y = (grid.bounds.maxCy + 1) * 16 - 1; y > 0; y -= 1) grid.setBlock(x, y, z, BLOCK_AIR);
}

describe('Spalten-Scan der Geländekarte', () => {
  it('liefert nichts, solange nicht alle Ebenen geladen sind, und erzeugt dabei keine Chunks', () => {
    const grid = streamingGrid();
    grid.ensureChunk([0, 0, 0]);
    expect(columnChunks((c) => grid.getChunk(c), 0, 0, grid.bounds.minCy, grid.bounds.maxCy)).toBeNull();
    expect(grid.chunks.size).toBe(1);
  });

  it('nimmt den obersten Block, auch Gebautes und Abgebautes; Index z * 16 + x', () => {
    const grid = streamingGrid();
    scan(grid);
    grid.setBlock(3, 40, 5, BLOCK_PLANKS);
    let tile = scan(grid);
    expect([tile.blocks[5 * 16 + 3], tile.heights[5 * 16 + 3], tile.depth[5 * 16 + 3]]).toEqual([BLOCK_PLANKS, 40, 0]);
    clear(grid, 3, 5);
    grid.setBlock(3, 2, 5, BLOCK_PLANKS);
    tile = scan(grid);
    expect([tile.blocks[5 * 16 + 3], tile.heights[5 * 16 + 3]]).toEqual([BLOCK_PLANKS, 2]);
  });

  it('misst die Wassertiefe und schneidet auf Wunsch an einer Höhe ab', () => {
    const grid = streamingGrid();
    scan(grid);
    clear(grid, 1, 1);
    for (let y = 4; y <= 8; y += 1) grid.setBlock(1, y, 1, BLOCK_WATER);
    grid.setBlock(1, 3, 1, BLOCK_PLANKS);
    grid.setBlock(1, 30, 1, BLOCK_PLANKS);
    grid.setBlock(1, 30, 1, BLOCK_AIR);
    const tile = scan(grid);
    expect([tile.blocks[17], tile.heights[17], tile.depth[17]]).toEqual([BLOCK_WATER, 8, 5]);
    expect(scan(grid, 3).blocks[17]).toBe(BLOCK_PLANKS);
  });

  it('hat für jeden Block eine Farbe als #rrggbb', () => {
    expect(mapBlockColor(BLOCK_PLANKS)).toMatch(/^#[0-9a-f]{6}$/i);
    expect(mapBlockColor(BLOCK_WATER)).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
