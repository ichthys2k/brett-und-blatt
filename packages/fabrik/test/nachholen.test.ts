import { describe, expect, it } from 'vitest';
import {
  TICKS_PER_MINUTE, WARE, advanceFactory, advanceOne, applyFactoryCommand, catchUp, createFactory, createSite, factoryFingerprint,
  loadFactory, saveFactory, siteOf,
} from '../src';
import type { Factory } from '../src';
import { bookedGoods, buildChain, buildRing, builder, countGoods, largeFactory, randomSite, testSite, wildFactory } from '../src/testing';
import { compareWithOracle } from './helfer';

const HOUR = 60 * TICKS_PER_MINUTE;
const copy = (factory: Factory): Factory => {
  const loaded = loadFactory(factory.sites.map((s) => s.spec), saveFactory(factory));
  if (!loaded.ok) throw new Error(loaded.reason);
  return loaded.factory;
};
/** Nur schätzen: Das Budget der genauen Rechnung gilt als verbraucht, das der Schätzung nie. */
const GUESS = { spent: () => 0.6 };
/** Was da ist, ohne was laut Buchführung da sein müsste. Muss immer gleich bleiben. */
const balance = (factory: Factory): number[] => {
  const booked = bookedGoods(factory);
  return countGoods(factory).map((n, ware) => n - booked[ware]!);
};
/** Abweichung je Lager und je Ware im Bestand, als Anteil dessen, was hineinpasst. */
function deviations(a: Factory, b: Factory): number[] {
  const sum = (list: number[]): number => list.reduce((x, y) => x + y, 0);
  return a.sites.flatMap((site) => {
    const other = siteOf(b, site.id)!;
    const stores = [...site.buildings.values()].filter((s) => s.type.kind === 'store')
      .map((s) => Math.abs(sum(s.input) - sum(other.buildings.get(s.id)!.input)) / s.type.capacity!);
    const stock = site.stock.map((n, ware) => [n, other.stock[ware]!] as const).filter(([n, m]) => n > 0 || m > 0);
    return [...stores, ...stock.map(([n, m]) => Math.abs(n - m) / site.spec.stockLimit)];
  });
}

/** Quellen füllen ein Lager mit Korn oder Holz, mit `drain` holt eine Mühle das Korn wieder heraus. */
function storeFactory(content: number, sources: ('field' | 'woodlot')[], drain: boolean): Factory {
  const site = createSite(testSite(24, 12));
  const { place, belt } = builder(site);
  sources.forEach((key, i) => {
    place(key, 0, 3 * i);
    belt([[2, 3 * i], [5, 3 * i], [5, 1], [6, 1]].filter(([x, y], n, all) => n === 0 || x !== all[n - 1]![0] || y !== all[n - 1]![1]) as [number, number][]);
  });
  place('store', 7, 0);
  if (drain) {
    place('mill', 13, 0);
    place('target', 19, 0);
    belt([[9, 0], [12, 0]]);
    belt([[15, 0], [18, 0]]);
  }
  const store = [...site.buildings.values()].find((b) => b.type.kind === 'store')!;
  store.input[WARE.grain] = content;
  return createFactory([site]);
}

/** Zwei Orte: Ketten in beiden, Korn fährt von einem zum anderen. */
function shippingFactory(): Factory {
  const sites = [1, 2].map((id) => createSite({ ...testSite(40, 24, { stockLimit: 200 }), id }));
  for (const site of sites) {
    buildChain(site, 0, 0);
    buildRing(site, 16, 0, 1);
  }
  const [from, to] = [builder(sites[0]!, 0, 14), builder(sites[1]!, 0, 14)];
  from.place('field', 0, 0);
  from.place('yard', 6, 0);
  from.belt([[2, 0], [5, 0]]);
  to.place('yard', 0, 0, WARE.grain);
  to.place('mill', 8, 0);
  to.place('target', 14, 0);
  to.belt([[3, 0], [7, 0]]);
  to.belt([[10, 0], [13, 0]]);
  const factory = createFactory(sites);
  const route = { to: 2, ware: WARE.grain, capacity: 30, travelTicks: 1000 };
  expect(applyFactoryCommand(factory, { site: 1, command: { kind: 'route', route } }).ok).toBe(true);
  return factory;
}

describe('Nachholen mit Wiederholungen', () => {
  it('gleicht in 400 Zufallsfabriken der genauen Rechnung bis auf die letzte Ware', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const { site, random } = randomSite(seed);
      const exact = createFactory([site]);
      advanceFactory(exact, random(4000));
      const jumped = copy(exact);
      const ticks = [1 + random(3000), HOUR / 2 + random(1000), 8 * HOUR][seed % 3]!;
      advanceFactory(exact, site.tick + ticks);
      const result = catchUp(jumped, ticks);
      expect(result.estimated).toBe(0);
      expect(factoryFingerprint(result.factory), `Startwert ${seed}`).toBe(factoryFingerprint(exact));
    }
  });

  it('stimmt mit Weichen, Kreisen, Lagern und Zügen zwischen vier Orten', () => {
    const { factory } = wildFactory(9);
    const jumped = copy(factory);
    advanceFactory(factory, 2 * HOUR);
    expect(factoryFingerprint(catchUp(jumped, 2 * HOUR).factory)).toBe(factoryFingerprint(factory));
  });

  it('stimmt beim Versand zwischen zwei Orten, auch mitten in der Fahrt', () => {
    for (const lead of [0, 777, 5000]) {
      const exact = shippingFactory();
      advanceFactory(exact, lead);
      const jumped = copy(exact);
      advanceFactory(exact, lead + 8 * HOUR + 123);
      const { factory } = catchUp(jumped, 8 * HOUR + 123);
      expect(factoryFingerprint(factory)).toBe(factoryFingerprint(exact));
      expect(factory.sites[1]!.delivered[WARE.flour]).toBeGreaterThan(1000);
    }
  });

  it('füllt Lager bis zum Rand und leert sie bis zum Boden', () => {
    for (const [content, sources, drain, minutes, expected] of [
      [0, ['field'], false, 480, 100], [0, ['field'], false, 2, null], [99, ['field'], false, 60, 100], [100, ['field'], true, 480, null],
      [100, [], true, 480, 0], [60, [], true, 1, null], [100, ['woodlot'], false, 60, 100],
    ] as const) {
      const exact = storeFactory(content, [...sources], drain);
      const jumped = copy(exact);
      advanceFactory(exact, minutes * TICKS_PER_MINUTE);
      const { factory } = catchUp(jumped, minutes * TICKS_PER_MINUTE);
      expect(factoryFingerprint(factory)).toBe(factoryFingerprint(exact));
      const store = [...factory.sites[0]!.buildings.values()].find((b) => b.type.kind === 'store')!;
      if (expected !== null) expect(store.input.reduce((a, b) => a + b, 0)).toBe(expected);
    }
  });

  it('spart dabei fast die ganze Arbeit und holt auch einen Monat nach', () => {
    const site = createSite(testSite(32, 12));
    buildChain(site, 0, 0);
    buildRing(site, 16, 0, 2);
    const start = createFactory([site]);
    const { factory, parts } = catchUp(start, 30 * 24 * HOUR);
    expect(parts).toBeGreaterThan(1);
    expect(factory.sites[0]!.tick).toBe(30 * 24 * HOUR);
    // 12 Mutscheln je Minute, der Anlauf fehlt.
    expect(factory.sites[0]!.delivered[WARE.mutschel]).toBeGreaterThan(12 * 60 * 24 * 30 - 40);
  });

  it('lässt nach dem Sprung einen Zustand zurück, mit dem die Vergleichsrechnung gleich weiterrechnet', () => {
    expect(compareWithOracle(catchUp(shippingFactory(), 8 * HOUR).factory, 3000, 50)).toBeNull();
    for (let seed = 1; seed <= 12; seed++) {
      const start = createFactory([randomSite(seed).site]);
      expect(compareWithOracle(catchUp(start, 8 * HOUR).factory, 600, 20), `Startwert ${seed}`).toBeNull();
    }
  });

  it('tut bei null oder negativer Zeit nichts', () => {
    const factory = shippingFactory();
    advanceFactory(factory, 500);
    const before = factoryFingerprint(factory);
    for (const ticks of [0, -5000]) expect(factoryFingerprint(catchUp(factory, ticks).factory)).toBe(before);
  });

  it('nimmt einen Ort, der schon weiter gerechnet hat, mit', () => {
    const [exact, ahead] = [shippingFactory(), shippingFactory()];
    advanceFactory(exact, 400 + HOUR);
    advanceFactory(ahead, 400);
    advanceOne(ahead, ahead.sites[0]!, 1100);
    expect(factoryFingerprint(catchUp(ahead, HOUR).factory)).toBe(factoryFingerprint(exact));
  });
});

describe('Nachholen, wenn das Budget nicht reicht', () => {
  it('schätzt mindestens 99 von 100 Lagern auf 5 Prozent genau und verliert keine Ware', () => {
    const all: number[] = [];
    for (let seed = 1; seed <= 300; seed++) {
      const { site, random } = randomSite(seed);
      const start = createFactory([site]);
      advanceFactory(start, 200 + random(4000));
      const ticks = [2, 5, 8][seed % 3]! * HOUR;
      const guessed = catchUp(copy(start), ticks, GUESS);
      expect(balance(guessed.factory), `Startwert ${seed}`).toEqual(balance(start));
      all.push(...deviations(catchUp(start, ticks).factory, guessed.factory));
    }
    const { factory } = wildFactory(6);
    const guessed = catchUp(copy(factory), 3 * HOUR, GUESS);
    expect(guessed.estimated).toBe(guessed.parts);
    const wild = deviations(catchUp(factory, 3 * HOUR).factory, guessed.factory);
    const bad = (list: number[]): number => list.filter((d) => d > 0.05).length;
    console.log(`Schätzung: ${bad(all)} von ${all.length} (Zufall) und ${bad(wild)} von ${wild.length} (wild) Füllständen über 5 Prozent`);
    expect(bad(wild) / wild.length).toBeLessThan(0.01);
    expect(bad(all) / all.length).toBeLessThan(0.01);
  });

  it('kommt mit einem Budget nach Arbeit statt nach der Uhr immer zum selben Ergebnis', () => {
    const run = (limit: number) => {
      let work = 0;
      const result = catchUp(largeFactory(), 8 * HOUR, { spent: (done) => (work = done) / limit });
      return { work, estimated: result.estimated, saved: saveFactory(result.factory) };
    };
    const tight = run(200_000);
    expect(tight.estimated).toBeGreaterThan(0);
    expect(run(200_000)).toEqual(tight);
    const wide = run(1e9);
    expect(wide).toMatchObject({ estimated: 0 });
    expect(wide.work).toBeGreaterThan(tight.work);
    expect(wide.saved).toEqual(saveFactory(catchUp(largeFactory(), 8 * HOUR).factory));
  });

  it('endet mit jedem Budget in einem gültigen Zustand zur richtigen Zeit', () => {
    for (const budget of [0, 1, 7, 60, 400]) {
      for (const start of [shippingFactory(), storeFactory(50, ['field'], true), createFactory([randomSite(budget + 5).site])]) {
        const expected = balance(start);
        const stock = start.sites.map((s) => [...s.stock]);
        const siteIndex = (id: number): number => start.sites.findIndex((s) => s.id === id);
        let asked = 0;
        const { factory } = catchUp(start, 8 * HOUR, { spent: () => (budget === 0 ? 1 : asked++ / budget) });
        expect(factory.sites.every((s) => s.tick === 8 * HOUR)).toBe(true);
        expect(balance(factory)).toEqual(expected);
        for (const s of factory.sites) {
          for (const list of [s.delivered, s.produced, s.consumed]) expect(list.every((n) => Number.isSafeInteger(n) && n >= 0)).toBe(true);
          expect(s.stock.every((n, ware) => n >= 0 && n <= Math.max(s.spec.stockLimit, stock[siteIndex(s.id)]![ware]!))).toBe(true);
          for (const b of s.buildings.values()) if (b.type.kind === 'store') expect(b.input.reduce((x, y) => x + y, 0)).toBeLessThanOrEqual(b.type.capacity!);
        }
        expect(compareWithOracle(factory, 400, 20)).toBeNull();
      }
    }
  });
});
