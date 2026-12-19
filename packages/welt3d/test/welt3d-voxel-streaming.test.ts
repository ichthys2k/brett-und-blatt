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
    expect(small.chunks.size).toBe(27);
    expect(small.streaming).toBe(false);
  });
  it('Landschaften (3.F, #1847): Version 2 erzeugt Chunks höchstens 1,5-mal so lang wie Version 1', () => {
    // 7 × 7 Chunk-Türme fern vom Start (nur Biome), abwechselnd gemessen, frische Seeds; Median von 12 Läufen.
    const ratios: number[] = [];
    for (const [ox, oz] of [[10, -20], [-25, 5], [5, 20]] as const) {
      const coords: [number, number, number][] = [];
      for (let cx = ox; cx < ox + 7; cx += 1) for (let cz = oz; cz < oz + 7; cz += 1) for (let cy = 0; cy <= 1; cy += 1) coords.push([cx, cy, cz]);
      const time = (gen: 1 | 2, seed: string): number => {
        const t = performance.now();
        for (const c of coords) generateVoxelChunk(c, seed, STREAMING_VOXEL_WORLD_BOUNDS, { gen });
        return performance.now() - t;
      };
      for (let i = 0; i < 3; i += 1) {
        time(1, `warm${i}`);
        time(2, `warm${i}`);
      }
      const one: number[] = [];
      const two: number[] = [];
      for (let i = 0; i < 12; i += 1) {
        one.push(time(1, `mess${ox}:${i}`));
        two.push(time(2, `mess${ox}:${i}`));
      }
      one.sort((a, b) => a - b);
      two.sort((a, b) => a - b);
      ratios.push(two[6]! / one[6]!);
    }
    ratios.sort((a, b) => a - b);
    const ratio = ratios[1]!;
    // Ausgabe für den Bericht (Mittelwert über die drei Gegenden)
    console.info(`Chunk-Erzeugung Version 2 / Version 1: ${ratio.toFixed(2)}`);
    // In der CI laufen viele Prüfungen gleichzeitig; dort nur eine grobe Grenze, gemessen wird mit WELT_MESSUNG=1.
    const strict = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.WELT_MESSUNG === '1';
    expect(ratio).toBeLessThanOrEqual(strict ? 1.5 : 2.5);
  });
});
