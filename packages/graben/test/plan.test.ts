import { MATERIALS, orderProgress, toCm, type FirmBand, type HeightField, type Strata } from '@brett-und-blatt/gelaende';
import { createWorksite, loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { DigWork, planTargets, type WorkPlace } from '../src';

const [SOIL] = MATERIALS.map((m) => m.id) as [number];
const WORLD = { ground: 1, strata: 1 };
const strata: Strata = { version: 1, bands: (): FirmBand[] => [{ material: SOIL, bottom: -5000 }] };
const base: HeightField = { cm: () => toCm(10), surface: () => null, revision: () => 0 };
const place = (extra: Partial<WorkPlace> = {}): WorkPlace => ({ base, strata, land: { world: WORLD }, ...extra });
const flatShape = { kind: 'flat', a: { i: 2, j: 2 }, b: { i: 6, j: 4 }, step: -2 } as const;

describe('Gelände planen', () => {
  it('macht aus zwei Ecken eine Ebene mit Böschung, eine Rampe und eine Kippe', () => {
    const level = planTargets(base, { ...flatShape, step: -8 })!;
    expect(level.filter((p) => p.cm === 600)).toHaveLength(15);
    expect(level.length).toBeGreaterThan(15);
    const slope = planTargets(base, { kind: 'ramp', a: { i: 0, j: 0 }, b: { i: 6, j: 1 }, step: 6 })!;
    expect(slope.find((p) => p.i === 0 && p.j === 0)!.cm).toBe(1000);
    expect(slope.find((p) => p.i === 6 && p.j === 0)!.cm).toBe(1300);
    expect(planTargets(base, { ...flatShape, kind: 'dump' })).toEqual([]);
    expect(planTargets(base, { ...flatShape, kind: 'dump', step: 2 })!.every((p) => p.cm > 1000)).toBe(true);
    expect(planTargets(base, { kind: 'flat', a: { i: 0, j: 0 }, b: { i: 100, j: 100 }, step: 0 })).toBeNull();
  });

  it('legt Aufträge an, öffnet dafür Land, pausiert sie und nimmt sie zurück, ohne den Boden zu ändern', () => {
    const work = new DigWork(createWorksite('ich'), place());
    const targets = planTargets(work, flatShape)!;
    const order = work.giveOrder(targets)!;
    expect(order.id).toBe('auftrag-1');
    expect(work.snapshot().pits.length).toBeGreaterThan(0);
    expect(orderProgress(order, work).cutLeft).toBeGreaterThan(0);
    expect(work.orderIssues(targets).map((i) => i.kind)).toContain('overlap');
    expect(work.giveOrder(targets)).toBeNull();
    work.changeOrder(order.id, { paused: true, prio: 2 });
    const loaded = loadWorksite(saveWorksite(work.snapshot()), WORLD);
    if (!loaded.ok) throw new Error(loaded.reason);
    expect(loaded.worksite.orders).toEqual([{ ...order, paused: true, prio: 2 }]);
    work.cancelOrder(order.id);
    expect(work.orders).toEqual([]);
    expect(work.cm(2, 2)).toBe(1000);
  });

  it('nimmt nichts an, wo gebaut ist oder das Land zu bleibt, und öffnet dann auch nichts', () => {
    const built = new DigWork(createWorksite('ich'), place({ mayChange: (i) => i !== 4 }));
    expect(built.orderIssues(planTargets(built, flatShape)!)[0]!.kind).toBe('blocked');
    expect(built.giveOrder(planTargets(built, flatShape)!)).toBeNull();
    const shut = new DigWork(createWorksite('ich'), place({ land: { world: WORLD, closed: () => true } }));
    expect(shut.giveOrder(planTargets(shut, flatShape)!)).toBeNull();
    expect(built.snapshot().pits).toEqual([]);
    expect(shut.snapshot().pits).toEqual([]);
  });
});

describe('Feste Höhe und nur abtragen', () => {
  const ground: HeightField = { cm: (i) => 1000 + i * 10, surface: () => null, revision: () => 0 };
  const shape = { a: { i: 0, j: 0 }, b: { i: 6, j: 2 }, step: 0, level: 21 };

  it('nimmt die feste Höhe, gleich wie hoch die Ecke liegt', () => {
    const inside = planTargets(ground, { ...shape, kind: 'flat' })!.filter((p) => p.i >= 0 && p.i <= 6 && p.j >= 0 && p.j <= 2);
    expect(inside.every((p) => p.cm === 1050)).toBe(true);
  });

  it('trägt beim Abtragen nur ab', () => {
    const targets = planTargets(ground, { ...shape, kind: 'dig', level: 20 })!;
    expect(targets.length).toBeGreaterThan(0);
    expect(targets.every((p) => p.cm < ground.cm(p.i, p.j))).toBe(true);
  });
});

describe('Anschluss an einen Auftrag', () => {
  const flatGround: HeightField = { cm: () => 1000, surface: () => null, revision: () => 0 };

  it('beginnt die Rampe auf der geplanten Höhe und lässt gemeinsame Punkte beim älteren Auftrag', () => {
    const work = new DigWork(createWorksite('w'), place());
    const pit = work.giveOrder(planTargets(work, { kind: 'flat', a: { i: 10, j: 10 }, b: { i: 14, j: 14 }, step: 0, level: 17 })!)!;
    expect(pit).toBeTruthy();
    const ramp = planTargets(work, { kind: 'ramp', a: { i: 14, j: 11 }, b: { i: 22, j: 13 }, step: 0, level: 20 })!;
    // Die Kante der Fläche bleibt beim älteren Auftrag, erst dahinter liegt die Rampe.
    expect(ramp.some((p) => p.i === 14 && p.j === 12)).toBe(false);
    expect(Math.abs(ramp.find((p) => p.i === 15 && p.j === 12)!.cm - 850)).toBeLessThan(50);
    expect(work.orderIssues(ramp)).toEqual([]);
    // Die Rampe übernimmt die Böschung, über die sie läuft; die Fläche selbst bleibt.
    expect(work.giveOrder(ramp)).toBeTruthy();
    const [kept] = work.orders;
    expect(kept!.targets.some((p) => p.i === 15 && p.j === 12)).toBe(false);
    expect(kept!.targets.filter((p) => p.i >= 10 && p.i <= 14 && p.j >= 10 && p.j <= 14)).toHaveLength(25);
    expect(planTargets(flatGround, { kind: 'flat', a: { i: 0, j: 0 }, b: { i: 2, j: 2 }, step: 0 })).toHaveLength(9);
  });
});

describe('Kippe nur für bestimmte Stoffe', () => {
  it('nimmt die Auswahl in den Auftrag mit und lässt sie beim Laden stehen', () => {
    const work = new DigWork(createWorksite('w'), place());
    expect(work.givePlan({ kind: 'dump', a: { i: 10, j: 10 }, b: { i: 11, j: 11 }, step: 2, only: 'sand' })).toBe(true);
    expect(work.orders[0]!.dumpMaterials).toEqual([3, 7]);
    const read = loadWorksite(saveWorksite(work.snapshot()), { ground: 1, strata: 1 });
    expect(read.ok && read.worksite.orders[0]!.dumpMaterials).toEqual([3, 7]);
  });
});

describe('Arbeiterzahl am Auftrag', () => {
  it('steht im Stand, und nur dann trägt er die neue Fassung', () => {
    const work = new DigWork(createWorksite('w'), place());
    expect(work.givePlan(flatShape)).toBe(true);
    const format = (): number => (JSON.parse(saveWorksite(work.snapshot())['kopf']!) as { format: number }).format;
    expect(format()).toBe(9);
    work.changeOrder(work.orders[0]!.id, { workers: 2 });
    expect(format()).toBe(10);
    const read = loadWorksite(saveWorksite(work.snapshot()), WORLD);
    expect(read.ok && read.worksite.orders[0]!.workers).toBe(2);
    work.changeOrder(work.orders[0]!.id, { workers: 0 });
    expect(format()).toBe(9);
  });
});

