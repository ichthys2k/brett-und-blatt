import {
  BLOCK_AIR,
  BLOCK_KERZE,
  BLOCK_LANTERN,
  BLOCK_STONE,
  CHUNK_SIZE,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  LIGHT_MAX,
  VoxelWorldGrid,
  blockLightAt,
  collectLightRegion,
  computeChunkLight,
  getVoxelBlockDef,
  lightEmission,
} from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { ITEM_BLOCK, craft, createKreislaufState, dropsOf, isMineable } from '../src/kreislauf';
import { KLOETZCHEN_ITEMS } from '../src/hud';

/** Blocklicht an einer Weltzelle (aus dem Feld ihres Chunks). */
function lightAt(grid: VoxelWorldGrid, x: number, y: number, z: number): number {
  const coord: [number, number, number] = [Math.floor(x / CHUNK_SIZE), Math.floor(y / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE)];
  const field = computeChunkLight(collectLightRegion(coord, (c) => grid.getChunk(c), grid.bounds.minCy, grid.bounds.maxCy));
  return blockLightAt(field, x - coord[0] * CHUNK_SIZE, y - coord[1] * CHUNK_SIZE, z - coord[2] * CHUNK_SIZE);
}

describe('Kerzenblock (3.W2)', () => {
  it('kleine Lichtquelle: heller als der Glühpilz, schwächer als Laterne und Leuchtstein', () => {
    const emits = getVoxelBlockDef(BLOCK_KERZE).emits!;
    expect(lightEmission(BLOCK_KERZE)).toBe(emits);
    expect(emits).toBeGreaterThan(8);
    expect(emits).toBeLessThan(lightEmission(BLOCK_LANTERN));
    expect(emits).toBeLessThan(LIGHT_MAX);
  });

  it('leuchtet im Raum: der Wert fällt je Schritt um 1, Stein hält das Licht auf', () => {
    const grid = new VoxelWorldGrid('kerze', DEFAULT_VOXEL_WORLD_BOUNDS);
    // Kleine geschlossene Kammer tief im Fels, damit kein Himmelslicht mitspielt
    for (let x = 0; x <= 14; x += 1) for (let z = 0; z <= 14; z += 1) for (let y = 1; y <= 12; y += 1) grid.setBlock(x, y, z, BLOCK_STONE);
    for (let x = 2; x <= 12; x += 1) for (let z = 6; z <= 8; z += 1) for (let y = 5; y <= 6; y += 1) grid.setBlock(x, y, z, BLOCK_AIR);
    expect(lightAt(grid, 5, 5, 7)).toBe(0);
    grid.setBlock(4, 5, 7, BLOCK_KERZE);
    const emits = getVoxelBlockDef(BLOCK_KERZE).emits!;
    expect(lightAt(grid, 5, 5, 7)).toBe(emits - 1);
    expect(lightAt(grid, 8, 5, 7)).toBe(emits - 4);
    expect(lightAt(grid, 12, 5, 7)).toBe(emits - 8); // am anderen Ende der Kammer nur noch ein Schimmer
    expect(lightAt(grid, 4, 8, 7)).toBe(0); // im Fels über der Kammer kommt nichts an
    grid.setBlock(4, 5, 7, BLOCK_AIR);
    expect(lightAt(grid, 5, 5, 7)).toBe(0);
  });

  it('Rezept: 2 Schnee und ein Zweig ergeben 2 Kerzenblöcke; setzbar und abbaubar', () => {
    const s = craft({ ...createKreislaufState(), beutel: { schnee: 2, zweig: 1 } }, 'kerze')!;
    expect(s.beutel).toMatchObject({ schnee: 0, zweig: 0, kerze: 2 });
    expect(craft({ ...createKreislaufState(), beutel: { schnee: 1, zweig: 1 } }, 'kerze')).toBeNull();
    expect(ITEM_BLOCK.kerze).toBe(BLOCK_KERZE);
    expect(isMineable(BLOCK_KERZE)).toBe(true);
    expect(dropsOf(BLOCK_KERZE, [1, 2, 3])).toEqual([{ item: 'kerze', count: 1 }]);
    expect(KLOETZCHEN_ITEMS.some((i) => i.id === 'kerze')).toBe(true);
  });
});
