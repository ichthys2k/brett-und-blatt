import { BLOCK_AIR, BLOCK_GLASS, BLOCK_PLANKS, BLOCK_ROOF, VOXEL_HOUSE_SITES, VoxelWorldGrid, hashVoxelSeed, houseBlockAt, houseFloorY, isVillagePath, VOXEL_TABLE_SITES, BLOCK_LANTERN, propBlockAt, BLOCK_WATER, BLOCK_COBBLE, VOXEL_LANTERN_SITES, generateVoxelChunk, terrainColumnHeight } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';

describe('Häuser im Dorf (#1640)', () => {
  it('hat Tür, Fenster und Dach', () => {
    expect(houseBlockAt(2, 1, 0)).toBe(BLOCK_AIR); // Tür
    expect(houseBlockAt(2, 1, 4, true)).toBe(BLOCK_AIR); // Tür nach Süden
    expect(houseBlockAt(0, 2, 2)).toBe(BLOCK_GLASS);
    expect(houseBlockAt(2, 4, 2)).toBe(BLOCK_ROOF);
    expect(houseBlockAt(2, 0, 2)).toBe(BLOCK_PLANKS);
    expect(houseBlockAt(2, 2, 2)).toBe(BLOCK_AIR); // innen frei
  });

  it('baut Häuser dort, wo das Gelände passt, und stimmt mit der Erzeugung überein', () => {
    let built = 0;
    for (const seed of ['kloetzchenland', 'a', 'b', 'c', 'd']) {
      const grid = new VoxelWorldGrid(seed);
      const hash = hashVoxelSeed(seed);
      for (const site of VOXEL_HOUSE_SITES) {
        const floor = houseFloorY(site, hash);
        if (floor === null) continue;
        built += 1;
        const [hx, hz, south] = site;
        expect(grid.getBlock(hx + 2, floor, hz + 2)).toBe(BLOCK_PLANKS);
        expect(grid.getBlock(hx + 2, floor + 4, hz + 2)).toBe(BLOCK_ROOF);
        expect(grid.getBlock(hx + 2, floor + 1, hz + (south ? 4 : 0))).toBe(BLOCK_AIR);
      }
    }
    expect(built).toBeGreaterThan(0);
  });
});

describe('Dorfwege', () => {
  it('liegen vor den Haustüren und führen zu den Tischen', () => {
    expect(isVillagePath(6, 2)).toBe(true);
    expect(isVillagePath(12, 7)).toBe(true);
    expect(isVillagePath(40, 40)).toBe(false);
    expect(VOXEL_TABLE_SITES.length).toBeGreaterThan(0);
  });
});

describe('Laternen', () => {
  it('stehen auf trockenem Land als Pfosten mit leuchtendem Kopf', () => {
    const seed = hashVoxelSeed('kloetzchenland');
    let gefunden = 0;
    for (const [x, z] of VOXEL_LANTERN_SITES) {
      const ground = terrainColumnHeight(x, z, seed);
      if (ground <= 5) continue;
      const cy = Math.floor((ground + 3) / 16);
      const chunk = generateVoxelChunk([Math.floor(x / 16), cy, Math.floor(z / 16)]);
      const idx = ((ground + 3 - cy * 16) * 16 + (z - Math.floor(z / 16) * 16)) * 16 + (x - Math.floor(x / 16) * 16);
      if (chunk.blocks[idx] === BLOCK_LANTERN) gefunden += 1;
    }
    expect(gefunden).toBeGreaterThan(0);
  });
});

describe('Brunnen und Marktstand', () => {
  it('Brunnen hat Wasser in der Mitte und einen Steinrand', () => {
    expect(propBlockAt('well', 1, 0, 1)).toBe(BLOCK_WATER);
    expect(propBlockAt('well', 0, 1, 1)).toBe(BLOCK_COBBLE);
    expect(propBlockAt('well', 1, 3, 1)).toBe(BLOCK_ROOF);
  });
  it('Marktstand hat Boden, Theke und Dach', () => {
    expect(propBlockAt('stall', 2, 0, 1)).toBe(BLOCK_PLANKS);
    expect(propBlockAt('stall', 2, 1, 2)).toBe(BLOCK_PLANKS);
    expect(propBlockAt('stall', 2, 3, 1)).toBe(BLOCK_ROOF);
  });
});
