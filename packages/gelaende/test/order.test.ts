import { describe, expect, it } from 'vitest';
import {
  DigSite, HEIGHT_MIN, MATERIALS, MAX_OPEN_ORDERS, MAX_ORDER_POINTS, ORDER_STEP, checkOrder, flat, freezeGround, openWork, orderProgress,
  ramp, withBatter, type MaterialId, type OrderPoint, type Region, type Strata, type TerrainOrder,
} from '../src';

const REGION: Region = { id: 'platz', layer: 'group', owner: 'g1', tx: -1, tz: -1, tw: 2, th: 2 };
const SOIL = 1;
const SAND = 3;
const MIXED: Strata = { version: 1, bands: (_i, _j, g) => [{ material: 1, bottom: g - 60 }, { material: 2, bottom: g - 200 }, { material: 4, bottom: HEIGHT_MIN }] };
const SANDY: Strata = { version: 1, bands: () => [{ material: 7, bottom: HEIGHT_MIN }] };
const FLAT = freezeGround(REGION, () => 10);
/** Höchstens 60 cm je 2 m, also flacher als jede Böschung. */
const HILLS = freezeGround(REGION, (x, z) => 10 + Math.abs(((x + 200) % 40) - 20) * 0.3 + Math.abs(((z + 200) % 28) - 14) * 0.15);

const order = (targets: readonly OrderPoint[], over: Partial<TerrainOrder> = {}): TerrainOrder =>
  ({ id: 'a', origin: 'manual', ref: '', by: '', prio: 1, paused: false, done: false, dumpMaterials: [], targets, walled: [], ...over });
const siteOn = (ground = FLAT, strata = MIXED, holds?: (i: number, j: number) => boolean) => new DigSite(REGION, ground, strata, undefined, holds);
const square = { i0: -2, j0: -2, i1: 2, j1: 2 };

/** Führt `openWork` Runde für Runde aus und gibt je Stoff zurück, was netto dazugekommen ist. */
function work(o: TerrainOrder, site: DigSite, dumpWith: MaterialId): number[] {
  const balance = MATERIALS.map(() => 0);
  let seq = 0;
  for (let round = 0; !orderProgress(o, site).done; round++) {
    expect(round).toBeLessThan(2_000);
    for (const { kind, i, j, units, material } of openWork(o, site)) {
      const base = { tick: round, seq: seq++, region: REGION.id, i, j, units };
      const moved = site.apply(kind === 'dig' ? { ...base, kind } : { ...base, kind, material: material ?? dumpWith });
      for (const [m, n] of moved) balance[m - 1]! += kind === 'dig' ? -n : n;
      site.settle();
    }
  }
  return balance;
}

/** Menge je Stoff gegenüber dem unberührten Gebiet. */
function amounts(site: DigSite, strata: Strata): number[] {
  const out = MATERIALS.map(() => 0);
  for (const [index, column] of site.state().columns) {
    for (const [m, n] of column.loose) out[m - 1]! += n;
    let from = site.groundAt(index)!;
    for (const { material, bottom } of strata.bands(0, 0, from)) {
      const to = Math.max(bottom, column.firm);
      if (to < from) out[material - 1]! -= from - to;
      from = Math.min(from, to);
    }
  }
  return out;
}

/** Feste Folge statt Zufall, damit jeder Lauf dieselben Proben hat. */
function dice(seed: number): (n: number) => number {
  let s = seed;
  return (n) => {
    s = (s * 48_271) % 2_147_483_647;
    return s % n;
  };
}

describe('Geländeaufträge: Eingabehilfen', () => {
  it('Ebene und Rampe geben geordnete Punkte, die Ecken in beliebiger Reihenfolge', () => {
    expect(flat({ i0: 1, j0: 1, i1: 0, j1: 0 }, 5)).toEqual([{ i: 0, j: 0, cm: 5 }, { i: 1, j: 0, cm: 5 }, { i: 0, j: 1, cm: 5 }, { i: 1, j: 1, cm: 5 }]);
    const line = { i0: 3, j0: 0, i1: 0, j1: 0 };
    expect(ramp(line, 0, 100, 'east').map((p) => p.cm)).toEqual([0, 33, 67, 100]);
    expect(ramp(line, 0, 100, 'west').map((p) => p.cm)).toEqual([100, 67, 33, 0]);
    expect(ramp({ i0: 0, j0: 0, i1: 0, j1: 2 }, 0, 100, 'south').map((p) => p.cm)).toEqual([0, 50, 100]);
    expect(ramp({ i0: 0, j0: 0, i1: 0, j1: 2 }, 0, 100, 'north').map((p) => p.cm)).toEqual([100, 50, 0]);
  });

  it('die Böschung läuft bis aufs Gelände und macht Damm und Einschnitt gültig', () => {
    for (const cm of [1500, 500]) {
      const bare = order(flat(square, cm));
      expect(checkOrder(bare, siteOn()).map((m) => m.kind)).toContain('steep');
      const targets = withBatter(bare.targets, siteOn());
      expect(targets.length).toBeGreaterThan(bare.targets.length);
      expect(checkOrder(order(targets), siteOn(), undefined, { region: REGION })).toEqual([]);
      for (const p of bare.targets) expect(targets).toContainEqual(p);
    }
  });

  it('die Böschung wächst nicht endlos', () => {
    const wall = { cm: (i: number) => i * 1000, surface: () => null, revision: () => 0 };
    expect(withBatter(flat(square, 0), wall).length).toBeLessThanOrEqual(MAX_ORDER_POINTS + 8);
  });
});

describe('Geländeaufträge: Prüfen', () => {
  const site = siteOn();

  it('meldet Sperren mit Grund, Gebiet, Rand, Form und Grenzen', () => {
    const blocked = (i: number) => (i === 0 ? 'water' : null);
    expect(checkOrder(order([{ i: 0, j: 0, cm: 1000 }]), site, blocked)).toEqual([{ kind: 'blocked', i: 0, j: 0, reason: 'water' }]);
    const at = (i: number) => checkOrder(order([{ i, j: 0, cm: 1000 }]), site, undefined, { region: REGION });
    expect(at(-32)).toEqual([{ kind: 'edge', i: -32, j: 0 }]);
    expect(at(32)).toEqual([{ kind: 'outside', i: 32, j: 0 }]);
    const twice = { i: 0, j: 0, cm: 1000 };
    expect(checkOrder(order([twice, twice]), site)).toEqual([{ kind: 'shape' }]);
    expect(checkOrder(order([{ ...twice, cm: 1.5 }]), site)).toEqual([{ kind: 'shape' }]);
    expect(checkOrder(order([twice], { id: 'A b' }), site)).toEqual([{ kind: 'shape' }]);
    expect(checkOrder(order(flat({ i0: 0, j0: 0, i1: 64, j1: 63 }, 1000)), site)).toEqual([{ kind: 'too-many-points' }]);
  });

  it('die Böschung darf zwischen Nachbarn gerade und schräg nur so groß sein wie beim flachsten Stoff', () => {
    expect(ORDER_STEP).toBe(Math.min(...MATERIALS.map((m) => m.looseStep)));
    const kinds = (i: number, j: number, cm: number) => checkOrder(order([{ i, j, cm }]), site).map((m) => m.kind);
    expect(kinds(0, 0, 1000 + ORDER_STEP)).toEqual([]);
    expect(kinds(0, 0, 1001 + ORDER_STEP)).toEqual(['steep']);
    const slope = order([{ i: 0, j: 0, cm: 1000 + ORDER_STEP }, { i: 1, j: 1, cm: 999 }]);
    expect(checkOrder(slope, site)).toEqual([]);
  });

  it('eine Stützmauer erlaubt die Wand nur zwischen zwei gehaltenen Punkten', () => {
    const targets = flat({ i0: 0, j0: 0, i1: 0, j1: 0 }, 600);
    const around = flat({ i0: -1, j0: -1, i1: 1, j1: 1 }, 0).map(({ i, j }) => ({ i, j }));
    expect(checkOrder(order(targets, { walled: around }), site)).toEqual([]);
    expect(checkOrder(order(targets, { walled: [{ i: 0, j: 0 }] }), site)).toHaveLength(1);
  });

  it('Überschneidung und Nachbarschaft zu offenen Aufträgen, fertige zählen nicht', () => {
    const first = order([{ i: 0, j: 0, cm: 900 }], { id: 'b' });
    const same = order([{ i: 0, j: 0, cm: 900 }]);
    expect(checkOrder(same, site, undefined, { others: [first] })).toEqual([{ kind: 'overlap', i: 0, j: 0 }]);
    expect(checkOrder(same, site, undefined, { others: [{ ...first, done: true }] })).toEqual([]);
    const beside = order([{ i: 1, j: 0, cm: 1100 }]);
    expect(checkOrder(beside, site, undefined, { others: [first] })).toEqual([{ kind: 'steep', i: 1, j: 0 }]);
    const many = Array.from({ length: MAX_OPEN_ORDERS }, (_, n) => order([], { id: `o${n}` }));
    expect(checkOrder(same, site, undefined, { others: many })).toEqual([{ kind: 'too-many-orders' }]);
  });
});

describe('Geländeaufträge: Fortschritt und offene Arbeit', () => {
  const targets = [{ i: 0, j: 0, cm: 940 }, { i: 2, j: 0, cm: 1080 }, { i: 4, j: 0, cm: 900 }, { i: 6, j: 0, cm: 1005 }, { i: 8, j: 0, cm: 1030 }];

  it('zählt Einheiten, gesperrte gesondert, mit 5 cm Spielraum', () => {
    expect(orderProgress(order(targets), siteOn(), (i) => (i === 4 ? 'building' : null)))
      .toEqual({ cutLeft: 160, fillLeft: 110, blocked: 100, points: 5, pointsDone: 1, done: false });
    expect(orderProgress(order(flat(square, 1000)), siteOn()).done).toBe(true);
    expect(orderProgress(order(targets, { done: true }), siteOn()).done).toBe(true);
  });

  it('erst Abtrag vom höchsten Überstand, dann Auftrag vom tiefsten Loch, höchstens eine Ware', () => {
    expect(openWork(order(targets), siteOn())).toEqual([
      { kind: 'dig', i: 4, j: 0, units: 25 },
      { kind: 'dig', i: 0, j: 0, units: 25 },
      { kind: 'dump', i: 2, j: 0, units: 25 },
      { kind: 'dump', i: 8, j: 0, units: 25 },
    ]);
    expect(openWork(order(targets), siteOn(), (i) => (i === 4 ? 'building' : null)).map((w) => w.i)).toEqual([0, 2, 8]);
    expect(openWork(order(targets, { paused: true }), siteOn())).toEqual([]);
    expect(openWork(order(targets, { done: true }), siteOn())).toEqual([]);
  });

  it('nennt den Stoff, soweit er feststeht', () => {
    const site = siteOn();
    site.apply({ kind: 'dump', material: SAND, tick: 0, seq: 0, region: REGION.id, i: 0, j: 0, units: 10 });
    const found = openWork(order(targets, { dumpMaterials: [SOIL] }), site);
    expect(found.map((w) => [w.i, w.material])).toEqual([[4, undefined], [0, SAND], [2, SOIL], [8, SOIL]]);
    expect(openWork(order(targets, { dumpMaterials: [SOIL, SAND] }), site).find((w) => w.i === 2)!.material).toBeUndefined();
  });
});

describe('Geländeaufträge: Zufallsproben auf dem Abbaugebiet', () => {
  it.each(Array.from({ length: 24 }, (_, n) => n + 1))('Probe %i wird fertig, ohne Verlust und in fester Reihenfolge', (seed) => {
    const roll = dice(seed);
    const ground = seed % 2 ? FLAT : HILLS;
    const strata = seed % 3 ? MIXED : SANDY;
    const i0 = roll(20) - 14;
    const j0 = roll(20) - 14;
    const rect = { i0, j0, i1: i0 + 1 + roll(5), j1: j0 + 1 + roll(5) };
    const level = ground.cm[(j0 + 32) * 64 + i0 + 32]! + roll(601) - 300;
    const shape = seed % 4 < 2 ? flat(rect, level) : ramp(rect, level, level + roll(201) - 100, (['north', 'south', 'west', 'east'] as const)[roll(4)]!);
    const o = order(withBatter(shape, siteOn(ground, strata)));
    expect(checkOrder(o, siteOn(ground, strata), undefined, { region: REGION })).toEqual([]);

    const site = siteOn(ground, strata);
    expect(openWork(o, site)).toEqual(openWork(o, siteOn(ground, strata)));
    const balance = work(o, site, 1 + roll(MATERIALS.length));
    expect(amounts(site, strata)).toEqual(balance);
    expect(orderProgress(o, site)).toMatchObject({ cutLeft: 0, fillLeft: 0, pointsDone: o.targets.length });
    const again = siteOn(ground, strata);
    work(o, again, 1);
    const repeat = siteOn(ground, strata);
    work(o, repeat, 1);
    expect(repeat.state()).toEqual(again.state());
  });

  it('auch ein Einschnitt mit Stützmauer wird fertig', () => {
    const targets = flat(square, 700);
    const walled = flat({ i0: -3, j0: -3, i1: 3, j1: 3 }, 0).map(({ i, j }) => ({ i, j }));
    const o = order(targets, { walled });
    expect(checkOrder(o, siteOn())).toEqual([]);
    const held = new Set(walled.map((p) => `${p.i},${p.j}`));
    const site = siteOn(FLAT, SANDY, (i, j) => held.has(`${i},${j}`));
    const balance = work(o, site, SOIL);
    expect(amounts(site, SANDY)).toEqual(balance);
    expect(site.cm(0, 0)).toBeLessThanOrEqual(705);
  });
});
