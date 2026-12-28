import { HILL, SharedMine, mineRegion } from '@brett-und-blatt/abbauberg';
import { MAX_REGION_TILES, TILE_CELLS, checkRegion, type Region } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import { MINE_WORLD, SHARED_MINES, mineGround, sharedMine } from '../src/abbauberge';
import { digPlace } from '../src/graben';
import { WASSER_Y } from '../src/geo/hoehe';
import { STADT_R } from '../src/spec';
import { buildWelt } from '../src/welt';

const place = digPlace(buildWelt());

describe('Gemeinsame Abbauberge in Mutschelbach', () => {
  it('sind vier getrennte Gebiete außerhalb der Stadt', () => {
    const regions: Region[] = [];
    for (const mine of SHARED_MINES) {
      const region = mineRegion(mine);
      expect(checkRegion(regions, region)).toBeNull();
      expect(region.tw * region.th).toBeLessThanOrEqual(MAX_REGION_TILES);
      expect(Math.hypot((region.tx + 1.5) * 64, (region.tz + 1.5) * 64)).toBeGreaterThan(STADT_R + 200);
      regions.push(region);
    }
    expect(regions).toHaveLength(4);
    expect(sharedMine('erzberg')?.id).toBe('erzberg');
    expect(sharedMine('nirgends')).toBeNull();
  });

  it.each(SHARED_MINES)('$name steht auf freiem, trockenem Grund, genau wie ihn die Welt kennt', (spec) => {
    const mine = SharedMine.fresh(spec, MINE_WORLD, mineGround());
    const { tx, tz } = mine.region;
    let blocked = 0;
    let different = 0;
    let wet = 0;
    HILL.forEach((hill, index) => {
      const i = tx * TILE_CELLS + (index % (3 * TILE_CELLS));
      const j = tz * TILE_CELLS + Math.floor(index / (3 * TILE_CELLS));
      const base = place.base.cm(i, j);
      if (hill > 0 && !place.mayChange!(i, j)) blocked++;
      if (mine.ground.cm[index]! - hill !== base) different++;
      if (hill > 0 && base <= WASSER_Y * 100) wet++;
    });
    expect({ blocked, different, wet }).toEqual({ blocked: 0, different: 0, wet: 0 });
  });
});
