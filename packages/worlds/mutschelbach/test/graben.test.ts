import { heightAt } from '@brett-und-blatt/gelaende';
import { DigWork, waresOf } from '@brett-und-blatt/graben';
import { loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { TerrainSource, withTerrain } from '../src/abbau';
import { WASSER_Y } from '../src/geo/hoehe';
import { BOULDERS, DIG_START, DIG_VERSIONS, digPlace, freshDigSite, nearDigSite, treesAround, withGrove } from '../src/graben';
import { buildWelt } from '../src/welt';

const welt = buildWelt();
const place = digPlace(welt);
const start = () => new DigWork(freshDigSite(welt, 'test'), place);
const feet = { x: DIG_START.x, z: DIG_START.z };
const aim = { x: feet.x, z: feet.z - 3 };

function dig(work: DigWork, strokes: number): void {
  for (let k = 0; k < strokes; k += 1) work.step(0.25, { dig: true, dump: null, aim, feet });
}

describe('Grabungsgebiet am Hang', () => {
  it('ist an der Startstelle frei, der Modus endet kurz hinter dem Rand', () => {
    expect(place.mayChange!(Math.round(aim.x / 2), Math.round(aim.z / 2))).toBe(true);
    expect(nearDigSite(feet.x, feet.z)).toBe(true);
    expect(nearDigSite(feet.x + 60, feet.z)).toBe(false);
    expect(nearDigSite(0, 0)).toBe(false);
  });

  it('lässt sich fast überall graben', () => {
    let free = 0;
    for (let i = 33; i < 63; i += 1) for (let j = -287; j < -257; j += 1) if (place.mayChange!(i, j)) free += 1;
    expect(free).toBeGreaterThan(800);
  });

  it('ändert ohne Stich keine Höhe am Rasterpunkt und zeigt danach die Grube', () => {
    const source = new TerrainSource();
    const relief = withTerrain(welt.relief, source);
    const work = start();
    source.set(work);
    const before = relief.y(aim.x, aim.z);
    expect(before).toBeCloseTo(welt.relief.y(aim.x, aim.z), 0);
    dig(work, 24);
    expect(relief.y(aim.x, aim.z)).toBeLessThan(before - 0.2);
    expect(relief.y(aim.x, aim.z)).toBeGreaterThan(WASSER_Y + 5);
    source.set(null);
    expect(relief.y(aim.x, aim.z)).toBe(welt.relief.y(aim.x, aim.z));
  });

  it('verliert beim Neuladen weder Boden noch Beutel', () => {
    const work = start();
    dig(work, 24);
    const read = loadWorksite(saveWorksite(work.snapshot()), DIG_VERSIONS);
    if (!read.ok) throw new Error(read.reason);
    const again = new DigWork(read.worksite, place);
    expect(again.bag.materials.length).toBeGreaterThan(0);
    expect(again.bag).toEqual(work.bag);
    for (let x = aim.x - 6; x <= aim.x + 6; x += 2) expect(heightAt(again, x, aim.z)).toBe(heightAt(work, x, aim.z));
  });

  it('hat ein Wäldchen im Westen und Kalkstein in der felsigen Ecke, die Startstelle bleibt frei', () => {
    const work = start();
    const trees = work.forest!.trees(1, -9, 0);
    expect(trees.length).toBeGreaterThan(20);
    expect(trees.length).toBeLessThan(60);
    expect(new Set(trees.map((t) => t.species))).toEqual(new Set([1, 2]));
    expect(treesAround(work, welt.relief.y, feet, 7)).toEqual([]);
    expect(BOULDERS.filter(({ i, j }) => place.mayChange!(i, j)).length).toBeGreaterThan(10);
    const { i, j } = BOULDERS.find((b) => place.mayChange!(b.i, b.j))!;
    const rock = { x: i * 2, z: j * 2 };
    for (let k = 0; k < 40; k += 1) work.step(0.25, { dig: true, dump: null, aim: rock, feet: { x: rock.x - 4, z: rock.z } });
    expect(waresOf(work.bag, 'limestone')).toBeGreaterThanOrEqual(2);
  });

  it('ergänzt einem Stand ohne Wald das Wäldchen, aber nicht über Gruben', () => {
    const fresh = freshDigSite(welt, 'test');
    const tree = new DigWork(fresh, place).forest!.trees(1, -9, 0)[0]!;
    const work = new DigWork({ ...fresh, groves: [] }, place);
    const at = { x: tree.i * 2, z: tree.j * 2 };
    for (let k = 0; k < 4; k += 1) work.step(0.25, { dig: true, dump: null, aim: at, feet: { x: at.x + 4, z: at.z } });
    const again = new DigWork(withGrove(welt, work.snapshot()), place);
    expect(again.forest!.at(tree.i, tree.j, 0)).toBeNull();
    expect(again.forest!.trees(1, -9, 0).length).toBeGreaterThan(15);
    expect(again.bag).toEqual(work.bag);
  });
});
