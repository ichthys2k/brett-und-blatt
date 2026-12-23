import { dungeonInRegion, hashVoxelSeed } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { dungeonEntdeckt, kartenFunde } from '../src/kartenZeichen';
import { fundKey } from '../src/landschaften';

const seed = 'karte-test';
const hash = hashVoxelSeed(seed);
const plan = (() => {
  for (let rx = 1; rx < 12; rx += 1) for (let rz = 1; rz < 12; rz += 1) {
    const p = dungeonInRegion(rx, rz, hash);
    if (p) return p;
  }
  throw new Error('kein Dungeon');
})();
const known = () => ({ blocks: new Uint8Array(256), heights: new Uint8Array(256), depth: new Uint8Array(256) });

describe('Höhlen und Dungeons auf der großen Karte', () => {
  it('entdeckt einen Dungeon erst am Eingang oder darin', () => {
    const [x, y, z] = plan.eingang;
    expect(dungeonEntdeckt(3, seed, [x + 0.5, y, z + 0.5])).toBe(plan.region.join(','));
    expect(dungeonEntdeckt(3, seed, [x + 500.5, y, z + 500.5])).not.toBe(plan.region.join(','));
    expect(dungeonEntdeckt(2, seed, [x, y, z])).toBeNull();
  });

  it('zeigt nur Gemerktes und Funde dieser Welt an erkundeten Stellen', () => {
    const base = { gen: 3, seed, dungeons: [] as string[], funde: [] as string[], tile: known };
    expect(kartenFunde(base)).toEqual([]);
    expect(kartenFunde({ ...base, dungeons: [plan.region.join(',')] }).map((m) => m.icon)).toEqual(['dungeon']);
    const truhe = fundKey(seed, plan.truhe);
    expect(kartenFunde({ ...base, funde: [truhe] })).toHaveLength(1);
    expect(kartenFunde({ ...base, funde: [truhe], tile: () => undefined })).toEqual([]);
    expect(kartenFunde({ ...base, funde: [fundKey('andere', plan.truhe)] })).toEqual([]);
  });
});
