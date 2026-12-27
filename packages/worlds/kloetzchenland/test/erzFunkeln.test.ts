import { describe, expect, it } from 'vitest';
import { BLOCK_AIR, BLOCK_ORE, BLOCK_STONE } from '@brett-und-blatt/welt3d/light';
import { freiliegendesErz } from '../src/ui/erzFunkeln';

describe('Erz-Funkeln', () => {
  it('nur freiliegendes Erz in der Nähe funkelt', () => {
    const cells = new Map([
      ['2,0,0', BLOCK_ORE],
      ['5,0,0', BLOCK_ORE],
      ['50,0,0', BLOCK_ORE],
    ]);
    // Um 5,0,0 liegt ringsum Stein.
    for (const k of ['4,0,0', '6,0,0', '5,1,0', '5,-1,0', '5,0,1', '5,0,-1']) cells.set(k, BLOCK_STONE);
    const grid = { getBlock: (x: number, y: number, z: number) => cells.get(`${x},${y},${z}`) ?? BLOCK_AIR };
    expect(freiliegendesErz(grid, [0, 0, 0])).toEqual([{ pos: [2, 0, 0], face: [0, 1, 0] }]);
  });
});
