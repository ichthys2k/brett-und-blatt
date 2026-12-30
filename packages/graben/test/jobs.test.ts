import { CELL_M, MATERIALS, UNITS_PER_WARE, freezeForest, freezeGround, type HeightField, type Region, type Strata } from '@brett-und-blatt/gelaende';
import { WARE } from '@brett-und-blatt/fabrik';
import { amountOf, changeMaterial, changeSaplings, changeWare, createWorksite, openGrove, openPit, saplingsOf, type Worksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { DigWork, broughtTo, deedHint, giverSpot, goodsLeft, jobDistance, jobPoints, jobSite, questDeeds, type WorkInput } from '../src';

const LIMESTONE = MATERIALS.find((m) => m.key === 'limestone')!.id;
const region: Region = { id: 'grube', layer: 'group', owner: 'ich', tx: 0, tz: 0, tw: 2, th: 2 };
const base: HeightField = { cm: () => 1000, surface: () => null, revision: () => 0 };
const strata: Strata = { version: 1, bands: (_i, _j, ground) => [{ material: 1, bottom: ground - 40 }, { material: LIMESTONE, bottom: -5000 }] };
const hut = jobSite('first-hut', 4, 4, 0);
const well = jobSite('village-well', 20, 4, 1);
const hedge = jobSite('wind-hedge', 4, 30, 0);

function start(change: (w: Worksite) => Worksite = (w) => w) {
  const natural = freezeForest(region, () => null);
  const worksite = change({ ...createWorksite('ich'), pits: [openPit(region, freezeGround(region, () => 10), { ground: 1, strata: 1 })], groves: [openGrove(region, natural, 0)] });
  return new DigWork(worksite, { base, strata, jobs: [hut, well, hedge], clock: () => 1000 });
}
const wood = (n: number) => (w: Worksite): Worksite => ({ ...w, bag: changeWare(w.bag, WARE.wood, n) });

describe('Aufträge der Leute am Werkort', () => {
  it('nimmt nur, was fehlt, und schließt erst ab, wenn alles stimmt', () => {
    const work = start(wood(4));
    expect(work.finish(hut)).toBeNull();
    const deed = work.bring(hut)!;
    expect(deed).toEqual({ kind: 'brought', job: 'first-hut', wares: 4 });
    expect(deedHint(deed)).toBe('4 Waren abgegeben.');
    expect(work.bring(hut)).toBeNull();
    expect(goodsLeft(hut.job, work.jobRecord('first-hut'))).toEqual([{ key: 'wood', name: 'Holz', count: 6 }]);
    const later = new DigWork(wood(9)(work.snapshot()), { base, strata, jobs: [hut], clock: () => 1000 });
    expect(later.bring(hut)).toMatchObject({ wares: 6 });
    expect(amountOf(later.bag.wares, WARE.wood)).toBe(3);
    expect(broughtTo(later.jobRecord('first-hut'))).toEqual({ wood: 10 });
    const done = later.finish(hut)!;
    expect(done.kind).toBe('helped');
    expect(questDeeds([done])).toEqual([{ name: 'helped:first-hut', count: 1 }]);
    expect(later.finish(hut)).toBeNull();
    expect(later.bring(hut)).toBeNull();
    expect(later.snapshot().jobs).toEqual([{ id: 'first-hut', done: true, brought: [[WARE.wood, 10]] }]);
  });

  it('nimmt zuerst aus dem Beutel und den Rest aus dem Lager', () => {
    const work = start(wood(4));
    const asked: number[] = [];
    const depot = { count: () => 100, take: (_key: string, n: number) => (asked.push(n), n) };
    expect(work.bring(hut, depot)).toMatchObject({ wares: 10 });
    expect(asked).toEqual([6]);
    expect(broughtTo(work.jobRecord('first-hut'))).toEqual({ wood: 10 });
  });

  it('nimmt gegrabenen Kalkstein und lässt den Rest unter einer Ware im Beutel', () => {
    const work = start((w) => ({ ...w, bag: changeMaterial(w.bag, LIMESTONE, 13 * UNITS_PER_WARE + 7) }));
    expect(work.bring(well)).toMatchObject({ wares: 12 });
    expect(amountOf(work.bag.materials, LIMESTONE)).toBe(UNITS_PER_WARE + 7);
  });

  it('hält den Boden eines fertigen Auftrags fest', () => {
    const work = start((w) => ({ ...wood(10)(w), jobs: [{ id: 'first-hut', done: true, brought: [] }] }));
    const mid = { x: 8 * CELL_M, z: 8 * CELL_M };
    const dig: WorkInput = { dig: true, dump: null, aim: mid, feet: { x: mid.x - 3, z: mid.z } };
    expect(work.step(0.05, dig)).toEqual([{ kind: 'refused', reason: 'job' }]);
    expect(work.cm(8, 8)).toBe(1000);
    // Tief daneben graben: Der Platz rutscht nicht nach.
    const beside: WorkInput = { ...dig, aim: { x: 14 * CELL_M, z: 8 * CELL_M }, feet: { x: 14 * CELL_M + 3, z: 8 * CELL_M } };
    for (let n = 0; n < 400; n++) work.step(0.05, beside);
    expect(work.cm(14, 8)).toBeLessThan(960);
    for (const { i, j } of jobPoints(hut)) expect(work.cm(i, j)).toBe(1000);
  });

  it('stellt keine Werkbank auf den Platz eines Auftrags', () => {
    const work = start(wood(10));
    const feet = { x: 8 * CELL_M, z: 8 * CELL_M };
    expect(work.build('bench', feet, 0)).toEqual({ kind: 'noRoom', reason: 'blocked' });
  });

  it('pflanzt an der Hecke Fichten, auch wenn man mehr Buchen hat', () => {
    const work = start((w) => ({ ...w, gear: changeSaplings(changeSaplings(w.gear, 1, 5), 2, 1) }));
    const aim = { x: 10 * CELL_M, z: 32 * CELL_M };
    const plant: WorkInput = { dig: false, dump: 'sapling', aim, feet: { x: aim.x - 3, z: aim.z } };
    expect(work.step(0.05, plant)).toEqual([{ kind: 'planted', i: 10, j: 32, species: 2 }]);
    expect(saplingsOf(work.gear, 2)).toBe(0);
    expect(work.checkSite(hedge).needs[0]!.have).toBe(1);
  });

  it('kennt Abstand und Platz der Figur auch gedreht', () => {
    expect(jobDistance(well, { x: 18 * CELL_M, z: 6 * CELL_M })).toBe(0);
    const at = giverSpot(well);
    expect(jobDistance(well, at)).toBeGreaterThan(1);
    expect(jobDistance(well, at)).toBeLessThan(5);
  });
});
