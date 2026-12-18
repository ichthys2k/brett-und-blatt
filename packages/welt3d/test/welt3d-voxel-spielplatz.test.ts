import {
  BLOCK_ATLAS_TILES,
  BLOCK_BAND_NORD,
  BLOCK_BAND_OST,
  BLOCK_BAND_SUED,
  BLOCK_BAND_WEST,
  BLOCK_EIS,
  BLOCK_LEITER,
  BLOCK_PILZ,
  BLOCK_STONE,
  CHUNK_SIZE,
  CHUNK_VOLUME,
  VOXEL_BLOCK_DEFS,
  VOXEL_PLAYGROUND,
  VoxelWorldGrid,
  buildChunkMeshData,
  chunkIndex,
  generateVoxelChunk,
  getVoxelBlockDef,
  hashVoxelSeed,
  indexToLocal,
  playgroundFloorY,
  type ChunkData,
} from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';

const SEED = 'kloetzchenland';

describe('Bewegungs-Blöcke und Spielplatz (Welten M7)', () => {
  it('jeder Block hat eine Atlas-Kachel; Oberflächen und Leiter sind Daten am Block', () => {
    for (const def of VOXEL_BLOCK_DEFS) {
      for (const tile of [def.tile, def.topTile, def.sideTile, def.bottomTile]) {
        if (tile) expect(BLOCK_ATLAS_TILES).toContain(tile);
      }
    }
    expect(getVoxelBlockDef(BLOCK_EIS).surface?.friction).toBeLessThan(0.3);
    expect(getVoxelBlockDef(BLOCK_PILZ).surface?.bounce).toBeGreaterThan(10);
    expect(getVoxelBlockDef(BLOCK_BAND_OST).surface?.conveyor?.[0]).toBeGreaterThan(0);
    expect(getVoxelBlockDef(BLOCK_BAND_WEST).surface?.conveyor?.[0]).toBeLessThan(0);
    expect(getVoxelBlockDef(BLOCK_BAND_SUED).surface?.conveyor?.[1]).toBeGreaterThan(0);
    expect(getVoxelBlockDef(BLOCK_BAND_NORD).surface?.conveyor?.[1]).toBeLessThan(0);
    expect(getVoxelBlockDef(BLOCK_LEITER).climbable).toBe(true);
    expect(getVoxelBlockDef(BLOCK_STONE).surface).toBeUndefined();
  });

  it('die neuen Blöcke werden gemesht (ein Quad je sichtbarer Fläche, eigene Kachel)', () => {
    const blocks = new Uint8Array(CHUNK_VOLUME);
    for (const [i, id] of [BLOCK_PILZ, BLOCK_BAND_OST, BLOCK_BAND_WEST, BLOCK_BAND_SUED, BLOCK_BAND_NORD, BLOCK_LEITER].entries()) {
      blocks[chunkIndex(2 + i * 2, 4, 4)] = id;
    }
    const chunk: ChunkData = { coord: [0, 0, 0], blocks, revision: 1 };
    const mesh = buildChunkMeshData(chunk);
    expect(mesh.opaque.quadCount).toBe(6 * 6);
    expect(mesh.opaque.triangleCount).toBe(6 * 6 * 2);
    // fünf verschiedene Kacheln für die obere Fläche (Pilz und vier Bänder), die Rechtecke unterscheiden sich
    const rects = new Set<string>();
    for (let q = 0; q < mesh.opaque.quadCount; q += 1) {
      const o = q * 16;
      rects.add(`${mesh.opaque.tileRects[o]},${mesh.opaque.tileRects[o + 1]}`);
    }
    expect(rects.size).toBeGreaterThanOrEqual(7);
  });

  it('der Spielplatz steht im Dorf-Osten: Eisteich, Pilzwiese, Bänder und Leiterturm', () => {
    const grid = new VoxelWorldGrid(SEED);
    const pg = VOXEL_PLAYGROUND;
    const floor = playgroundFloorY(hashVoxelSeed(SEED));
    expect(floor).toBeGreaterThanOrEqual(9);
    const at = (dx: number, dy: number, dz: number) => grid.getBlock(pg.x + dx, floor + dy, pg.z + dz);
    expect(at(2, 0, 2)).toBe(BLOCK_EIS);
    expect(at(6, 0, 0)).toBe(BLOCK_PILZ);
    expect(at(2, 0, 8)).toBe(BLOCK_BAND_OST);
    expect(at(2, 0, 10)).toBe(BLOCK_BAND_WEST);
    for (let dy = 1; dy <= 6; dy += 1) expect(at(7, dy, 10)).toBe(BLOCK_LEITER);
    expect(at(7, 7, 10)).toBe(0);
    // darüber ist frei
    expect(at(3, 3, 3)).toBe(0);
  });

  it('außerhalb des Spielplatzes ist die Welt unverändert; Änderungen aus alten Ständen gelten weiter', () => {
    const pg = VOXEL_PLAYGROUND;
    for (const coord of [[0, 0, 0], [-1, 0, -1], [0, 1, 0], [1, 0, 1], [1, 0, 0]] as const) {
      const old = generateVoxelChunk([...coord], SEED, undefined, { playground: false });
      const now = generateVoxelChunk([...coord], SEED);
      for (let i = 0; i < CHUNK_VOLUME; i += 1) {
        if (old.blocks[i] === now.blocks[i]) continue;
        const [lx, , lz] = indexToLocal(i);
        const wx = coord[0] * CHUNK_SIZE + lx;
        const wz = coord[2] * CHUNK_SIZE + lz;
        expect(wx >= pg.x && wx < pg.x + pg.w && wz >= pg.z && wz < pg.z + pg.d).toBe(true);
      }
    }
    // Ein früher gesetzter Block (Delta) auf dem Spielplatz bleibt erhalten
    const grid = new VoxelWorldGrid(SEED);
    const floor = playgroundFloorY(hashVoxelSeed(SEED));
    const x = pg.x + 2;
    const z = pg.z + 2;
    grid.setBlock(x, floor + 3, z, BLOCK_STONE);
    expect(grid.getBlock(x, floor + 3, z)).toBe(BLOCK_STONE);
  });
});
