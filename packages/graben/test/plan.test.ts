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
