import { MATERIALS, TILE_CELLS, UNITS_PER_WARE, freezeGround, toCm, type FirmBand, type HeightField, type Region, type Strata } from '@brett-und-blatt/gelaende';
import { createWorksite, loadWorksite, openPit, saveWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { DigWork, carriedUnits, type WorkInput, type WorkPlace } from '../src';

const [SOIL, CLAY, , LIMESTONE] = MATERIALS.map((m) => m.id) as [number, number, number, number];
const WORLD = { ground: 1, strata: 1 };
const strata: Strata = {
  version: 1,
  bands: (_i, _j, ground): FirmBand[] => [{ material: SOIL, bottom: ground - 40 }, { material: CLAY, bottom: ground - 200 }, { material: LIMESTONE, bottom: -5000 }],
};
const base: HeightField = { cm: () => toCm(10), surface: () => null, revision: () => 0 };
const place = (closed?: (tx: number, tz: number) => boolean): WorkPlace => ({ base, strata, land: { world: WORLD, ...(closed ? { closed } : {}) } });
const run = (work: DigWork, input: WorkInput, seconds: number): void => {
  for (let n = 0; n < seconds * 20; n++) work.step(0.05, input);
};
/** Mit leerem Beutel weiter, sonst hört das Graben bei 20 Waren auf. */
const emptied = (work: DigWork, p: WorkPlace): DigWork => new DigWork({ ...work.snapshot(), bag: createWorksite('ich').bag }, p);
/** Gräbt auf der Grenze zweier Kacheln (x = 64 m). */
const seam = (z: number): WorkInput => ({ dig: true, dump: null, aim: { x: 64, z }, feet: { x: 62, z } });
const idle: WorkInput = { dig: false, dump: null, aim: null, feet: { x: 0, z: 0 } };

describe('Graben im offenen Land', () => {
  it('geht nur, wo die Welt es erlaubt', () => {
    expect(new DigWork(createWorksite('ich'), { base, strata }).openLand({ tx: 0, tz: 0, tw: 1, th: 1 })).toBe(false);
    const work = new DigWork(createWorksite('ich'), place((tx) => tx >= 2));
    expect(work.openLand({ tx: 2, tz: 0, tw: 1, th: 1 })).toBe(false);
    expect(work.snapshot().pits).toEqual([]);
    expect(work.openLand({ tx: 1, tz: 0, tw: 1, th: 1 })).toBe(true);
    // Eine Kachel samt Rand, ohne die geschlossene Spalte.
    expect(work.snapshot().pits.map((p) => p.region.tx).sort()).toEqual([0, 0, 0, 1, 1, 1]);
    expect(work.openLand({ tx: -20, tz: -20, tw: 7, th: 7 })).toBe(false);
  });

  it('öffnet nichts, was an einen Fabrikplatz stößt', () => {
    const region: Region = { id: 'fabrik-0-0', layer: 'group', owner: 'ich', tx: 0, tz: 0, tw: 1, th: 1 };
    const work = new DigWork(createWorksite('ich'), place());
    expect(work.open(openPit(region, freezeGround(region, () => 10), WORLD))).toBe(true);
    expect(work.openLand({ tx: 1, tz: 0, tw: 1, th: 1 })).toBe(false);
    expect(work.openLand({ tx: 3, tz: 0, tw: 1, th: 1 })).toBe(true);
    expect(work.snapshot().pits.every((p) => p.region.id === 'fabrik-0-0' || p.region.tx >= 2)).toBe(true);
  });

  it('gräbt ohne Stufe über eine Kachelgrenze und verliert nichts', () => {
    let work = new DigWork(createWorksite('ich'), place());
    expect(work.openLand({ tx: 0, tz: 0, tw: 2, th: 1 })).toBe(true);
    let carried = 0;
    for (let n = 0; n < 4; n++) {
      run(work, seam(16), 15);
      carried += carriedUnits(work.bag);
      work = emptied(work, place());
    }
    run(work, idle, 30);
    expect(carried).toBeGreaterThan(10 * UNITS_PER_WARE);
    let missing = 0;
    for (let j = -TILE_CELLS; j < 2 * TILE_CELLS; j++) for (let i = -TILE_CELLS; i < 3 * TILE_CELLS; i++) missing += 1000 - work.cm(i, j);
    expect(missing).toBe(carried);
    expect(work.cm(TILE_CELLS, 8)).toBeLessThan(1000);
    expect(work.cm(TILE_CELLS - 1, 8)).toBeLessThan(1000);
  });

  it('nimmt eine angrenzende frühere Grube mit auf', () => {
    const region: Region = { id: 'grube', layer: 'group', owner: 'ich', tx: 0, tz: 0, tw: 1, th: 1 };
    const work = new DigWork(createWorksite('ich'), place());
    expect(work.open(openPit(region, freezeGround(region, () => 10), WORLD))).toBe(true);
    const rand = { i: TILE_CELLS - 1, j: 8 };
    run(work, seam(16), 5);
    expect(work.cm(rand.i, rand.j)).toBe(1000);
    expect(work.openLand({ tx: 1, tz: 0, tw: 1, th: 1 })).toBe(true);
    run(emptied(work, place()), seam(16), 0);
    const grown = emptied(work, place());
    run(grown, seam(16), 5);
    expect(grown.cm(rand.i, rand.j)).toBeLessThan(1000);
    expect(grown.snapshot().pits.find((p) => p.region.id === 'grube')!.region).toEqual(region);
  });

  it('speichert Säulen an den Nähten und rechnet nach dem Laden gleich weiter', () => {
    const region: Region = { id: 'grube', layer: 'group', owner: 'ich', tx: 0, tz: 0, tw: 1, th: 1 };
    const work = new DigWork(createWorksite('ich'), place());
    expect(work.open(openPit(region, freezeGround(region, () => 10), WORLD))).toBe(true);
    expect(work.openLand({ tx: 1, tz: 0, tw: 1, th: 1 })).toBe(true);
    run(work, seam(16), 8);
    const saved = saveWorksite(work.snapshot());
    const loaded = loadWorksite(saved, WORLD);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(saveWorksite(loaded.worksite)).toEqual(saved);
    const again = new DigWork(loaded.worksite, place());
    for (let i = TILE_CELLS - 4; i <= TILE_CELLS + 4; i++) expect(again.cm(i, 8)).toBe(work.cm(i, 8));
    // Vor Fassung 9 gab es keine Säulen an Nähten.
    const old = { ...saved, kopf: JSON.stringify({ ...(JSON.parse(saved.kopf!) as object), format: 8 }) };
    expect(loadWorksite(old, WORLD)).toEqual({ ok: false, reason: 'broken' });
  });

  it('lässt ohne offenes Land alles beim Alten, auch beim Speichern', () => {
    const region: Region = { id: 'grube', layer: 'group', owner: 'ich', tx: 0, tz: 0, tw: 1, th: 1 };
    const worksite: Worksite = { ...createWorksite('ich'), pits: [openPit(region, freezeGround(region, () => 10), WORLD)] };
    const dig: WorkInput = { dig: true, dump: null, aim: { x: 32, z: 32 }, feet: { x: 30, z: 32 } };
    const before = new DigWork(worksite, { base, strata });
    const after = new DigWork(worksite, place());
    run(before, dig, 5);
    run(after, dig, 5);
    expect(after.snapshot()).toEqual(before.snapshot());
    const loaded = loadWorksite(saveWorksite(after.snapshot()), WORLD);
    expect(loaded.ok).toBe(true);
  });
});
