import {
  BLOCK_AIR,
  BLOCK_LANTERN,
  BLOCK_LEAF,
  BLOCK_WOOD,
  HIDE_PLANT,
  BLOCK_STONE,
  CHUNK_SIZE,
  CHUNK_VOLUME,
  buildLitChunkMeshData,
  chunkIndex,
  collectLightRegion,
  hideBoxesNear,
  isHiddenAt,
  maskChunkBlocks,
  type ChunkCoord,
  type ChunkData,
  type VoxelHideBox,
} from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';

/*
 * Unsichtbare, feste Blöcke (K4 #1851, `voxel/hide.ts`): Der Mesher zeichnet Blöcke in den Kästen nicht und verdeckt mit
 * ihnen keine Nachbarflächen; die Chunk-Daten (Kollision, Netz, Speicher) bleiben unverändert.
 */

function chunkWith(coord: ChunkCoord, fill: (x: number, y: number, z: number) => number): ChunkData {
  const blocks = new Uint8Array(CHUNK_VOLUME);
  for (let y = 0; y < CHUNK_SIZE; y += 1) for (let z = 0; z < CHUNK_SIZE; z += 1) for (let x = 0; x < CHUNK_SIZE; x += 1) blocks[chunkIndex(x, y, z)] = fill(x, y, z);
  return { coord, blocks, revision: 1 };
}

/** Boden bis y = 3, darauf eine Säule bei (5, 4..7, 5) und eine Laterne bei (9, 4, 9). */
const ground = chunkWith([0, 0, 0], (x, y, z) => (y <= 3 ? BLOCK_STONE : x === 5 && z === 5 && y <= 7 ? BLOCK_STONE : x === 9 && z === 9 && y === 4 ? BLOCK_LANTERN : BLOCK_AIR));
const pillar: VoxelHideBox = [5, 4, 5, 5, 7, 5];
const lantern: VoxelHideBox = [9, 4, 9, 9, 4, 9];

describe('Unsichtbare, feste Blöcke (K4 #1851)', () => {
  it('findet Kästen nahe einem Chunk und prüft einzelne Stellen', () => {
    const far: VoxelHideBox = [100, 0, 100, 101, 2, 101];
    expect(hideBoxesNear([pillar, far], [0, 0, 0], 0)).toEqual([pillar]);
    expect(hideBoxesNear([pillar, far], [5, 0, 5], 1)).toEqual([far]);
    expect(isHiddenAt([pillar], 5, 6, 5)).toBe(true);
    expect(isHiddenAt([pillar], 5, 8, 5)).toBe(false);
  });

  it('macht in einer Kopie Luft daraus, lässt leuchtende Blöcke auf Wunsch stehen und das Original unberührt', () => {
    const masked = maskChunkBlocks(ground.blocks, ground.coord, [pillar, lantern]);
    expect(masked).not.toBe(ground.blocks);
    expect(masked[chunkIndex(5, 6, 5)]).toBe(BLOCK_AIR);
    expect(masked[chunkIndex(9, 4, 9)]).toBe(BLOCK_AIR);
    expect(ground.blocks[chunkIndex(5, 6, 5)]).toBe(BLOCK_STONE);
    const lit = maskChunkBlocks(ground.blocks, ground.coord, [pillar, lantern], true);
    expect(lit[chunkIndex(9, 4, 9)]).toBe(BLOCK_LANTERN);
    // Ohne Treffer keine Kopie.
    expect(maskChunkBlocks(ground.blocks, ground.coord, [[40, 0, 40, 41, 1, 41]])).toBe(ground.blocks);
  });

  it('verdeckt mit HIDE_PLANT nur Holz und Laub (Gelände-Bäume, K6 #1851): Hügel im Kasten bleiben sichtbar', () => {
    const mixed = chunkWith([0, 0, 0], (x, y, z) => (y <= 3 ? BLOCK_STONE : x === 5 && z === 5 && y <= 6 ? BLOCK_WOOD : x === 6 && z === 5 && y === 5 ? BLOCK_LEAF : x === 4 && z === 5 && y === 5 ? BLOCK_STONE : BLOCK_AIR));
    const tree: VoxelHideBox = [4, 4, 4, 6, 6, 6, HIDE_PLANT];
    const masked = maskChunkBlocks(mixed.blocks, mixed.coord, [tree]);
    expect(masked[chunkIndex(5, 5, 5)]).toBe(BLOCK_AIR);
    expect(masked[chunkIndex(6, 5, 5)]).toBe(BLOCK_AIR);
    expect(masked[chunkIndex(4, 5, 5)]).toBe(BLOCK_STONE);
    expect(mixed.blocks[chunkIndex(5, 5, 5)]).toBe(BLOCK_WOOD);
    // Ohne die Marke verdeckt der Kasten alles wie bisher.
    expect(maskChunkBlocks(mixed.blocks, mixed.coord, [[4, 4, 4, 6, 6, 6]])[chunkIndex(4, 5, 5)]).toBe(BLOCK_AIR);
  });

  it('zeichnet verdeckte Blöcke nicht und schließt den Boden darunter (ohne und mit Lichtbereich)', () => {
    const plain = buildLitChunkMeshData(ground, undefined, null);
    const hidden = buildLitChunkMeshData(ground, undefined, null, { hide: [pillar] });
    // Säule: 4 Seiten × 4 Blöcke + Deckel = 17 Flächen (gierig zusammengefasst weniger), dafür eine Bodenfläche mehr.
    expect(hidden.opaque.quadCount).toBeLessThan(plain.opaque.quadCount);
    const topAt = (mesh: typeof plain, x: number, z: number, y: number) => {
      const p = mesh.opaque.positions;
      const n = mesh.opaque.normals;
      for (let i = 0; i < p.length / 3; i += 1) {
        if (n[i * 3 + 1] === 1 && p[i * 3 + 1] === y && p[i * 3] <= x && p[i * 3 + 2] <= z) return true;
      }
      return false;
    };
    expect(topAt(hidden, 5, 5, 8)).toBe(false);
    const world = new Map([[ground.coord.join(','), ground]]);
    const region = collectLightRegion(ground.coord, (c) => world.get(c.join(',')), 0, 0);
    const litPlain = buildLitChunkMeshData(ground, undefined, region);
    const litHidden = buildLitChunkMeshData(ground, undefined, region, { hide: [pillar, lantern] });
    expect(litHidden.opaque.quadCount).toBeLessThan(litPlain.opaque.quadCount);
    // Die verdeckte Laterne leuchtet weiter: Blocklicht auf dem Boden neben ihr bleibt erhalten.
    const maxBlockLight = (mesh: typeof litPlain) => {
      let max = 0;
      for (let i = 1; i < mesh.opaque.lights.length; i += 2) max = Math.max(max, mesh.opaque.lights[i]!);
      return max;
    };
    expect(maxBlockLight(litHidden)).toBeGreaterThan(0.5);
    expect(ground.blocks[chunkIndex(5, 6, 5)]).toBe(BLOCK_STONE);
  });
});
