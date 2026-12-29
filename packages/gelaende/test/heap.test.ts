import { describe, expect, it } from 'vitest';
import {
  DigSite, HEAP_STEP, UNITS_PER_WARE, freezeGround, heapCapacity, heapOrder, heapRise, heapShape, heapUnits, materialOf,
  type Region, type Strata,
} from '../src';

const SOIL = 1;
const region: Region = { id: 'halde', layer: 'group', owner: 'a', tx: 0, tz: 0, tw: 1, th: 1 };
const strata: Strata = { version: 1, bands: () => [{ material: SOIL, bottom: -5000 }] };
const flat = (): DigSite => new DigSite(region, freezeGround(region, () => 4), strata);
const CORNER = 2;

function dump(site: DigSite, i: number, j: number, units: number): void {
  const done = site.apply({ kind: 'dump', material: SOIL, tick: 0, seq: 0, region: region.id, i: CORNER + i, j: CORNER + j, units });
  expect(done).toEqual([[SOIL, units]]);
}

describe('Halde', () => {
  it('fasst auf 20 × 20 m 792 Waren und auf 40 × 40 m 6384', () => {
    expect([heapCapacity(10, 10), heapCapacity(20, 20)]).toEqual([792, 6384]);
    expect([heapUnits(10, 10), heapUnits(20, 20)]).toEqual([792 * UNITS_PER_WARE, 6384 * UNITS_PER_WARE]);
    expect([heapCapacity(0, 5), heapCapacity(1, 1)]).toEqual([0, 0]);
    expect(HEAP_STEP).toBeLessThanOrEqual(materialOf(SOIL).looseStep);
  });

  it('schüttet genau die volle Form, je Schüttung höchstens eine Ware', () => {
    const sum = heapShape(10, 10).map(() => 0);
    for (const { i, j, units } of heapOrder(10, 10)) {
      expect(units).toBeGreaterThan(0);
      expect(units).toBeLessThanOrEqual(UNITS_PER_WARE);
      sum[j * 11 + i]! += units;
    }
    expect(sum).toEqual(heapShape(10, 10));
    expect(heapRise(10, 10, 1e9)).toEqual(sum);
    expect(heapRise(10, 10, 100 * UNITS_PER_WARE).reduce((a, b) => a + b, 0)).toBe(100 * UNITS_PER_WARE);
  });

  it.each([[10, 10], [20, 20], [12, 6]])('rutscht auf %i × %i Schritten beim Schütten nie', (wide, high) => {
    const site = flat();
    for (const [n, { i, j, units }] of heapOrder(wide, high).entries()) {
      dump(site, i, j, units);
      // Jede Schüttung wird sofort geprüft, als läge zwischen zweien beliebig viel Zeit.
      site.settle();
      if (n % 97 === 0) expect(site.slid).toBe(0);
    }
    expect(site.slid).toBe(0);
    const rise = heapShape(wide, high);
    for (let j = 0; j <= high; j++) for (let i = 0; i <= wide; i++) expect(site.cm(CORNER + i, CORNER + j)).toBe(400 + rise[j * (wide + 1) + i]!);
  });

  it('wäre mit 130 cm je Punkt zu steil', () => {
    const site = flat();
    dump(site, 5, 5, 130);
    site.settle();
    expect(site.slid).toBeGreaterThan(0);
  });
});
