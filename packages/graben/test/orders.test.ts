import { MATERIALS, flat, toCm, type FirmBand, type HeightField, type OrderPoint, type Strata } from '@brett-und-blatt/gelaende';
import { createWorksite, loadWorksite, saveWorksite, type Worksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { DigWork, planTargets, type OrderJob, type WorkPlace } from '../src';

const [SOIL] = MATERIALS.map((m) => m.id) as [number];
const WORLD = { ground: 1, strata: 1 };
const strata: Strata = { version: 1, bands: (): FirmBand[] => [{ material: SOIL, bottom: -5000 }] };
const base: HeightField = { cm: () => toCm(10), surface: () => null, revision: () => 0 };
const place = (extra: Partial<WorkPlace> = {}): WorkPlace => ({ base, strata, land: { world: WORLD }, clock: () => 0, ...extra });
const IDLE = { dig: false, dump: null, aim: null, feet: { x: 0, z: 0 } };

const cut = (work: DigWork) => work.giveOrder(planTargets(work, { kind: 'flat', a: { i: 2, j: 2 }, b: { i: 5, j: 4 }, step: -2 })!)!;
const dam = (work: DigWork) => work.giveOrder(planTargets(work, { kind: 'dump', a: { i: 12, j: 2 }, b: { i: 16, j: 6 }, step: 2 })!)!;

/** Boden über alle offenen Kacheln und alle Haufen, als Abweichung vom unberührten Stand. */
function balance(work: DigWork): number {
  let sum = work.soil.reduce((n, h) => n + h[3], 0);
  for (const { region: r } of work.snapshot().pits) {
    for (let j = r.tz * 32; j < (r.tz + r.th) * 32; j++) for (let i = r.tx * 32; i < (r.tx + r.tw) * 32; i++) sum += work.cm(i, j) - toCm(10);
  }
  return sum;
}

function run(work: DigWork, limit = 20_000): OrderJob[] {
  const jobs: OrderJob[] = [];
  for (let n = 0; n < limit; n++) {
    const job = work.workOrder();
    if (job) jobs.push(job);
    work.step(0.05, IDLE);
    if (!job && work.sliding === 0 && !work.nextOrderJob()) break;
  }
  return jobs;
}

const reload = (work: DigWork, extra: Partial<WorkPlace> = {}): DigWork => {
  const loaded = loadWorksite(saveWorksite(work.snapshot()), WORLD);
  if (!loaded.ok) throw new Error(loaded.reason);
  return new DigWork(loaded.worksite as Worksite, place(extra));
};

describe('Geländeaufträge abarbeiten', () => {
  it('trägt ab, schüttet den Aushub als Damm und verliert dabei nichts', () => {
    const work = new DigWork(createWorksite('ich'), place());
    const a = cut(work);
    expect(work.orderState(a.id)).toBe('no-destination');
    expect(work.workOrder()).toBeNull();
    const b = dam(work);
    expect(work.orderState(a.id)).toBe('ready');
    for (let n = 0; n < 40; n++) {
      work.workOrder();
      work.step(0.05, IDLE);
      expect(balance(work)).toBe(0);
    }
    run(work);
    expect(work.orderState(a.id)).toBe('done');
    expect(balance(work)).toBe(0);
    // Der Damm ist größer als der Einschnitt: Er wartet auf Erde.
    expect(work.orderState(b.id)).toBe('no-material');
    expect(work.soil).toEqual([]);
  });

  it('kommt nach dem Neuladen mitten im Auftrag zum selben Ergebnis', () => {
    const start = (): DigWork => {
      const work = new DigWork(createWorksite('ich'), place());
      cut(work);
      dam(work);
      return work;
    };
    const straight = start();
    run(straight);
    const broken = start();
    run(broken, 25);
    expect(broken.soil.length + broken.sliding).toBeGreaterThan(0);
    const again = reload(broken);
    run(again);
    expect(again.snapshot().pits.map((p) => p.columns)).toEqual(straight.snapshot().pits.map((p) => p.columns));
    expect(again.soil).toEqual(straight.soil);
  });

  it('ruht bei Pause, ohne passenden Stoff und an gesperrten Punkten', () => {
    const work = new DigWork(createWorksite('ich'), place());
    const a = cut(work);
    const targets: OrderPoint[] = flat({ i0: 12, j0: 2, i1: 12, j1: 2 }, toCm(10.4));
    const sand = work.giveOrder(targets)!;
    work.changeOrder(a.id, { paused: true });
    expect(work.orderState(a.id)).toBe('paused');
    expect(work.orderState(sand.id)).toBe('no-material');
    const shut = new DigWork(work.snapshot(), place({ mayChange: () => false }));
    shut.changeOrder(a.id, { paused: false });
    expect(shut.orderState(a.id)).toBe('blocked');
    expect(shut.workOrder()).toBeNull();
  });

  it('plant für mehrere zugleich und führt einen geplanten Handgriff nur aus, soweit er noch geht', () => {
    const work = new DigWork(createWorksite('ich'), place());
    const a = cut(work);
    const b = dam(work);
    const all = { soil: work.soil, free: () => true };
    const first = work.nextOrderJob(all)!;
    expect(first).toEqual(work.nextOrderJob());
    const second = work.nextOrderJob({ ...all, free: (_kind, i, j) => i !== first.i || j !== first.j })!;
    expect([second.kind, second.i === first.i && second.j === first.j]).toEqual(['dig', false]);
    expect(work.workOrder(second)).toEqual(second);
    expect(work.soil[0]![3]).toBe(second.units);
    // Wer nur trägt, bekommt nur Schüttungen, und nur aus den genannten Haufen.
    const carries = (kind: OrderJob['kind']): boolean => kind === 'dump';
    expect(work.nextOrderJob({ soil: [], free: carries })).toBeNull();
    const dump = work.nextOrderJob({ soil: work.soil, free: carries })!;
    expect(dump.kind).toBe('dump');
    expect(work.workOrder(dump)).toEqual(dump);
    // Der Haufen ist leer, der Auftrag weg oder pausiert: Der alte Plan gilt nicht mehr.
    expect(work.soil).toEqual([]);
    expect(work.workOrder(dump)).toBeNull();
    work.changeOrder(a.id, { paused: true });
    expect(work.workOrder(first)).toBeNull();
    work.changeOrder(a.id, { paused: false });
    work.cancelOrder(b.id);
    expect(work.workOrder(first)).toBeNull();
    expect(balance(work)).toBe(0);
  });

  it('lässt niemanden unter einem Baum arbeiten, der nicht fällt', () => {
    const work = new DigWork(createWorksite('ich'), place({ wildOn: (i, j) => (i === 3 && j === 3 ? [{ x: 60, z: 60, species: 0 }] : []) }));
    cut(work);
    dam(work);
    const job = work.nextOrderJob({ soil: [], free: (kind) => kind !== 'fell' })!;
    expect([job.kind, job.i === 3 && job.j === 3]).toEqual(['dig', false]);
    expect(work.workOrder({ ...job, i: 3, j: 3 })).toBeNull();
  });

  it('kennt die Kacheln neben offenem Land', () => {
    const work = new DigWork(createWorksite('ich'), place());
    expect(work.nearLand(0, 0)).toBe(false);
    cut(work);
    expect([work.nearLand(0, 0), work.nearLand(2, 0), work.nearLand(3, 0)]).toEqual([true, true, false]);
  });

  it('fällt zuerst den Baum auf der Fläche und legt das Holz daneben', () => {
    const extra: Partial<WorkPlace> = { wildOn: (i, j) => (i === 3 && j === 3 ? [{ x: 60, z: 60, species: 0 }] : []) };
    const work = new DigWork(createWorksite('ich'), place(extra));
    cut(work);
    dam(work);
    const jobs = run(work);
    expect(jobs[0]!.kind).toBe('fell');
    expect(jobs.filter((j) => j.kind === 'fell').length).toBeGreaterThan(1);
    expect(work.heaps).toHaveLength(1);
    expect(work.snapshot().wild).toHaveLength(1);
    expect(jobs.some((j) => j.kind === 'dig' && j.i === 3 && j.j === 3)).toBe(true);
  });
});
