/*
 * Ebene Übungswiese für „Drei Ansichten“ (`?ansichten=1`): flaches Gras, sonst nichts. Sie wird nie gespeichert; die
 * eigene Welt des Kindes bleibt unberührt.
 */
import { BLOCK_AIR, BLOCK_DIRT, BLOCK_GRASS, BLOCK_STONE, CHUNK_SIZE, CHUNK_VOLUME, chunkIndex, registerVoxelTerrain, type ChunkData } from '@brett-und-blatt/welt3d/light';

const SEED = 'uebungswiese';
const BODEN = 8;

const blockAt = (_x: number, y: number): number => (y >= BODEN ? BLOCK_AIR : y === BODEN - 1 ? BLOCK_GRASS : y >= BODEN - 3 ? BLOCK_DIRT : BLOCK_STONE);

registerVoxelTerrain({
  prefix: SEED,
  blockAt,
  generate: ([cx, cy, cz]): ChunkData => {
    const blocks = new Uint8Array(CHUNK_VOLUME);
    for (let ly = 0; ly < CHUNK_SIZE; ly++)
      for (let lz = 0; lz < CHUNK_SIZE; lz++) for (let lx = 0; lx < CHUNK_SIZE; lx++) blocks[chunkIndex(lx, ly, lz)] = blockAt(cx * CHUNK_SIZE + lx, cy * CHUNK_SIZE + ly);
    return { coord: [cx, cy, cz], blocks, revision: 1 };
  },
  spawn: [8, 8],
});

export const UEBUNGSWIESE_SEED = SEED;
