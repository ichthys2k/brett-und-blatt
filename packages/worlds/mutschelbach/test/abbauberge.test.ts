import { SharedMine, mineDepths, mineRegion } from '@brett-und-blatt/abbauberg';
import { CELL_M, MAX_REGION_TILES, TILE_CELLS, UNITS_PER_WARE, checkRegion, freezeGround, type Region } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import { MINE_WORLD, SHARED_MINES, mineGround, sharedMine } from '../src/abbauberge';
import { digPlace } from '../src/graben';
import { hochwegDistance } from '../src/geo/hochalb';
import { WASSER_Y, schlittenBahn } from '../src/geo/hoehe';
import { NEUE_LANDSCHAFT } from '../src/geo/landschaft';
import { bahnNaehe } from '../src/schlitten/bahn';
import { STADT_R } from '../src/spec';
import { buildWelt } from '../src/welt';

const place = digPlace(buildWelt());
const onSledRun = bahnNaehe(schlittenBahn(), 12);

describe('Gemeinsame Abbauberge in Mutschelbach', () => {
  it('sind vier getrennte Gebiete außerhalb der Stadt', () => {
    const regions: Region[] = [];
    for (const mine of SHARED_MINES) {
      const region = mineRegion(mine);
      expect(checkRegion(regions, region)).toBeNull();
      expect(region.tw * region.th).toBeLessThanOrEqual(MAX_REGION_TILES);
      for (const [x, z] of mine.outline) expect(Math.hypot(x, z)).toBeGreaterThan(STADT_R);
      regions.push(region);
    }
    expect(regions).toHaveLength(4);
    expect(sharedMine('erzberg')?.id).toBe('erzberg');
    expect(sharedMine('nirgends')).toBeNull();
  });

  // Ändert sich hier etwas, legt der Server die Berge neu an, und der gemeinsame Abbau aller ist weg.
  it.runIf(NEUE_LANDSCHAFT)('behalten ihren Grund, solange die Fassung der Bergflächen gleich bleibt', () => {
    const ground = mineGround();
    const sums = SHARED_MINES.map((spec) => freezeGround(mineRegion(spec), ground).cm.reduce((h, cm) => Math.imul(h ^ (cm & 0xffff), 16777619) >>> 0, 2166136261).toString(16));
    expect([MINE_WORLD.ground, ...sums]).toEqual([5, '333e99d8', '44817a63', '970049c', 'dc31a9f6']);
  });

  // In der alten Landschaft gibt es die Alb am Kalkberg noch nicht; dort liegt er unter der Sohle und ist leer.
  it.each(SHARED_MINES)('$name liegt auf freiem, trockenem Grund, genau wie ihn die Welt kennt', (spec) => {
    const mine = SharedMine.fresh(spec, MINE_WORLD, mineGround());
    const { tx, tz, tw } = mine.region;
    const found = { blocked: 0, different: 0, wet: 0, onTrail: 0 };
    let [low, high] = [Infinity, -Infinity];
    mineDepths(spec, mine.ground).forEach((depth, index) => {
      const i = tx * TILE_CELLS + (index % (tw * TILE_CELLS));
      const j = tz * TILE_CELLS + Math.floor(index / (tw * TILE_CELLS));
      const base = place.base.cm(i, j);
      if (mine.ground.cm[index] !== base) found.different++;
      if (depth === 0) return;
      [low, high] = [Math.min(low, base), Math.max(high, base)];
      if (!place.mayChange!(i, j)) found.blocked++;
      if (base <= WASSER_Y * 100) found.wet++;
      if (hochwegDistance(i * CELL_M, j * CELL_M) < 6 || onSledRun(i * CELL_M, j * CELL_M)) found.onTrail++;
    });
    expect(found).toEqual({ blocked: 0, different: 0, wet: 0, onTrail: 0 });
    if (!NEUE_LANDSCHAFT) return;
    expect(mine.full / UNITS_PER_WARE).toBeGreaterThan(500_000);
    // Der Kalkberg reicht vom Tal bis auf die Hochfläche.
    if (spec.id === 'kalkberg') expect({ low: low < 1_000, high: high > 6_500 }).toEqual({ low: true, high: true });
  });
});
