/* Fabrik in der offenen Welt (#2577, D4): Boden gemeinsam mit dem Graben, getrennte Gebiete, feste Häuser folgen dem Umbau. */
import { digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { BUILDING, HANG_SITE, TAL_SITE } from '@brett-und-blatt/fabrik';
import type { LiveField } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import { SHARED_MINE_REGIONS } from '../../../packages/worlds/mutschelbach/src/abbauberge';
import { DEPOSITS, SLOPE, digSiteAt } from '../../../packages/worlds/mutschelbach/src/grabgebiete';
import { composeGround } from '../src/console/fabrikGelaende/ground';
import { HANG, TAL } from '@brett-und-blatt/fabrik-gelaende/hill';
import { exampleWorks } from '@brett-und-blatt/fabrik-gelaende/works';
import { factorySolids } from '../src/console/fabrikGelaende/worldSolids';

const factory = [HANG_SITE, TAL_SITE];

describe('Bauplätze und Grabungsgebiete', () => {
  it('teilen sich keine Kachel, auch nicht am Rand', () => {
    const digs = [...DEPOSITS.sites, ...SLOPE.sites, ...SHARED_MINE_REGIONS];
    for (const f of factory) {
      for (const d of digs) {
        const apart = d.tx >= f.tx + f.tw + 1 || f.tx >= d.tx + d.tw + 1 || d.tz >= f.tz + f.th + 1 || f.tz >= d.tz + d.th + 1;
        expect(apart, `${f.region} und ${d.id}`).toBe(true);
      }
    }
  });

  it('Graben bleibt auf den Bauplätzen aus', () => {
    for (const { corner, side } of [HANG, TAL]) {
      for (let x = corner.x; x <= corner.x + side; x += 8) {
        for (let z = corner.z; z <= corner.z + side; z += 8) {
          expect(digSiteAt(DEPOSITS, x, z)).toBeNull();
          expect(digSiteAt(SLOPE, x, z)).toBeNull();
        }
      }
    }
  });
});

describe('composeGround', () => {
  const flat = (cm: number, tile: number): LiveField => ({
    cm: () => cm, surface: () => ({ material: 1, loose: cm > 0 }), revision: () => cm, covers: (tx, tz) => tx === tile && tz === tile,
  });
  const both = composeGround(flat(1, 0), flat(2, 3));

  it('nimmt je Kachel das Feld, das sie führt', () => {
    expect([both.covers(0, 0), both.covers(3, 3), both.covers(1, 1)]).toEqual([true, true, false]);
    // Die Fassung zählt beide, damit sich die Nachbarkachel an der Naht neu zeichnet.
    expect([both.revision(0, 0), both.revision(3, 3)]).toEqual([3, 3]);
    // Punkt 96 liegt in Kachel 3, Punkt 0 in Kachel 0.
    expect([both.cm(0, 0), both.cm(96, 96)]).toEqual([1, 2]);
  });
});

describe('Feste Häuser beim Umbauen', () => {
  const welt = holeSpielWelt();
  const works = exampleWorks(digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt));
  let changes = 0;
  const solids = factorySolids(() => works, () => ({ x: -1e6, z: -1e6 }), 4096, () => changes);
  const ids = () => [0, -1].flatMap((ix) => [0, -1].flatMap((iz) => solids.at(ix, iz))).map((c) => c.id);

  it('kommen nach dem Bauen dazu und verschwinden nach „Zurück“', () => {
    const before = ids().length;
    const at = [...Array(TAL.side ** 2).keys()].find((cell) => works.build(1, { art: 'haus', type: BUILDING['stack-yard'], feld: cell, ware: -1 }) === null);
    expect(at).toBeDefined();
    changes += 1;
    const revision = solids.revision(0, 0);
    expect(ids()).toHaveLength(before + 1);
    expect(works.undo()).toBeNull();
    changes += 1;
    expect(solids.revision(0, 0)).toBeGreaterThan(revision);
    expect(ids()).toHaveLength(before);
  });
});
