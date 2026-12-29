import { toCm, type HeightField, type Region, freezeForest } from '@brett-und-blatt/gelaende';
import { WARE } from '@brett-und-blatt/fabrik';
import { WILD_REGROWTH, amountOf, createWorksite, openGrove, saplingsOf, setTool, type Worksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { DigWork, WILD_WOOD, questDeeds, toWild, type Deed, type WildSpecies, type WorkInput } from '../src';

const base: HeightField = { cm: () => toCm(10), surface: () => null, revision: () => 0 };
const region: Region = { id: 'wald', layer: 'group', owner: 'ich', tx: 0, tz: 0, tw: 1, th: 1 };
const BEECH = toWild(-402.13, 7.5);
const PALM = toWild(-398, 7.5);
const standing = new Map<string, WildSpecies>([[`${BEECH.x},${BEECH.z}`, 1], [`${PALM.x},${PALM.z}`, 0]]);
const chop: WorkInput = { dig: true, dump: null, aim: { x: -402, z: 7.5 }, feet: { x: -400, z: 7.5 }, tree: { i: -201, j: 4, wild: BEECH } };
const run = (work: DigWork, input: WorkInput, seconds: number): Deed[] => Array.from({ length: Math.round(seconds * 20) }, () => work.step(0.05, input)).flat();

function start(change: (w: Worksite) => Worksite = (w) => w) {
  let ms = 1_000_000;
  const clock = () => ms;
  const site = { ...createWorksite('ich'), groves: [openGrove(region, freezeForest(region, () => null), ms)] };
  const open = (w: Worksite) => new DigWork(w, { base, strata: { version: 1, bands: () => [] }, clock, wildTree: (x, z) => standing.get(`${x},${z}`) ?? null });
  return { work: open(change(site)), open, wait: (ticks: number) => void (ms += ticks * 50) };
}

describe('Holz aus der ganzen Welt', () => {
  it('fällt einen Baum weit weg vom Grabgebiet, gibt Holz und Setzlinge und hört danach auf', () => {
    const { work } = start();
    const deeds = run(work, chop, 8);
    const felled = deeds.filter((d) => d.kind === 'wildFelled');
    expect(felled).toEqual([{ kind: 'wildFelled', x: BEECH.x / 10, z: BEECH.z / 10, species: 1, wood: WILD_WOOD[1].wood, saplings: 2 }]);
    expect(deeds.at(-1)).toBe(felled[0]);
    expect(amountOf(work.bag.wares, WARE.wood)).toBe(WILD_WOOD[1].wood);
    expect(saplingsOf(work.gear, 1)).toBe(2);
    expect(questDeeds(deeds)).toEqual([{ name: 'felled:beech', count: 1 }]);
    // Loslassen und noch einmal: Dort steht nichts mehr.
    run(work, { ...chop, dig: false }, 0.2);
    expect(run(work, chop, 8)).toEqual([]);
  });

  it('bleibt nach dem Laden gefällt oder angeschlagen und wächst nach einem Tag nach', () => {
    const { work, open, wait } = start();
    run(work, chop, 1);
    const [cut] = work.wildCuts;
    expect(cut![3]).toBeGreaterThan(0);
    const again = open(work.snapshot());
    expect(again.wildCuts).toEqual([cut]);
    run(again, chop, 6);
    expect(again.wildCuts.map((c) => c[3])).toEqual([0]);
    wait(WILD_REGROWTH + 200);
    expect(again.wildCuts).toEqual([]);
    expect(again.snapshot().wild).toEqual([]);
  });

  it('gibt von fremden Bäumen Holz, aber keine Setzlinge', () => {
    const { work } = start((w) => ({ ...w, gear: setTool(w.gear, 'axe', 2) }));
    const deeds = run(work, { ...chop, tree: { i: -199, j: 4, wild: PALM } }, 3);
    expect(questDeeds(deeds)).toEqual([{ name: 'felled:other', count: 1 }]);
    expect(amountOf(work.bag.wares, WARE.wood)).toBe(WILD_WOOD[0].wood);
    expect(work.gear.saplings).toEqual(createWorksite('x').gear.saplings);
  });

  it('fällt nichts, wo kein Baum steht oder wo die Figur nicht hinreicht', () => {
    const { work } = start();
    expect(run(work, { ...chop, tree: { i: 0, j: 0, wild: { x: 1, z: 1 } } }, 1)).toEqual([]);
    run(work, { ...chop, dig: false }, 0.2);
    expect(run(work, { ...chop, feet: { x: -380, z: 7.5 } }, 1)).toEqual([{ kind: 'refused', reason: 'far' }]);
    expect(work.wildCuts).toEqual([]);
  });
});
