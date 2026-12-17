import { describe, expect, it } from 'vitest';
import {
  BLOCK_AIR,
  BLOCK_BRICK,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  STREAMING_VOXEL_WORLD_BOUNDS,
  VoxelWorldGrid,
  chunkKey,
  generateVoxelChunk,
} from '../src/light';

describe('Chunk-Streaming des Voxel-Gitters (#1639)', () => {
  it('lädt nichts vorab und erzeugt Chunks erst bei Zugriff', () => {
    const grid = new VoxelWorldGrid('stream', STREAMING_VOXEL_WORLD_BOUNDS, [], { streaming: true });
    expect(grid.chunks.size).toBe(0);
    grid.getBlock(8, 5, 8);
    expect(grid.chunks.size).toBe(1);
    expect(grid.getChunk([0, 0, 0])).toBeDefined();
  });

  it('liefert im Kernbereich dieselben Blöcke wie die kleine Welt, abseits der Ränder', () => {
    const small = new VoxelWorldGrid('stream');
    const big = new VoxelWorldGrid('stream', STREAMING_VOXEL_WORLD_BOUNDS, [], { streaming: true });
    let diff = 0;
    for (let x = -10; x < 26; x += 1) {
      for (let z = -10; z < 26; z += 1) {
        for (let y = 0; y < 32; y += 1) {
          if (small.getBlock(x, y, z) !== big.getBlock(x, y, z)) diff += 1;
        }
      }
    }
    expect(diff).toBe(0);
  });

  it('erzeugt weit entfernte Chunks deterministisch und lässt die Welt über den alten Rand hinauswachsen', () => {
    const big = new VoxelWorldGrid('stream', STREAMING_VOXEL_WORLD_BOUNDS, [], { streaming: true });
    const far = big.ensureChunk([20, 0, -20]);
    expect(far).toBeDefined();
    expect(Array.from(far!.blocks)).toEqual(Array.from(generateVoxelChunk([20, 0, -20], 'stream', STREAMING_VOXEL_WORLD_BOUNDS).blocks));
    expect(big.ensureChunk([40, 0, 0])).toBeUndefined();
    expect(big.isInsideWorld(300, 5, -300)).toBe(true);
    const small = new VoxelWorldGrid('stream');
    expect(small.isInsideWorld(300, 5, -300)).toBe(false);
  });

  it('behält Änderungen, wenn ein Chunk entladen und neu geladen wird', () => {
    const big = new VoxelWorldGrid('stream', STREAMING_VOXEL_WORLD_BOUNDS, [], { streaming: true });
    let y = 31;
    while (y > 1 && big.getBlock(100, y, 100) === BLOCK_AIR) y -= 1;
    const res = big.setBlock(100, y + 1, 100, BLOCK_BRICK)!;
    expect(res).not.toBeNull();
    const removed = big.evict(() => false);
    expect(removed.length).toBeGreaterThan(0);
    expect(big.chunks.size).toBe(0);
    expect(big.getBlock(100, y + 1, 100)).toBe(BLOCK_BRICK);
    expect(big.getDeltas()).toHaveLength(1);
  });

  it('nimmt gespeicherte Änderungen fernab auf, ohne die Chunks zu laden', () => {
    const big = new VoxelWorldGrid('stream', STREAMING_VOXEL_WORLD_BOUNDS, [[10, 1, 10, 5, BLOCK_BRICK]], {
      streaming: true,
    });
    expect(big.chunks.size).toBe(0);
    expect(big.getChunk([10, 1, 10])).toBeUndefined();
    const chunk = big.ensureChunk([10, 1, 10])!;
    expect(chunk.blocks[5]).toBe(BLOCK_BRICK);
    expect(chunk.coord).toEqual([10, 1, 10]);
    expect(chunkKey(chunk.coord)).toBe(chunkKey([10, 1, 10]));
  });

  it('die kleine Welt bleibt unverändert und vollständig geladen', () => {
    const small = new VoxelWorldGrid('stream', DEFAULT_VOXEL_WORLD_BOUNDS);
    expect(small.chunks.size).toBe(18);
    expect(small.streaming).toBe(false);
  });
});
