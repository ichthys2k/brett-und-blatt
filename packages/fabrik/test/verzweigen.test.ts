import { describe, expect, it } from 'vitest';
import {
  WARE, advanceFactory, advanceOne, advanceSite, applyCommand, applyFactoryCommand, beltPath, createFactory, createSite, factoryFingerprint, loadFactory, saveFactory, siteImage, siteOf, giveToMachine, takeFromMachine,
} from '../src';
import type { Factory } from '../src';
import { armStrand } from '../src/step';
import {
  bookedGoods, builder, countGoods, largeFactory, must, randomSite, smallFactory, testSite, wildFactory, Oracle,
} from '../src/testing';
import { compareWithOracle } from './helfer';

describe('K2: Verzweigen', () => {
  it('teilt mit der Weiche gleichmäßig und überspringt volle Ausgänge', () => {
    const site = createSite(testSite(20, 12, { stockLimit: 5000 }), { [WARE.grain]: 4000 });
    const { place, belt } = builder(site);
    place('yard', 0, 4, WARE.grain);
    belt([[3, 5], [6, 5]]);
    place('splitter', 7, 5);
    belt([[8, 5], [11, 5]]);
    belt([[7, 4], [7, 1], [11, 1]]);
    place('target', 12, 5);
    place('target', 12, 1);
    advanceSite(site, 4000);
    const [low, high] = [...site.buildings.values()].filter((b) => b.type.kind === 'target').map((b) => b.total);
    expect(Math.abs(low! - high!)).toBeLessThanOrEqual(2);
    must(site, { kind: 'remove', cells: [12 + 20] });
    advanceSite(site, 5000);
    const before = site.delivered[WARE.grain]!;
    advanceSite(site, 6200);
    expect(site.delivered[WARE.grain]! - before).toBe(120);
  });

  it('nimmt an der Zusammenführung reihum und sortiert die gewählte Ware geradeaus', () => {
    const site = createSite(testSite(24, 12, { stockLimit: 5000 }), { [WARE.grain]: 2000, [WARE.wood]: 2000 });
    const { place, belt } = builder(site);
    place('yard', 0, 0, WARE.grain);
    place('yard', 0, 6, WARE.wood);
    belt([[3, 1], [6, 1], [6, 4]]);
    belt([[3, 7], [6, 7], [6, 6]]);
    place('merger', 6, 5);
    belt([[7, 5], [10, 5]]);
    place('sorter', 11, 5, WARE.grain);
    belt([[12, 5], [15, 5]]);
    belt([[11, 6], [11, 8], [15, 8]]);
    place('target', 16, 5, WARE.grain);
    place('target', 16, 8, WARE.wood);
    advanceSite(site, 6000);
    expect(site.delivered[WARE.grain]).toBeGreaterThan(250);
    expect(Math.abs(site.delivered[WARE.grain]! - site.delivered[WARE.wood]!)).toBeLessThanOrEqual(2);
  });

  it('schließt lose Bahnanfänge am Gebäude an und lässt vorbeiführende Bahnen in Ruhe', () => {
    const site = createSite(testSite(10, 10));
    const { place, belt } = builder(site);
    place('field', 0, 0);
    // Beginnt neben dem Acker und biegt sofort ab.
    belt([[2, 1], [2, 5]]);
    place('target', 2, 6, WARE.grain);
    // Diese Bahn hat schon einen Anfang, ihre Ecke liegt später am Brunnen.
    place('woodlot', 6, 0);
    belt([[6, 2], [6, 4], [8, 4], [8, 7]]);
    place('target', 8, 8, WARE.wood);
    place('well', 7, 2);
    advanceSite(site, 4000);
    expect(site.delivered[WARE.grain]).toBeGreaterThan(80);
    expect(site.delivered[WARE.wood]).toBeGreaterThan(35);
    expect(site.delivered[WARE.water]).toBe(0);
  });

  it('führt eine Brücke quer über eine Bahn, ohne Waren zu mischen', () => {
    const site = createSite(testSite(12, 12));
    const { place, belt } = builder(site);
    place('field', 0, 5);
    place('woodlot', 5, 0);
    place('target', 10, 5, WARE.grain);
    place('target', 5, 10, WARE.wood);
    belt([[2, 5], [9, 5]]);
    belt([[5, 2], [5, 4]]);
    belt([[5, 6], [5, 9]]);
    must(site, { kind: 'belt', cells: [{ at: 5 * 12 + 5, dir: 1, tier: 1, bridge: true }] });
    expect(applyCommand(site, { kind: 'belt', cells: [{ at: 5 * 12 + 5, dir: 0, tier: 1, bridge: true }] })).toEqual({ ok: false, reason: 'bridge' });
    advanceSite(site, 6000);
    expect(site.delivered[WARE.grain]).toBeGreaterThan(130);
    expect(site.delivered[WARE.wood]).toBeGreaterThan(65);
  });

  it('gleicht mit dem Lager aus und staut, wenn es voll ist', () => {
    const site = createSite(testSite(12, 4));
    const { place, belt } = builder(site);
    place('field', 0, 0);
    belt([[2, 0], [4, 0]]);
    place('store', 5, 0);
    advanceSite(site, 12_000);
    const store = [...site.buildings.values()].find((b) => b.type.kind === 'store')!;
    expect(store.input[WARE.grain]).toBe(100);
    belt([[7, 0], [8, 0]]);
    place('target', 9, 0);
    advanceSite(site, 12_000 + 1200);
    // Aus dem Vorrat kommt mehr, als der Acker liefert.
    expect(site.delivered[WARE.grain]).toBeGreaterThan(110);
  });

  it('hält volle Kreisbahnen beweglich', () => {
    for (const tier of [1, 2] as const) {
      const site = createSite(testSite(14, 12, { stockLimit: 5000 }), { [WARE.grain]: 3000 });
      const { place, belt } = builder(site);
      place('yard', 0, 0, WARE.grain);
      place('merger', 5, 3);
      belt([[3, 1], [5, 1], [5, 2]], 1);
      belt([[6, 3], [10, 3], [10, 8], [5, 8], [5, 4]], 3, tier);
      advanceSite(site, 4000);
      const loop = [...site.strands.values()].find((s) => s.loop)!.loop!;
      for (let i = 0; i < 20; i++) {
        const before = JSON.stringify(siteImage(site).strands);
        advanceSite(site, site.tick + 100);
        expect(loop.free).toBe(1);
        expect(JSON.stringify(siteImage(site).strands)).not.toBe(before);
      }
      // Jede Ware kommt wirklich herum: Ein neuer Ausgang leert den Kreis samt Zulauf.
      must(site, { kind: 'remove', cells: [3 * 14 + 8] });
      must(site, { kind: 'remove', cells: [1 * 14 + 4] });
      place('splitter', 8, 3);
      belt([[8, 4], [8, 5]], 1);
      place('target', 8, 6);
      advanceSite(site, site.tick + 6000);
      expect([...site.strands.values()].filter((s) => s.loop).every((s) => s.count === 0)).toBe(true);
    }
  });

  it('macht einen reinen Bahnring beweglich, der beim Umbau ganz voll geschlossen wird', () => {
    const site = createSite(testSite(8, 8));
    const ring = beltPath(8, [[1, 1], [4, 1], [4, 4], [1, 4], [1, 2]]);
    must(site, { kind: 'belt', cells: ring });
    for (const s of site.strands.values()) {
      s.count = s.lanes.length;
      s.loop!.free = 0;
      for (let j = 0; j < s.count; j++) s.entered[j] = -1000 + j * 10;
      armStrand(site, s);
    }
    must(site, { kind: 'belt', cells: [{ ...ring[3]!, tier: 2 }] });
    const before = JSON.stringify(siteImage(site).strands);
    expect(site.stock[WARE.grain]).toBe(1);
    advanceSite(site, 150);
    expect(JSON.stringify(siteImage(site).strands)).not.toBe(before);
  });
});

describe('K2: Vergleichsrechnung Takt für Takt', () => {
  it('stimmt in 400 Zufallsfabriken überein', () => {
    let busyLoops = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const { site } = randomSite(seed, 45);
      expect(compareWithOracle(createFactory([site]), 2000, 25), `Startwert ${seed}`).toBeNull();
      if ([...site.strands.values()].some((s) => s.loop && s.count > 0)) busyLoops++;
    }
    expect(busyLoops).toBeGreaterThan(30);
  });
  it('stimmt auf vollen Kreisen überein, die nur langsam geleert werden', () => {
    for (const exit of [7, 8, 9]) for (const [first, second] of [[1, 1], [2, 2], [1, 2], [2, 1]] as const) {
      const site = createSite(testSite(18, 14, { stockLimit: 5000 }), { [WARE.grain]: 3000 });
      const { place, belt } = builder(site);
      place('yard', 0, 0, WARE.grain);
      belt([[3, 1], [5, 1], [5, 2]], 1);
      // Die Kennungen entscheiden die Reihenfolge im Takt, deshalb einmal so, einmal andersherum.
      const nodes = [['merger', 5, 3], ['splitter', exit, 8], ['splitter', 11, 5]] as const;
      for (const [key, x, y] of first === 1 ? nodes : [...nodes].reverse()) place(key, x, y);
      belt([[6, 3], [11, 3], [11, 4]], 1, first);
      belt([[11, 6], [11, 8], [exit + 1, 8]], 2, second);
      belt([[exit - 1, 8], [5, 8], [5, 4]], 3, second);
      belt([[exit, 9]], 1);
      place('mill', exit, 10);
      belt([[exit + 2, 10]], 0);
      place('target', exit + 3, 10);
      belt([[12, 5], [13, 5]], 0, 2);
      place('mill', 14, 5);
      belt([[16, 5]], 0);
      expect(compareWithOracle(createFactory([site]), 6000, 5), `Ausgang ${exit}, Bahnen ${first} und ${second}`).toBeNull();
      expect(site.delivered[WARE.flour]).toBeGreaterThan(50);
    }
  });
  it('stimmt in der kleinen Fabrik überein', () => {
    expect(compareWithOracle(smallFactory(), 6000, 50)).toBeNull();
  });
  it('stimmt in der großen Fabrik überein', () => {
    expect(compareWithOracle(largeFactory(), 1800, 300)).toBeNull();
  });
  it('stimmt in der wilden Fabrik mit Umbau und Zügen überein', () => {
    const { factory, edit } = wildFactory(7);
    for (let part = 0; part < 7; part++) {
      expect(compareWithOracle(factory, 250, 50), `Abschnitt ${part}`).toBeNull();
      for (let i = 0; i < 15; i++) edit();
    }
    expect(factory.sites.reduce((sum, s) => sum + s.machines, 0)).toBeGreaterThan(2300);
  });
});

/** Zwei Orte: Pfullingen mahlt für Eningen, Eningen schickt Holz zurück. */
function twoSites(): Factory {
  const mill = createSite(testSite(24, 12, { id: 1, stockLimit: 60 }));
  const a = builder(mill);
  a.place('field', 0, 0);
  a.belt([[2, 0], [5, 0]]);
  a.place('mill', 6, 0);
  a.belt([[8, 0], [11, 0]]);
  a.place('yard', 12, 0, WARE.wood);
  a.belt([[15, 0], [18, 0]]);
  a.place('target', 19, 0);
  const far = createSite(testSite(24, 12, { id: 2, stockLimit: 25 }));
  const b = builder(far);
  b.place('woodlot', 0, 0);
  b.belt([[2, 0], [5, 0]]);
  b.place('yard', 6, 0, WARE.flour);
  b.belt([[9, 0], [12, 0]], 0);
  b.place('target', 13, 0);
  const factory = createFactory([far, mill]);
  const routes = [
    { site: 1, to: 2, ware: WARE.flour, capacity: 10, travelTicks: 800 },
    { site: 2, to: 1, ware: WARE.wood, capacity: 8, travelTicks: 1080 },
    { site: 1, to: 2, ware: WARE.flour, capacity: 5, travelTicks: 1300 },
  ];
  for (const { site, ...route } of routes) {
    expect(applyFactoryCommand(factory, { site, command: { kind: 'route', route } }).ok).toBe(true);
  }
  return factory;
}

describe('K2: Versand und Empfang', () => {
  it('bringt jede Ladung genau einmal ans Ziel', () => {
    const factory = twoSites();
    for (let tick = 500; tick <= 40_000; tick += 500) {
      advanceFactory(factory, tick);
      expect(countGoods(factory)).toEqual(bookedGoods(factory));
    }
    expect(siteOf(factory, 2)!.delivered[WARE.flour]).toBeGreaterThan(100);
    expect(siteOf(factory, 1)!.delivered[WARE.wood]).toBeGreaterThan(80);
  });

  it('ergibt getrennt und gemeinsam gerechnet denselben Fingerabdruck', () => {
    const together = twoSites();
    const apart = twoSites();
    const other = twoSites();
    for (let tick = 1; tick <= 20_000; tick++) advanceFactory(together, tick);
    // Immer 800 Takte am Stück, einmal der eine Ort zuerst, einmal der andere.
    for (const [factory, order] of [[apart, [1, 2]], [other, [2, 1]]] as const) {
      while (factory.sites.some((s) => s.tick < 20_000)) for (const id of order) advanceOne(factory, siteOf(factory, id)!, 20_000);
    }
    expect(factoryFingerprint(apart)).toBe(factoryFingerprint(together));
    expect(factoryFingerprint(other)).toBe(factoryFingerprint(together));
    expect(compareWithOracle(twoSites(), 8000, 40)).toBeNull();
  });

  it('lässt den Zug vor einem vollen Ort warten und nach dem Abreißen zu Ende fahren', () => {
    const from = createSite(testSite(10, 10, { id: 1 }), { [WARE.grain]: 100 });
    const to = createSite(testSite(10, 10, { id: 2, stockLimit: 30 }), { [WARE.grain]: 25 });
    const factory = createFactory([from, to]);
    const command = { kind: 'route', route: { to: 2, ware: WARE.grain, capacity: 20, travelTicks: 800 } } as const;
    expect(applyFactoryCommand(factory, { site: 1, command: { ...command, route: { ...command.route, travelTicks: 799 } } })).toEqual({ ok: false, reason: 'route' });
    const built = applyFactoryCommand(factory, { site: 1, command });
    advanceFactory(factory, 100);
    expect(from.stock[WARE.grain]).toBe(80);
    expect(built.ok && applyFactoryCommand(factory, built.undo).ok).toBe(true);
    advanceFactory(factory, 5000);
    expect(to.stock[WARE.grain]).toBe(30);
    expect(to.waiting[0]!.load).toBe(15);
    // Speichern unterwegs, dann Platz schaffen: Der Rest wird entladen und der Zug fährt heim.
    const loaded = loadFactory([from.spec, to.spec], saveFactory(factory));
    if (!loaded.ok) throw new Error(loaded.reason);
    const again = siteOf(loaded.factory, 2)!;
    builder(again).place('yard', 0, 0, WARE.grain);
    builder(again).belt([[3, 0], [5, 0]]);
    builder(again).place('target', 6, 0);
    advanceFactory(loaded.factory, 9000);
    expect(again.waiting).toEqual([]);
    expect(siteOf(loaded.factory, 1)!.routes.size).toBe(0);
    expect(countGoods(loaded.factory)[WARE.grain]).toBe(125 - again.delivered[WARE.grain]!);
  });
});

describe('Tragen von Hand (Echazwerk, erste Stufe)', () => {
  it('rechnet wie die Vergleichsrechnung und verliert nichts', () => {
    const site = createSite(testSite(20, 8));
    const b = builder(site);
    b.place('field', 0, 0);
    b.place('mill', 4, 0);
    const factory = createFactory([site]);
    const oracle = new Oracle(site.spec, siteImage(site));
    const [field, mill] = [...site.buildings.keys()] as [number, number];
    let hand = 0;
    let gebracht = 0;
    for (let tick = 1; tick <= 1200; tick++) {
      oracle.step();
      advanceFactory(factory, tick);
      if (tick % 37 === 0) {
        const holen = takeFromMachine(site, field, 2 - hand);
        expect(oracle.takeFromMachine(field, 2 - hand)).toEqual(holen);
        hand += holen?.n ?? 0;
      }
      if (tick % 53 === 0 && hand > 0) {
        const da = giveToMachine(site, mill, WARE.grain, hand);
        expect(oracle.giveToMachine(mill, WARE.grain, hand)).toBe(da);
        hand -= da;
        gebracht += da;
      }
      expect(siteImage(site), `Takt ${tick}`).toEqual(oracle.read());
    }
    expect(gebracht).toBeGreaterThanOrEqual(6);
    expect(site.produced[WARE.flour]).toBe(2);
    // Falsche Ware, falsches Gebäude und leere Ausgänge ändern nichts.
    expect(giveToMachine(site, mill, WARE.water, 2)).toBe(0);
    expect(giveToMachine(site, field, WARE.grain, 2)).toBe(0);
    expect(takeFromMachine(site, 99, 2)).toBeNull();
  });
});
