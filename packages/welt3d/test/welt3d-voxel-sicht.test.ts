import { describe, expect, it } from 'vitest';
import { BLOCK_STONE, ChunkSight, chunkFaceLinks, chunkIndex, VoxelWorldGrid, getVoxelBlockDef, hashVoxelSeed, hoehlenInRegion, lightPassCost, terrainHeightFor, voxelBoundsFor, type ChunkCoord, type ChunkData } from '../src/light';

const rock = () => new Uint8Array(4096).fill(BLOCK_STONE);

describe('Sichtprüfung der Chunks (#2230, Etappe 5)', () => {
  it('leer verbindet alles, Fels nichts, ein Tunnel nur seine beiden Enden', () => {
    expect(chunkFaceLinks(new Uint8Array(4096))).toEqual([63, 63, 63, 63, 63, 63]);
    expect(chunkFaceLinks(rock())).toEqual([0, 0, 0, 0, 0, 0]);
    const tunnel = rock();
    for (let x = 0; x < 16; x += 1) tunnel[chunkIndex(x, 5, 7)] = 0;
    expect(chunkFaceLinks(tunnel)).toEqual([3, 3, 0, 0, 0, 0]);
  });

  it('sieht durch den Tunnel, aber nicht durch Fels und nicht um die Ecke zurück', () => {
    const chunks = new Map<string, ChunkData>();
    const put = (coord: ChunkCoord, blocks: Uint8Array) => chunks.set(coord.join(), { coord, blocks, revision: 1 });
    for (let x = -3; x <= 3; x += 1) for (let z = -3; z <= 3; z += 1) for (let y = 0; y <= 1; y += 1) put([x, y, z], rock());
    const tunnel = rock();
    for (let x = 0; x < 16; x += 1) tunnel[chunkIndex(x, 5, 7)] = 0;
    put([0, 0, 0], tunnel);
    put([1, 0, 0], tunnel);
    const sight = new ChunkSight((c) => chunks.get(c.join()), { minCy: 0, maxCy: 1 });
    const got = sight.visibleFrom([8, 5, 7], 3);
    expect(got.has('1,0,0')).toBe(true);
    expect(got.has('2,0,0')).toBe(true);
    expect(got.has('3,0,0')).toBe(false);
    expect(got.has('1,1,0')).toBe(false);
    // Umbau zählt sofort: Tunnel zu.
    chunks.get('1,0,0')!.blocks.fill(BLOCK_STONE);
    chunks.get('1,0,0')!.revision += 1;
    expect(sight.visibleFrom([8, 5, 7], 3).has('2,0,0')).toBe(false);
  });

  it('verbirgt in der tiefen Welt nie einen Chunk, den ein Blickstrahl trifft, und spart über Tage die Höhlen', () => {
    const seed = 'kloetzchenland';
    const h = hashVoxelSeed(seed);
    const grid = new VoxelWorldGrid(seed, voxelBoundsFor(3, true), [], { streaming: true, gen: 3 });
    const { halle, eingang } = hoehlenInRegion(0, 0, h);
    const eyes: [number, number, number][] = [[8.5, terrainHeightFor(3, 8, 8, h) + 2.6, 8.5], [halle.x + 0.5, halle.floorY + 2.6, halle.z + 0.5], [70.5, terrainHeightFor(3, 70, -40, h) + 2.6, -39.5]];
    if (eingang) eyes.push([eingang[0] + 0.5, eingang[1] + 2.6, eingang[2] + 0.5]);
    const R = 2;
    for (const eye of eyes) {
      const [ex, ez] = [Math.floor(eye[0] / 16), Math.floor(eye[2] / 16)];
      for (let z = -R - 1; z <= R + 1; z += 1) for (let x = -R - 1; x <= R + 1; x += 1) for (let y = 0; y <= 3; y += 1) grid.ensureChunk([ex + x, y, ez + z]);
      const got = new ChunkSight((c) => grid.getChunk(c), grid.bounds).visibleFrom(eye, R);
      for (let i = 0; i < 1500; i += 1) {
        const up = 1 - (2 * (i + 0.5)) / 1500;
        const a = i * 2.399963;
        const w = Math.sqrt(1 - up * up);
        const d = [Math.cos(a) * w, up, Math.sin(a) * w] as const;
        for (let s = 0; s < 60; s += 0.1) {
          const p = [Math.floor(eye[0] + d[0] * s), Math.floor(eye[1] + d[1] * s), Math.floor(eye[2] + d[2] * s)] as const;
          const c: ChunkCoord = [Math.floor(p[0] / 16), Math.floor(p[1] / 16), Math.floor(p[2] / 16)];
          if (c[1] < 0 || c[1] > 3 || Math.abs(c[0] - ex) > R || Math.abs(c[2] - ez) > R) break;
          const b = grid.getBlock(...p);
          if (getVoxelBlockDef(b).solid) expect(got.has(c.join()), `${eye} sieht ${c}`).toBe(true);
          if (lightPassCost(b) === 0) break;
        }
      }
      if (eye === eyes[0]) {
        const deep = [...got].filter((k) => k.split(',')[1] === '0').length;
        expect(deep).toBeLessThan(6);
      }
    }
  });
});
