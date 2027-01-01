/**
 * Bänder über den Rand (`docs/plaene/fabrik/grundriss.md`, E4) im Rechenkern: Die Linie mit dem Fahrzeug „Band“ zwischen zwei
 * Übergaben trägt so viel wie ein gewöhnliches Band, rechnet wie die Vergleichsrechnung und übersteht Laden und Nachholen.
 * Mit 27 Waren je Fahrzeug trüge sie auch eine schnelle Bahn; die gibt es im Gelände nicht.
 */
import { describe, expect, it } from 'vitest';
import {
  BUILDING, KERNEL_VERSION, MIN_TRAVEL_TICKS, TICKS_PER_MINUTE, VEHICLE_LOADS, WARE, advanceFactory, bandSpec, applyFactoryCommand, catchUp, createFactory, createSite,
  factoryFingerprint, loadFactory, saveFactory, timetableOf,
} from '../src';
import type { Factory, RouteSpec, Tier } from '../src';
import { waresInto } from '../src/plan';
import { bookedGoods, builder, countGoods, testSite } from '../src/testing';
import { compareWithOracle } from './helfer';

const MIN = TICKS_PER_MINUTE;
const BAND = bandSpec({ to: 2, ware: WARE.grain, from: 1, stop: 1 });
/** Kleinste Ladungen, bei denen zwölf Fahrzeuge die einfache und die schnelle Bahn tragen. */
const LOAD: Record<Tier, number> = { 1: 14, 2: 27 };
const BELT = { 1: 120, 2: 240 } as const;

const link = (ware: number, load: number, more: Partial<RouteSpec> = {}): RouteSpec =>
  ({ to: 2, ware, capacity: load, travelTicks: MIN_TRAVEL_TICKS, vehicles: BAND.vehicles, partial: true, from: 1, stop: 1, vehicle: BAND.vehicle, ...more });

/** Zwei Plätze zu 56 Feldern. Haus 1 ist auf beiden die Übergabe am zugewandten Rand. */
function twoPlots(tier: Tier, wares: readonly number[], lines: readonly RouteSpec[]): Factory {
  const spec = testSite(56, 56, { stockLimit: 1_000_000 });
  const goods = Object.fromEntries(wares.map((ware) => [ware, 500_000]));
  const factory = createFactory([createSite(spec, goods), createSite({ ...spec, id: 2 })]);
  const [west, east] = [builder(factory.sites[0]!), builder(factory.sites[1]!)];
  west.place('handover-out', 54, 10);
  east.place('handover-in', 0, 10);
  wares.forEach((ware, n) => {
    west.place('yard', 40, 10 + 4 * n, ware);
    if (n > 0) west.belt([[43, 10 + 4 * n], [46, 10 + 4 * n], [46, 11]], 3, tier);
  });
  if (wares.length > 1) {
    west.place('merger', 46, 10);
    west.belt([[43, 10], [45, 10]], undefined, tier);
    west.belt([[47, 10], [53, 10]], undefined, tier);
  } else west.belt([[43, 10], [53, 10]], undefined, tier);
  east.belt([[1, 10], [9, 10]], undefined, tier);
  east.place('target', 10, 10);
  for (const route of lines) {
    const result = applyFactoryCommand(factory, { site: 1, command: { kind: 'route', route } });
    if (!result.ok) throw new Error(result.reason);
  }
  return factory;
}

/** Dieselbe Strecke als gewöhnliches Band auf einem einzigen Platz. */
function plainBelt(tier: Tier): Factory {
  const factory = createFactory([createSite(testSite(56, 56, { stockLimit: 1_000_000 }), { [WARE.grain]: 500_000 })]);
  const { place, belt } = builder(factory.sites[0]!);
  place('yard', 10, 10, WARE.grain);
  belt([[13, 10], [39, 10]], undefined, tier);
  place('target', 40, 10);
  return factory;
}

const arrived = (factory: Factory, ware: number = WARE.grain): number => factory.sites.at(-1)!.delivered[ware]!;
/** Waren je Minute über zehn Minuten, nachdem alles angelaufen ist. */
function rate(factory: Factory, ware: number = WARE.grain): number {
  advanceFactory(factory, 10 * MIN);
  const before = arrived(factory, ware);
  advanceFactory(factory, 20 * MIN);
  return (arrived(factory, ware) - before) / 10;
}
/** Takt der ersten Lieferung am Ziel. */
function first(factory: Factory): number {
  for (let tick = 1; tick <= 5 * MIN; tick++) {
    advanceFactory(factory, tick);
    if (arrived(factory) > 0) return tick;
  }
  return Infinity;
}
const reload = (factory: Factory): Factory => {
  const loaded = loadFactory(factory.sites.map((s) => s.spec), saveFactory(factory));
  if (!loaded.ok) throw new Error(loaded.reason);
  return loaded.factory;
};
const balance = (factory: Factory): number[] => {
  const booked = bookedGoods(factory);
  return countGoods(factory).map((n, ware) => n - booked[ware]!);
};

describe('Übergabeband: Durchsatz', () => {
  it('ist im Katalog, was hier gerechnet wird', () => {
    expect(BAND).toEqual(link(WARE.grain, LOAD[1]));
    expect([BAND.vehicles, VEHICLE_LOADS[BAND.vehicle! - 1]!.key, VEHICLE_LOADS.length]).toEqual([12, 'belt', BAND.vehicle]);
  });

  it.each([1, 2] as const)('hält mit genug Ladung mit einer Bahn der Stufe %i mit', (tier) => {
    expect(rate(plainBelt(tier))).toBe(BELT[tier]);
    expect(rate(twoPlots(tier, [WARE.grain], [link(WARE.grain, LOAD[tier])]))).toBe(BELT[tier]);
  });

  it('bleibt mit der Ladung eines Esels unter einer einfachen Bahn', () => {
    expect(rate(twoPlots(1, [WARE.grain], [link(WARE.grain, 10)]))).toBe(90);
  });

  it('liefert die erste Ware erst nach der Mindestfahrzeit von 40 Sekunden', () => {
    const [plain, across] = [first(plainBelt(1)), first(twoPlots(1, [WARE.grain], [link(WARE.grain, LOAD[1])]))];
    expect([plain, across]).toEqual([271, 1001]);
  });

  it('trägt ein gemischtes Band nur mit einer Linie je Ware; ohne sie verstopft das Übergabelager', () => {
    const wares = [WARE.grain, WARE.wood];
    const both = twoPlots(1, wares, wares.map((ware) => link(ware, LOAD[1])));
    advanceFactory(both, 10 * MIN);
    const before = wares.map((ware) => arrived(both, ware));
    advanceFactory(both, 20 * MIN);
    const each = wares.map((ware, n) => (arrived(both, ware) - before[n]!) / 10);
    const one = twoPlots(1, wares, [link(WARE.grain, LOAD[1])]);
    expect(each).toEqual([60, 60]);
    advanceFactory(one, 30 * MIN);
    const stuck = arrived(one);
    advanceFactory(one, 40 * MIN);
    expect(arrived(one)).toBe(stuck);
    expect(one.sites[0]!.buildings.get(1)!.input[WARE.wood]).toBe(60);
  });
});

describe('Übergabeband: Rechnen und Spielstand', () => {
  const build = (): Factory => twoPlots(1, [WARE.grain], [link(WARE.grain, LOAD[1])]);

  it('rechnet wie die Vergleichsrechnung, lädt mitten in der Fahrt und holt genau nach', () => {
    expect(compareWithOracle(build(), 3 * MIN, 97)).toBeNull();
    const factory = build();
    const start = balance(factory);
    advanceFactory(factory, 5 * MIN + 7);
    const [loaded, away] = [reload(factory), reload(factory)];
    advanceFactory(factory, 65 * MIN + 7);
    advanceFactory(loaded, 65 * MIN + 7);
    expect(factoryFingerprint(loaded)).toBe(factoryFingerprint(factory));
    const caught = catchUp(away, 60 * MIN);
    expect(caught.estimated).toBe(0);
    expect(factoryFingerprint(caught.factory)).toBe(factoryFingerprint(factory));
    expect(balance(factory)).toEqual(start);
  });

  it('ist für einen älteren Kern ein neuerer Stand, kein beschädigter, und fährt in der offenen Welt keine Wagen', () => {
    const factory = build();
    const specs = factory.sites.map((s) => s.spec);
    const saved = saveFactory(factory);
    const head = JSON.parse(saved.kopf!) as { kernel: number };
    expect(head.kernel).toBe(KERNEL_VERSION);
    // Ein Kern, der dieses Fahrzeug nicht kennt, liest zuerst die Nummer im Kopf.
    const foreign = { ...saved, verkehr: saved.verkehr!.replace(`,${BAND.vehicle}]`, `,${VEHICLE_LOADS.length + 1}]`) };
    expect(foreign.verkehr).not.toBe(saved.verkehr);
    expect(loadFactory(specs, foreign)).toEqual({ ok: false, reason: 'size' });
    expect(loadFactory(specs, { ...foreign, kopf: JSON.stringify({ ...head, kernel: KERNEL_VERSION + 1 }) })).toEqual({ ok: false, reason: 'newer' });
    expect(timetableOf(factory).entries).toEqual([]);
  });

  it('merkt sich Waren, die auf einer Bahn ankommen können, auch durch Weichen und Sortierweichen', () => {
    const factory = twoPlots(1, [WARE.grain, WARE.wood], []);
    const [site] = factory.sites;
    expect(waresInto(site!, 1)).toEqual([WARE.grain, WARE.wood]);
    const { place, belt } = builder(site!);
    place('yard', 2, 30, WARE.grain);
    place('sorter', 10, 31, WARE.grain);
    place('merger', 7, 31);
    place('yard', 6, 25, WARE.wood);
    place('target', 20, 31);
    place('target', 10, 40);
    belt([[5, 31], [6, 31]]);
    belt([[7, 28], [7, 30]]);
    belt([[8, 31], [9, 31]]);
    belt([[11, 31], [19, 31]]);
    belt([[10, 32], [10, 39]]);
    const at = (x: number, y: number): number => site!.owner[y * 56 + x]!;
    expect([waresInto(site!, at(7, 31)), waresInto(site!, at(20, 31)), waresInto(site!, at(10, 40))]).toEqual([[WARE.grain, WARE.wood], [WARE.grain], [WARE.wood]]);
    expect(site!.buildings.get(at(10, 31))!.type.id).toBe(BUILDING.sorter);
  });
});
