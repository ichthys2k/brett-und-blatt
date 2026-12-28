import { describe, expect, it } from 'vitest';
import {
  BUILDING, TICKS_PER_MINUTE, WARE, advanceFactory, applyFactoryCommand, catchUp, createFactory, createSite, factoryFingerprint,
  lineSpec, lineState, loadFactory, perMinute, saveFactory, siteImage, siteOf,
} from '../src';
import type { Factory, FactoryCommand, RouteSpec } from '../src';
import { bookedGoods, builder, countGoods, randomFrom, testSite } from '../src/testing';
import { compareWithOracle } from './helfer';

const HOUR = 60 * TICKS_PER_MINUTE;

const copy = (factory: Factory): Factory => {
  const loaded = loadFactory(factory.sites.map((s) => s.spec), saveFactory(factory));
  if (!loaded.ok) throw new Error(loaded.reason);
  return loaded.factory;
};
const balance = (factory: Factory): number[] => {
  const booked = bookedGoods(factory);
  return countGoods(factory).map((n, ware) => n - booked[ware]!);
};
const run = (factory: Factory, site: number, command: FactoryCommand['command']) => {
  const result = applyFactoryCommand(factory, { site, command });
  if (!result.ok) throw new Error(result.reason);
  return result.undo;
};
const twoSites = (stock = 0): Factory =>
  createFactory([1, 2].map((id) => createSite({ ...testSite(24, 16, { stockLimit: 500 }), id }, id === 1 ? { [WARE.grain]: stock } : {})));
const route = (spec: Partial<RouteSpec> = {}): RouteSpec => ({ to: 2, ware: WARE.grain, capacity: 10, travelTicks: 1000, ...spec });
const lineOf = (factory: Factory, id = 1) => factory.sites[0]!.routes.get(id)!;
const arrived = (factory: Factory) => factory.sites[1]!.stock[WARE.grain]!;

/** Ort 1: zwei Äcker an einem Stapelplatz. Ort 2: ein Lagerhaus mit Mühle und Ziel. Dazwischen eine Linie von Halt zu Halt. */
function stopFactory(spec: Partial<RouteSpec> = {}): Factory {
  const factory = twoSites();
  const [from, to] = [builder(factory.sites[0]!), builder(factory.sites[1]!)];
  from.place('field', 0, 0);
  from.place('field', 0, 4);
  from.place('stack-yard', 4, 2);
  to.place('warehouse', 2, 2);
  to.place('mill', 6, 2);
  to.place('target', 12, 2);
  to.belt([[8, 2], [11, 2]]);
  run(factory, 1, { kind: 'route', route: route({ from: 3, stop: 1, vehicles: 3, ...spec }) });
  return factory;
}

describe('Linien', () => {
  it('lässt eine einfache Verbindung, wie sie war: sofort ab, ein Wagen, ohne Zusatzangaben im Abbild', () => {
    const factory = twoSites(100);
    run(factory, 1, { kind: 'route', route: route() });
    advanceFactory(factory, 1);
    expect(lineOf(factory)).toMatchObject({ docked: 0, lastDepart: 1 });
    expect(siteImage(factory.sites[0]!).routes[0]).toHaveLength(9);
    expect(factory.sites[1]!.inbox[0]).not.toHaveProperty('back');
  });

  it('fährt mit mehreren Fahrzeugen gleichmäßig verteilt und schafft Fahrzeuge × Ladung je Umlauf', () => {
    const factory = twoSites(500);
    const spec = route({ vehicles: 4 });
    run(factory, 1, { kind: 'route', route: spec });
    advanceFactory(factory, 1600);
    expect(factory.sites[0]!.stock[WARE.grain]).toBe(460);
    expect(lineOf(factory).docked).toBe(0);
    // Erste Lieferung nach der Hinfahrt, dann alle 500 Takte eine.
    advanceFactory(factory, 1001 + 500 * 9);
    expect(arrived(factory)).toBe(100);
    expect(perMinute(spec)).toBe(24);
  });

  it('rechnet die Rückfahrt für sich', () => {
    const factory = twoSites(500);
    run(factory, 1, { kind: 'route', route: route({ backTicks: 2000 }) });
    advanceFactory(factory, 3001);
    expect(lineOf(factory).lastDepart).toBe(3001);
  });

  it('fährt bei „was da ist“ auch halb leer, sonst erst voll', () => {
    for (const [partial, expected] of [[true, 7], [false, 0]] as const) {
      const factory = twoSites(7);
      run(factory, 1, { kind: 'route', route: route({ ...(partial ? { partial } : {}) }) });
      advanceFactory(factory, 1500);
      expect(arrived(factory)).toBe(expected);
    }
  });

  it('stellt eine Linie um, ohne Fahrzeuge zu verdoppeln', () => {
    const factory = twoSites(500);
    run(factory, 1, { kind: 'route', route: route({ vehicles: 4 }) });
    advanceFactory(factory, 1600);
    const undo = run(factory, 1, { kind: 'reroute', id: 1, route: route({ vehicles: 2 }) });
    expect(lineOf(factory).docked).toBe(-2);
    advanceFactory(factory, 20_000);
    const out = factory.sites[1]!.inbox.length + factory.sites[1]!.waiting.length + factory.sites[0]!.inbox.length;
    expect(out + lineOf(factory).docked).toBe(2);
    expect(out).toBeLessThanOrEqual(2);
    expect(applyFactoryCommand(factory, undo).ok).toBe(true);
    expect(lineOf(factory).vehicles).toBe(4);
    advanceFactory(factory, 30_000);
    expect(factory.sites[1]!.inbox.length + factory.sites[0]!.inbox.length + lineOf(factory).docked).toBe(4);
  });

  it('schließt mit teils fahrender Flotte und kommt mit der Rücknahme wieder', () => {
    const factory = twoSites(25);
    run(factory, 1, { kind: 'route', route: route({ vehicles: 4 }) });
    advanceFactory(factory, 700);
    const undo = run(factory, 1, { kind: 'unroute', id: 1 });
    expect(lineOf(factory)).toMatchObject({ closed: true, docked: 2 });
    const back = copy(factory);
    advanceFactory(factory, 5000);
    expect(factory.sites[0]!.routes.size).toBe(0);
    expect(factory.sites[0]!.stock[WARE.grain]).toBe(5);
    expect(applyFactoryCommand(back, undo).ok).toBe(true);
    expect(lineOf(back)).toMatchObject({ closed: false, vehicles: 4, docked: 2 });
  });

  it('erfindet beim Schätzen einer Linie ab Lager keine Produktion', () => {
    const build = (): Factory => {
      const factory = twoSites();
      const from = builder(factory.sites[0]!);
      from.place('woodlot', 0, 0);
      from.place('warehouse', 4, 0);
      const to = builder(factory.sites[1]!);
      to.place('yard', 0, 0, WARE.wood);
      to.place('target', 8, 0);
      to.belt([[3, 0], [7, 0]]);
      run(factory, 1, { kind: 'route', route: route({ ware: WARE.wood, from: 2, capacity: 150, vehicles: 2 }) });
      return factory;
    };
    const exact = build();
    advanceFactory(exact, 8 * HOUR);
    const guess = catchUp(build(), 8 * HOUR, { spent: () => 0.6 }).factory;
    const made = (factory: Factory): number => factory.sites[0]!.produced[WARE.wood]!;
    // Höchstens eine Ladung mehr, weil die Schätzung nicht auf den Takt genau abfährt.
    expect(made(guess)).toBeLessThanOrEqual(made(exact) + 150);
    expect(made(guess)).toBeGreaterThan(made(exact) * 0.6);
  });

  it('nimmt keine doppelten oder krummen Nummern und kappt beschädigte Zahlen beim Laden', () => {
    const factory = twoSites(50);
    for (const addRoutes of [[{ ...route(), id: 5 }, { ...route(), id: 5 }], [{ ...route(), id: 1.5 }]]) {
      expect(applyFactoryCommand(factory, { site: 1, command: { kind: 'edit', edit: { addRoutes } } }).ok).toBe(false);
    }
    run(factory, 1, { kind: 'route', route: route({ vehicles: 2 }) });
    expect(applyFactoryCommand(factory, { site: 1, command: { kind: 'edit', edit: { removeRoutes: [1, 1] } } }).ok).toBe(false);
    Object.assign(lineOf(factory), { docked: 3_000_000, lastDepart: 1e9 });
    expect(lineOf(copy(factory))).toMatchObject({ docked: 2, lastDepart: 0 });
  });

  it('lehnt ab, was nicht fahren kann', () => {
    const factory = stopFactory();
    for (const bad of [{ vehicles: 0 }, { vehicles: 33 }, { backTicks: 100 }, { from: 99 }, { stop: 99 }, { from: 3, capacity: 101 }]) {
      expect(applyFactoryCommand(factory, { site: 1, command: { kind: 'route', route: route(bad) } }), JSON.stringify(bad)).toMatchObject({ ok: false, reason: 'route' });
    }
  });

  it('baut die Angaben eines Fahrzeugs aus der Fahrzeit', () => {
    expect(lineSpec({ to: 2, ware: WARE.grain, vehicle: 'ox-cart', count: 3, travel: { there: 100, back: 1201 } }))
      .toEqual({ to: 2, ware: WARE.grain, capacity: 30, travelTicks: 800, backTicks: 1380, vehicles: 3, vehicle: 3 });
    expect(lineSpec({ to: 2, ware: WARE.grain, vehicle: 'balloon', count: 1, travel: { there: 1, back: 1 } })).toBeNull();
  });
});

describe('Halteplätze', () => {
  it('bringt Ware vom Acker über zwei Halte in die Mühle, wie die Vergleichsrechnung', () => {
    const factory = stopFactory();
    expect(compareWithOracle(factory, 12_000, 97)).toBeNull();
    expect(factory.sites[1]!.delivered[WARE.flour]).toBeGreaterThan(20);
    expect(balance(factory)).toEqual(balance(stopFactory()));
  });

  it('lässt den Träger höchstens eine Ware je Pause tragen und das Lager zur Hälfte füllen', () => {
    const factory = stopFactory({ capacity: 90 });
    const yard = factory.sites[0]!.buildings.get(3)!;
    advanceFactory(factory, 200);
    expect(yard.input[WARE.grain]).toBeLessThanOrEqual(10);
    expect(yard.input[WARE.grain]).toBeGreaterThanOrEqual(8);
    advanceFactory(factory, 5000);
    // Unsortiert passt nur die halbe Ladung hinein: Eine volle Fahrt mit 90 kommt nie zustande.
    expect(yard.input[WARE.grain]).toBe(50);
    expect(lineState(factory.sites[0]!, factory.sites[1]!, lineOf(factory))).toBe('goods');
  });

  it('wartet ohne Start-Halt, lädt ihn auch nach dem Speichern und fährt nach der Rücknahme weiter', () => {
    const factory = stopFactory();
    advanceFactory(factory, 3000);
    const undo = run(factory, 1, { kind: 'remove', cells: [2 * 24 + 4] });
    const departed = lineOf(factory).lastDepart;
    const loaded = copy(factory);
    advanceFactory(loaded, 9000);
    expect(lineOf(loaded).lastDepart).toBe(departed);
    expect(applyFactoryCommand(loaded, undo).ok).toBe(true);
    advanceFactory(loaded, 15_000);
    expect(lineOf(loaded).lastDepart).toBeGreaterThan(9000);
  });

  it('entlädt ohne Ziel-Halt in den Bestand', () => {
    const factory = stopFactory({ partial: true });
    advanceFactory(factory, 500);
    run(factory, 2, { kind: 'remove', cells: [2 * 24 + 2] });
    const before = balance(factory);
    advanceFactory(factory, 8000);
    expect(arrived(factory)).toBeGreaterThan(0);
    expect(balance(factory)).toEqual(before);
  });
});

/** Zwei Orte voller Halteplätze, Werkstätten und Linien. */
function randomLines(seed: number): { factory: Factory; change: () => void } {
  const random = randomFrom(seed);
  const factory = createFactory([1, 2].map((id) => createSite({ ...testSite(20, 16, { stockLimit: 20 + random(80) }), id }, { [WARE.grain]: random(60) })));
  const houses = ['field', 'field', 'woodlot', 'well', 'mill', 'sawmill', 'kneading-room', 'target', 'yard', 'stack-yard', 'warehouse', 'landing', 'store'] as const;
  const wares = [WARE.grain, WARE.wood, WARE.flour, WARE.water];
  const place = (site: number): void => {
    const type = BUILDING[houses[random(houses.length)]!];
    const filter = type >= BUILDING['stack-yard'] && random(3) === 0 ? { filter: wares[random(4)]! } : {};
    applyFactoryCommand(factory, { site, command: { kind: 'place', type, at: random(16) * 20 + random(20), ...filter } });
  };
  for (let i = 0; i < 60; i++) place(1 + (i % 2));
  const stores = (site: number): number[] => [...siteOf(factory, site)!.buildings.values()].filter((b) => b.type.kind === 'store').map((b) => b.id);
  const spec = (site: number): RouteSpec => {
    const [own, other] = [stores(site), stores(3 - site)];
    return {
      to: 3 - site, ware: wares[random(4)]!, capacity: 1 + random(20), travelTicks: 800 + 20 * random(30), vehicles: 1 + random(6),
      ...(random(2) ? { backTicks: 800 + 20 * random(30) } : {}), ...(random(2) ? { partial: true as const } : {}),
      ...(own.length && random(3) ? { from: own[random(own.length)]! } : {}), ...(other.length && random(3) ? { stop: other[random(other.length)]! } : {}),
    };
  };
  for (let i = 0; i < 6; i++) applyFactoryCommand(factory, { site: 1 + (i % 2), command: { kind: 'route', route: spec(1 + (i % 2)) } });
  const undo: FactoryCommand[] = [];
  const change = (): void => {
    const site = 1 + random(2);
    const ids = [...siteOf(factory, site)!.routes.keys()];
    const kind = random(6);
    const id = ids[random(ids.length)] ?? 0;
    if (kind === 0 && undo.length) applyFactoryCommand(factory, undo.pop()!);
    else if (kind === 1) place(site);
    else {
      const command: FactoryCommand['command'] = kind === 2 ? { kind: 'unroute', id } : kind === 3 ? { kind: 'reroute', id, route: spec(site) }
        : kind === 4 ? { kind: 'route', route: spec(site) } : { kind: 'remove', cells: [random(16 * 20)] };
      const result = applyFactoryCommand(factory, { site, command });
      if (result.ok) undo.push(result.undo);
    }
  };
  return { factory, change };
}

describe('Linien und Halteplätze im Zufall', () => {
  it('rechnet wie die Vergleichsrechnung, auch nach Umbauten und dem Laden', () => {
    for (let seed = 1; seed <= 60; seed++) {
      let { factory, change } = randomLines(seed);
      for (let round = 0; round < 8; round++) {
        expect(compareWithOracle(factory, 1100, 131), `Startwert ${seed}, Runde ${round}`).toBeNull();
        if (round === 4) {
          const loaded = copy(factory);
          expect(factoryFingerprint(loaded), `Laden, Startwert ${seed}`).toBe(factoryFingerprint(factory));
        }
        change();
      }
    }
  });

  it('holt Abwesenheit genau nach, solange das Budget reicht', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const { factory, change } = randomLines(seed);
      for (let i = 0; i < seed % 5; i++) {
        advanceFactory(factory, 700 * (i + 1));
        change();
      }
      const jumped = copy(factory);
      const ticks = [3000 + seed, HOUR / 2 + seed, 4 * HOUR][seed % 3]!;
      advanceFactory(factory, factory.sites[0]!.tick + ticks);
      const result = catchUp(jumped, ticks);
      expect(result.estimated).toBe(0);
      expect(factoryFingerprint(result.factory), `Startwert ${seed}`).toBe(factoryFingerprint(factory));
    }
  });

  it('erfindet und verliert beim Schätzen keine Ware', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { factory } = randomLines(seed);
      advanceFactory(factory, 2000);
      const before = balance(factory);
      const result = catchUp(factory, 8 * HOUR, { spent: () => 0.6 });
      expect(balance(result.factory), `Startwert ${seed}`).toEqual(before);
      expect(() => copy(result.factory)).not.toThrow();
    }
  });
});
