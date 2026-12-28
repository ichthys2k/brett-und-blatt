import { describe, expect, it } from 'vitest';
import {
  CELL_M, HEIGHT_MAX, HEIGHT_MIN, LOOSE_STEP_MAX, MATERIALS, MAX_LOOSE_LAYERS, TILE_CELLS, TILE_M, UNITS_PER_WARE,
  addLoose, checkRegion, columnTop, diagonalStep, editable, firmMaterial, freezeGround, heightAt, inRegion, locate, materialOf,
  nearestPoint, newStamp, regionAt, regionIndex, stampState, takeFirm, takeLoose, toCm, toWares, topMaterial, validColumn, validCommand, validGround,
  type Column, type FirmBand, type LooseLayer, type Region,
} from '../src/index';
import { KACHEL } from '../../worlds/mutschelbach/src/gelaende';

const BANDS: FirmBand[] = [{ material: 1, bottom: 900 }, { material: 2, bottom: 700 }, { material: 4, bottom: HEIGHT_MIN }];
const region = (over: Partial<Region> = {}): Region => ({ id: 'a', layer: 'group', owner: 'g1', tx: -1, tz: 0, tw: 2, th: 1, ...over });

/** Menge je Stoff. */
function amounts(layers: readonly LooseLayer[]): Record<number, number> {
  const sum: Record<number, number> = {};
  for (const [m, n] of layers) sum[m] = (sum[m] ?? 0) + n;
  return sum;
}

describe('Raster', () => {
  it('passt zu den Kacheln des Geländenetzes', () => {
    expect(TILE_M).toBe(KACHEL);
  });

  it('rechnet Höhe, Punkte und Waren in ganzen Zahlen', () => {
    expect(UNITS_PER_WARE).toBe(25);
    expect(toWares(99)).toEqual({ wares: 3, rest: 24 });
    expect(toCm(1.234)).toBe(123);
    expect(Object.is(toCm(-0.001), 0)).toBe(true);
    expect(toCm(9e9)).toBe(HEIGHT_MAX);
    expect(new Int16Array([HEIGHT_MIN, HEIGHT_MAX])).toEqual(new Int16Array([-5000, 30000]));
    expect(nearestPoint(-3.2, 5.1)).toEqual({ i: -2, j: 3 });
  });

  it('findet Kachel und Nummer auch bei negativen Punkten', () => {
    expect(locate(0, 0)).toEqual({ tx: 0, tz: 0, index: 0 });
    expect(locate(-1, -1)).toEqual({ tx: -1, tz: -1, index: TILE_CELLS * TILE_CELLS - 1 });
    expect(locate(33, 2)).toEqual({ tx: 1, tz: 0, index: 65 });
  });
});

describe('Stoffe', () => {
  it('haben feste Nummern ab 1', () => {
    // Nie umsortieren: Gespeicherte Lagen tragen diese Nummern.
    expect(MATERIALS.map((m) => [m.id, m.key])).toEqual([
      [1, 'soil'], [2, 'clay'], [3, 'river-sand'], [4, 'limestone'], [5, 'oil-shale'], [6, 'bog-iron'],
      [7, 'quartz-sand'], [8, 'copper-ore'], [9, 'salt'],
    ]);
    expect(() => materialOf(0)).toThrow();
  });

  it('liegen locker nie steiler als gewachsen und bleiben begehbar', () => {
    for (const m of MATERIALS) {
      expect(m.looseStep).toBeLessThanOrEqual(LOOSE_STEP_MAX);
      if (m.firmStep !== null) expect(m.firmStep).toBeGreaterThanOrEqual(m.looseStep);
    }
    expect(Math.hypot(LOOSE_STEP_MAX, LOOSE_STEP_MAX)).toBeLessThan(CELL_M * 100);
    expect(diagonalStep(100)).toBe(141);
  });
});

describe('Säule', () => {
  it('trägt gewachsenen Boden durch die Bänder ab', () => {
    const { column, taken } = takeFirm({ firm: 1000, loose: [] }, BANDS, 350);
    expect(taken).toEqual([[1, 100], [2, 200], [4, 50]]);
    expect(column.firm).toBe(650);
    expect(firmMaterial(BANDS, 900)).toBe(2);
    expect(firmMaterial(BANDS, 901)).toBe(1);
    expect(topMaterial(column, BANDS)).toEqual({ material: 4, loose: false });
    const deep = takeFirm({ firm: HEIGHT_MIN + 10, loose: [] }, BANDS, 50);
    expect(deep.taken).toEqual([[4, 10]]);
    expect(takeFirm(deep.column, BANDS, 50).taken).toEqual([]);
  });

  it('verliert beim Aufschütten und Wegnehmen nichts, auch bei vielen Lagen', () => {
    let c: Column = { firm: 500, loose: [] };
    const put: LooseLayer[] = [];
    for (let n = 0; n < 200; n++) {
      const layer: LooseLayer = n < 12 ? [1 + (n % 2), 3] : [1 + ((n * 7 + (n >> 2)) % MATERIALS.length), 1 + (n % 5)];
      put.push(layer);
      c = addLoose(c, ...layer);
      expect(c.loose.length).toBeLessThanOrEqual(MAX_LOOSE_LAYERS);
      expect(validColumn(c, 500)).toBe(true);
    }
    expect(amounts(c.loose)).toEqual(amounts(put));
    const part = takeLoose(c, 37);
    expect(amounts([...part.taken, ...part.column.loose])).toEqual(amounts(put));
    expect(columnTop(part.column)).toBe(columnTop(c) - 37);
    expect(takeLoose(part.column, 1e6).column).toEqual({ firm: 500, loose: [] });
  });

  it('lehnt beschädigte Säulen ab', () => {
    expect(validColumn({ firm: 100, loose: [[1, 5], [2, 5]] }, 100)).toBe(true);
    for (const bad of [
      null, {}, { firm: 101, loose: [] }, { firm: 1.5, loose: [] }, { firm: 0, loose: [[1, 0]] }, { firm: 0, loose: [[99, 5]] },
      { firm: 0, loose: [[1, 5], [1, 5]] }, { firm: 0, loose: [[1]] }, { firm: 0, loose: [[1, HEIGHT_MAX + 1]] },
    ]) expect(validColumn(bad, 100)).toBe(false);
  });
});

describe('Schichten', () => {
  it('trennen Gruppenstand und gemeinsame Abbauberge', () => {
    const berg = region({ id: 'berg', layer: 'shared', owner: '', tx: 5 });
    expect(checkRegion([berg], region())).toBeNull();
    expect(checkRegion([berg], region({ tx: 6 }))).toBe('shared');
    expect(checkRegion([region({ tx: 6 })], berg)).toBe('shared');
    expect(checkRegion([region()], region({ id: 'b' }))).toBe('overlap');
    expect(checkRegion([region()], region({ id: 'b', owner: 'g2' }))).toBeNull();
    expect(checkRegion([region()], region({ tx: 9 }))).toBe('id');
    expect(checkRegion([], region({ tw: 9, th: 8 }))).toBe('size');
    expect(checkRegion([], region({ tw: 0 }))).toBe('shape');
    expect(checkRegion([], region({ owner: '' }))).toBe('owner');
  });

  it('zeigen jeder Gruppe nur ihren eigenen Stand', () => {
    const all = [region({ id: 'a' }), region({ id: 'b', owner: 'g2' }), region({ id: 'berg', layer: 'shared', owner: '', tx: 5 })];
    expect(regionAt(all, 'g2', 0, 0)?.id).toBe('b');
    expect(regionAt(all, 'g3', 0, 0)).toBeNull();
    expect(regionAt(all, 'g3', 5 * TILE_CELLS, 0)?.id).toBe('berg');
  });

  it('halten den Rand eines Gebiets fest', () => {
    const r = region();
    expect(inRegion(r, -32, 0)).toBe(true);
    expect(inRegion(r, 32, 0)).toBe(false);
    expect(editable(r, -32, 5)).toBe(false);
    expect(editable(r, -31, 1)).toBe(true);
    expect(editable(r, 31, 5)).toBe(false);
    expect(editable(r, 30, 31)).toBe(false);
  });

  it('schreiben die Höhen ganzzahlig fest', () => {
    const r = region();
    const g = freezeGround(r, (x, z) => x / 10 + z);
    expect(validGround(r, g)).toBe(true);
    expect(g.cm[regionIndex(r, -32, 0)]).toBe(-640);
    expect(g.cm[regionIndex(r, 5, 7)]).toBe(1500);
    expect(validGround(region({ tw: 1 }), g)).toBe(false);
  });

  it('lesen alte Stände und lassen neuere liegen', () => {
    const world = { ground: 3, strata: 2 };
    const stamp = newStamp(world);
    expect(stampState(stamp, world)).toBe('current');
    expect(stampState(stamp, { ground: 4, strata: 2 })).toBe('older');
    expect(stampState(stamp, { ground: 2, strata: 9 })).toBe('newer');
    expect(stampState({ ...stamp, revision: -1 }, world)).toBe('invalid');
    expect(stampState({}, world)).toBe('invalid');
  });
});

describe('Höhenfeld', () => {
  it('trifft die Punkte und liegt dazwischen auf den Dreiecken', () => {
    const h: Record<string, number> = { '0,0': 0, '1,0': 100, '0,1': 100, '1,1': 0 };
    const field = { cm: (i: number, j: number) => h[`${i},${j}`] ?? 0 };
    expect(heightAt(field, 2, 0)).toBe(1);
    expect(heightAt(field, 0, 0)).toBe(0);
    // Die Teilung verläuft zwischen den beiden hohen Punkten: Die Mitte liegt oben, nicht auf halber Höhe.
    expect(heightAt(field, 1, 1)).toBe(1);
    expect(heightAt(field, 0.5, 0.5)).toBe(0.5);
    expect(heightAt(field, 1.5, 1.5)).toBe(0.5);
  });
});

describe('Befehle', () => {
  it('prüfen ihre Form', () => {
    const dig = { kind: 'dig', tick: 10, seq: 1, region: 'a', i: -3, j: 4, units: 25 };
    expect(validCommand(dig)).toBe(true);
    expect(validCommand({ ...dig, kind: 'dump', material: 4 })).toBe(true);
    for (const bad of [null, { ...dig, units: 0 }, { ...dig, units: 1001 }, { ...dig, i: 0.5 }, { ...dig, region: '' }, { ...dig, kind: 'dump' }, { ...dig, kind: 'x' }, { ...dig, tick: NaN }]) {
      expect(validCommand(bad)).toBe(false);
    }
  });
});
