import { describe, expect, it } from 'vitest';
import { BLOCK_AIR, BLOCK_PLANKS, BLOCK_STONE, BLOCK_WATER, VoxelWorldGrid, columnChunks, floodVisibleCells, mapBlockColor, mapRoofed, scanColumnTile, voxelBoundsFor, type MapColumnTile } from '../src/light';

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

describe('Höhenebenen: Aufdecken', () => {
  /** Fels, darin ein Gang längs x auf y = 5…6 und eine abgetrennte Kammer daneben. */
  const cave = (x: number, y: number, z: number): number => {
    if (y >= 30) return BLOCK_AIR;
    if ((y === 5 || y === 6) && z === 0 && x >= 0 && x <= 40) return BLOCK_AIR;
    if ((y === 5 || y === 6) && z === 3) return BLOCK_AIR;
    return BLOCK_STONE;
  };
  const cells = (list: number[]) => {
    const out = new Map<string, number>();
    for (let i = 0; i < list.length; i += 4) out.set(`${list[i]},${list[i + 1]},${list[i + 2]}`, list[i + 3]!);
    return out;
  };

  it('läuft nur durch Luft, etwa zehn Blöcke weit, und nimmt die Wände mit – keine Röntgenansicht', () => {
    const seen = cells(floodVisibleCells(cave, [0.5, 5, 0.5]));
    expect(seen.get('10,5,0')).toBe(BLOCK_AIR);
    expect(seen.has('12,5,0')).toBe(false);
    // Boden, Decke und Seitenwand des Gangs
    expect(seen.get('3,4,0')).toBe(BLOCK_STONE);
    expect(seen.get('3,7,0')).toBe(BLOCK_STONE);
    expect(seen.get('3,5,1')).toBe(BLOCK_STONE);
    // Hinter der Wand bleibt alles verborgen: weder die zweite Wandschicht noch die Kammer.
    expect([...seen.keys()].some((k) => Number(k.split(',')[2]) >= 2)).toBe(false);
  });

  it('lässt Ungeladenes unbekannt', () => {
    const seen = cells(floodVisibleCells((x, y, z) => (x > 2 ? -1 : cave(x, y, z)), [0.5, 5, 0.5]));
    expect([...seen.keys()].every((k) => Number(k.split(',')[0]) <= 2)).toBe(true);
  });

  it('erkennt ein großes Dach, aber keinen Baum und keine Luke', () => {
    expect(mapRoofed(cave, [5.5, 5, 0.5])).toBe(true);
    const tree = (x: number, y: number, z: number) => (y < 5 || (y === 9 && Math.abs(x) <= 1 && Math.abs(z) <= 1) ? BLOCK_STONE : BLOCK_AIR);
    expect(mapRoofed(tree, [0.5, 5, 0.5])).toBe(false);
    const shaft = (x: number, y: number, z: number) => (x === 0 && z === 0 && y >= 5 ? BLOCK_AIR : cave(x, y, z));
    expect(mapRoofed(shaft, [0.5, 5, 0.5])).toBe(false);
  });
});
