import { BLOCK_PLANKS, BLOCK_TABLE, VOXEL_TABLE_SITES, VoxelWorldGrid, nearestTableSite } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { DORF_TISCHE, tablesEnabled } from '../src/dorfTische';

describe('Dorf-Tische (#1640)', () => {
  it('hat zu jedem Platz ein Spiel', () => {
    expect(DORF_TISCHE.length).toBe(VOXEL_TABLE_SITES.length);
  });

  it('findet den nächsten Tisch und sonst keinen', () => {
    const [sx, sz] = VOXEL_TABLE_SITES[1]!;
    expect(nearestTableSite(sx + 0.5, sz + 1.5)).toBe(1);
    expect(nearestTableSite(sx - 20, sz)).toBeNull();
  });

  it('stellt Tische auf Land in jeder Welt, wo der Boden über dem Wasser liegt', () => {
    let found = 0;
    for (const seed of ['kloetzchenland', 'a', 'b', 'c']) {
      const grid = new VoxelWorldGrid(seed);
      for (const [x, z] of VOXEL_TABLE_SITES) {
        for (let y = 1; y < 30; y += 1) {
          if (grid.getBlock(x, y, z) === BLOCK_TABLE) {
            found += 1;
            expect(grid.getBlock(x, y - 1, z)).toBe(BLOCK_PLANKS);
            expect(grid.getBlock(x, y + 1, z)).toBe(0);
          }
        }
      }
    }
    expect(found).toBeGreaterThan(0);
  });

  it('lässt sich mit ?tische=0 abschalten', () => {
    expect(tablesEnabled('')).toBe(true);
    expect(tablesEnabled('#/welt/kloetzchenland?tische=0')).toBe(false);
  });
});
