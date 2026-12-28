import { UNITS_PER_WARE, DigSite, freezeGround, toWares } from '@brett-und-blatt/gelaende';
import type { Region, Strata } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import {
  TICKS_PER_MINUTE, WARE, advanceFactory, advanceSite, amountAt, applyCommand, catchUp, changeDeposit, createFactory, createSite,
  DEPOSIT_PLAN, REST_EVERY, SOURCES, depositSpecOf, depositTrouble, factoryFingerprint, loadFactory, putDeposit, removeDeposit, saveFactory, siteFingerprint, siteImage,
} from '../src';
import type { DepositSpec, Factory, Site, SiteSpec } from '../src';
import { bookedGoods, buildChain, builder, countGoods, must, randomFrom, randomSite, testSite, withDeposits } from '../src/testing';
import { compareWithOracle } from './helfer';

const HOUR = 60 * TICKS_PER_MINUTE;
const reload = (factory: Factory): Factory => {
  const r = loadFactory(factory.sites.map((s) => s.spec), JSON.parse(JSON.stringify(saveFactory(factory))) as Record<string, string>);
  if (!r.ok) throw new Error(r.reason);
  expect(r.emptied).toEqual([]);
  return r.factory;
};
const only = (site: Site, key: string) => [...site.buildings.values()].find((b) => b.type.key === key)!;
const left = (site: Site, id: number): number => amountAt(site.deposits.get(id)!, site.tick);

/** Eine Lehmgrube (3 s je Stück) mit Bahn zu einem Ziel, daneben ein Vorkommen. */
function pit(deposit: Partial<DepositSpec> | null, more: Partial<SiteSpec> = {}): Site {
  const site = createSite(testSite(14, 6, { mined: [WARE.clay], ...more }));
  const { place, belt } = builder(site);
  place('clay-pit', 2, 2);
  place('target', 10, 2);
  belt([[4, 2], [9, 2]]);
  if (deposit) expect(putDeposit(site, { id: 1, ware: WARE.clay, cells: [2 * 14 + 1], amount: 10, limit: 10, grow: 0, ...deposit })).toBe(true);
  return site;
}
/** In Quellen steckt eine Ware, die schon abgebaut, aber noch nicht hergestellt ist. */
function minedGoods(factory: Factory): void {
  for (const site of factory.sites) for (const ware of site.spec.mined ?? []) {
    const working = [...site.buildings.values()].filter((b) => b.mines && b.busyUntil >= 0 && b.recipe!.outputs[0]![0] === ware).length;
    const mined = [...site.deposits.values()].reduce((n, d) => n + (d.ware === ware ? d.mined : 0), 0);
    expect(site.produced[ware]).toBe(mined - working);
  }
}

describe('Vorkommen', () => {
  it('geht zu Ende, dann steht die Quelle und sagt warum', () => {
    const site = pit({});
    advanceSite(site, 5 * TICKS_PER_MINUTE);
    expect([left(site, 1), site.deposits.get(1)!.mined, site.delivered[WARE.clay]]).toEqual([0, 10, 10]);
    const b = only(site, 'clay-pit');
    expect([b.status, depositTrouble(site, b)]).toEqual(['starved', 'empty']);
    // Neue Menge vom Gelände weckt sie.
    expect(changeDeposit(site, 1, 4)).toBe(4);
    advanceSite(site, 10 * TICKS_PER_MINUTE);
    expect(site.delivered[WARE.clay]).toBe(14);
  });

  it('gilt nur, wo der Ort es verlangt: Sonst bleibt jede Quelle unbegrenzt', () => {
    for (const site of [pit(null, { mined: undefined }), pit({ amount: 1 }, { mined: undefined }), pit({ amount: 1 }, { mined: [WARE.wood] })]) {
      advanceSite(site, 5 * TICKS_PER_MINUTE);
      expect(site.delivered[WARE.clay]).toBeGreaterThan(90);
      expect(depositTrouble(site, only(site, 'clay-pit'))).toBeNull();
    }
    const none = pit(null);
    advanceSite(none, 5 * TICKS_PER_MINUTE);
    expect([none.delivered[WARE.clay], depositTrouble(none, only(none, 'clay-pit'))]).toEqual([0, 'missing']);
  });

  it('zählt unter dem Gebäude und an seinen Kanten, nicht über Eck, und nur mit der richtigen Ware', () => {
    for (const [x, y, ware, trouble] of [
      [3, 3, WARE.clay, null], [1, 3, WARE.clay, null], [4, 3, WARE.clay, null], [3, 1, WARE.clay, null], [2, 4, WARE.clay, null],
      [1, 1, WARE.clay, 'missing'], [4, 4, WARE.clay, 'missing'], [0, 2, WARE.clay, 'missing'], [3, 3, WARE.wood, 'missing'],
    ] as const) {
      const site = pit({ cells: [y * 14 + x], ware });
      expect(depositTrouble(site, only(site, 'clay-pit')), `${x},${y}`).toBe(trouble);
    }
  });

  it('reicht nicht über den Rand der Fläche auf die andere Seite', () => {
    const site = createSite(testSite(8, 6, { mined: [WARE.clay] }));
    builder(site).place('clay-pit', 0, 2);
    putDeposit(site, { id: 1, ware: WARE.clay, cells: [8 + 7, 2 * 8 + 7], amount: 5, limit: 5, grow: 0 });
    expect(depositTrouble(site, only(site, 'clay-pit'))).toBe('missing');
  });

  it('wächst im festen Takt nach, bis es voll ist', () => {
    const site = pit({ amount: 0, limit: 3, grow: 200 });
    advanceSite(site, 199);
    expect(depositTrouble(site, only(site, 'clay-pit'))).toBe('regrowing');
    advanceSite(site, 200);
    expect(only(site, 'clay-pit').status).toBe('worked');
    advanceSite(site, 10_000);
    // Alle 200 Takte eine Ware, die letzten sind noch unterwegs.
    expect(site.deposits.get(1)!.mined).toBe(50);
    must(site, { kind: 'remove', cells: [2 * 14 + 2] });
    advanceSite(site, 20_000);
    expect(left(site, 1)).toBe(3);
  });

  it('teilt sich unter mehreren Quellen, und bei zweien gilt die kleinste Kennung', () => {
    const site = pit({ id: 5, amount: 7, limit: 7 });
    must(site, { kind: 'place', type: only(site, 'clay-pit').type.id, at: 4 * 14 + 1 });
    putDeposit(site, { id: 5, ware: WARE.clay, cells: [2 * 14 + 1, 3 * 14 + 1], amount: 7, limit: 7, grow: 0 });
    advanceSite(site, HOUR);
    expect([left(site, 5), site.produced[WARE.clay]]).toEqual([0, 7]);
    putDeposit(site, { id: 3, ware: WARE.clay, cells: [3 * 14 + 2], amount: 4, limit: 4, grow: 0 });
    expect(only(site, 'clay-pit').deposit!.id).toBe(3);
    removeDeposit(site, 3);
    expect(only(site, 'clay-pit').deposit!.id).toBe(5);
  });

  it('lehnt unpassende Angaben ab', () => {
    const site = pit({});
    const good: DepositSpec = { id: 2, ware: WARE.clay, cells: [0], amount: 1, limit: 2, grow: 0 };
    for (const bad of [{ id: 0 }, { ware: 999 }, { cells: [] }, { cells: [84] }, { amount: 3 }, { amount: -1 }, { limit: 1.5 }, { grow: 30 }]) {
      expect(putDeposit(site, { ...good, ...bad }), JSON.stringify(bad)).toBe(false);
    }
    expect(site.deposits.size).toBe(1);
    expect([changeDeposit(site, 1, -50), changeDeposit(site, 1, 50), changeDeposit(site, 9, 1)]).toEqual([-10, 10, 0]);
  });

  it('bekommt beim Abreißen den angefangenen Block zurück, und die Rücknahme stellt alles wieder her', () => {
    const site = pit({});
    advanceSite(site, 100);
    const before = siteFingerprint(site);
    expect([left(site, 1), site.deposits.get(1)!.mined]).toEqual([8, 2]);
    const removed = applyCommand(site, { kind: 'remove', cells: [2 * 14 + 2] });
    expect([left(site, 1), site.deposits.get(1)!.mined]).toEqual([9, 1]);
    if (!removed.ok) throw new Error(removed.reason);
    must(site, { kind: 'edit', edit: removed.undo });
    expect(siteFingerprint(site)).toBe(before);
    minedGoods(createFactory([site]));
  });

  it('nimmt seine Mengen vom Gelände und gibt den Abbau dorthin zurück', () => {
    const region: Region = { id: 'hang', layer: 'group', owner: 'a', tx: 0, tz: 0, tw: 1, th: 1 };
    const strata: Strata = { version: 1, bands: () => [{ material: 2, bottom: 300 }, { material: 4, bottom: -5000 }] };
    const ground = new DigSite(region, freezeGround(region, () => 4), strata);
    const points = [[2, 2], [3, 2]] as const;
    const clay = (): number => points.reduce((n, [i, j]) => n + ground.cm(i, j) - 300, 0);
    // Punkt (i, j) liegt an der Ecke der Baufelder (2 i, 2 j); die Fläche beginnt hier bei Punkt (1, 1).
    const site = pit({ cells: [2 * 14 + 2, 2 * 14 + 4], amount: toWares(clay()).wares, limit: toWares(clay()).wares });
    advanceSite(site, 5 * TICKS_PER_MINUTE);
    const { mined } = site.deposits.get(1)!;
    expect(mined).toBe(8);
    let units = mined * UNITS_PER_WARE;
    points.forEach(([i, j], seq) => {
      const taken = ground.apply({ kind: 'dig', tick: 0, seq, region: 'hang', i, j, units: Math.min(units, 100) });
      units -= taken.reduce((n, [, cm]) => n + cm, 0);
    });
    expect([units, clay()]).toEqual([0, 0]);
  });
});

describe('Restader', () => {
  it('gibt leer noch ganz langsam weiter, eine Ware je Takt des Restaders', () => {
    const site = pit({ rest: 1200 });
    advanceSite(site, TICKS_PER_MINUTE - 1);
    expect([site.deposits.get(1)!.mined, depositTrouble(site, only(site, 'clay-pit'))]).toEqual([10, 'rest']);
    // Eine Stunde: die 10 im Vorkommen und je Minute eine, die letzte noch unterwegs.
    advanceSite(site, HOUR + 200);
    expect([left(site, 1), site.deposits.get(1)!.mined, site.delivered[WARE.clay]]).toEqual([0, 70, 70]);
    minedGoods(createFactory([site]));
  });

  it('füllt nicht auf, solange noch etwas da ist, und sammelt nichts an', () => {
    const site = pit({ amount: 3, rest: 100 });
    must(site, { kind: 'remove', cells: [2 * 14 + 2] });
    advanceSite(site, 1000);
    expect(left(site, 1)).toBe(3);
    changeDeposit(site, 1, -3);
    advanceSite(site, 5000);
    expect(left(site, 1)).toBe(1);
  });

  it('steht im Abbild nur, wo es einen gibt, und verträgt sich nicht mit Nachwachsen', () => {
    expect(siteImage(pit({})).deposits![0]).toHaveLength(7);
    expect(siteImage(pit({ rest: 200 })).deposits![0]![7]).toBe(200);
    expect(reload(createFactory([pit({ rest: 200 })])).sites[0]!.deposits.get(1)!.rest).toBe(200);
    const spec: DepositSpec = { id: 2, ware: WARE.clay, cells: [0], amount: 1, limit: 2, grow: 0 };
    expect([{ ...spec, rest: 30 }, { ...spec, grow: 200, rest: 200 }].map((bad) => putDeposit(pit({}), bad))).toEqual([false, false]);
  });

  it('wird beim Nachholen über einen Monat genau und schnell getroffen', () => {
    for (const amount of [0, 500, 30_000]) {
      const ticks = 30 * 24 * HOUR;
      const began = performance.now();
      const { factory, estimated } = catchUp(createFactory([pit({ amount, limit: 30_000, rest: REST_EVERY })]), ticks);
      expect(performance.now() - began).toBeLessThan(3000);
      expect(estimated).toBe(0);
      // Solange noch Vorrat da ist (3 s je Stück), läuft kein Restader.
      const most = amount + Math.floor((ticks - amount * 60) / REST_EVERY);
      expect(Math.abs(factory.sites[0]!.deposits.get(1)!.mined - most)).toBeLessThan(3);
      minedGoods(factory);
      // Geschätzt nie mehr, als da war und nachkam.
      const guess = catchUp(createFactory([pit({ amount, limit: 30_000, rest: REST_EVERY })]), ticks, { spent: () => 0.6 }).factory;
      expect(guess.sites[0]!.deposits.get(1)!.mined).toBeLessThanOrEqual(most + 3);
      expect(guess.sites[0]!.deposits.get(1)!.mined).toBeGreaterThan(0.9 * most);
      minedGoods(guess);
    }
  });
});

describe('Vorkommen der Landschaft', () => {
  it('legt jede Ware des Startgebiets auch größer weiter draußen an, in ihrer Gegend, ohne Quarzsand', () => {
    expect(new Set(DEPOSIT_PLAN.map((d) => d.key)).size).toBe(DEPOSIT_PLAN.length);
    for (const d of DEPOSIT_PLAN) {
      expect(d.area, d.key).toBe(SOURCES[d.ware]!.area);
      expect(d.ware).not.toBe('quartz-sand');
      expect(putDeposit(pit({}), depositSpecOf(d, 2, [0])), d.key).toBe(true);
    }
    for (const start of DEPOSIT_PLAN.filter((d) => d.stage === 1)) {
      expect(DEPOSIT_PLAN.some((d) => d.ware === start.ware && d.stage > 1 && d.amount > 3 * start.amount), start.key).toBe(true);
    }
  });
});

describe('Vorkommen gegen die Vergleichsrechnung', () => {
  it('stimmt in 300 Zufallsfabriken, auch nach Speichern und mitten im Umbau', () => {
    let [empty, dug] = [0, 0];
    for (let seed = 1; seed <= 300; seed++) {
      const { site, random } = randomSite(seed);
      let factory = createFactory([withDeposits(site, seed)]);
      expect(compareWithOracle(factory, 700, 20), `Startwert ${seed}`).toBeNull();
      const copy = reload(factory);
      expect(factoryFingerprint(copy)).toBe(factoryFingerprint(factory));
      const rich = copy.sites[0]!;
      const sources = [...rich.buildings.values()].filter((b) => b.mines);
      if (sources.length > 0) applyCommand(rich, { kind: 'remove', cells: [sources[random(sources.length)]!.at] });
      const some = [...rich.deposits.values()][0];
      if (some) changeDeposit(rich, some.id, random(9) - 4);
      factory = copy;
      expect(compareWithOracle(factory, 500, 20), `Startwert ${seed}, umgebaut`).toBeNull();
      minedGoods(factory);
      empty += sources.filter((b) => depositTrouble(rich, b) !== null).length;
      dug += [...rich.deposits.values()].reduce((n, d) => n + d.mined, 0);
    }
    console.log(`Vorkommen: ${dug} Waren abgebaut, ${empty} Quellen standen leer`);
    expect(empty).toBeGreaterThan(50);
    expect(dug).toBeGreaterThan(1000);
  });
});

describe('Vorkommen und Nachholen', () => {
  it('gleicht in 400 Zufallsfabriken der genauen Rechnung bis auf die letzte Ware', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const { site, random } = randomSite(seed);
      const exact = createFactory([withDeposits(site, seed)]);
      advanceFactory(exact, random(4000));
      const jumped = reload(exact);
      const ticks = [1 + random(3000), HOUR / 2 + random(1000), 8 * HOUR][seed % 3]!;
      advanceFactory(exact, exact.sites[0]!.tick + ticks);
      const result = catchUp(jumped, ticks);
      expect(result.estimated).toBe(0);
      expect(factoryFingerprint(result.factory), `Startwert ${seed}`).toBe(factoryFingerprint(exact));
      expect(siteImage(result.factory.sites[0]!).deposits).toEqual(siteImage(exact.sites[0]!).deposits);
    }
  });

  it('hört bei jeder Menge im richtigen Takt auf, auch wenn mehrere nacheinander leer werden', () => {
    const random = randomFrom(77);
    let drained = 0;
    for (let round = 0; round < 40; round++) {
      const site = createSite(testSite(20, 12, { mined: [WARE.grain, WARE.wood, WARE.water] }));
      buildChain(site, 0, 0);
      let id = 1;
      for (const b of site.buildings.values()) if (b.mines) {
        const limit = 1 + random(9000);
        putDeposit(site, { id: id++, ware: b.recipe!.outputs[0]![0], cells: [b.at], amount: random(limit + 1), limit, grow: random(2) ? 20 * (1 + random(30)) : 0 });
      }
      const exact = createFactory([site]);
      const jumped = reload(exact);
      const ticks = random(12 * HOUR) + 1;
      advanceFactory(exact, ticks);
      const { factory } = catchUp(jumped, ticks);
      expect(factoryFingerprint(factory), `Runde ${round}`).toBe(factoryFingerprint(exact));
      expect(compareWithOracle(factory, 300, 20)).toBeNull();
      drained += [...factory.sites[0]!.deposits.values()].filter((d) => !d.grow && d.mined > 100 && d.amount === 0).length;
    }
    expect(drained).toBeGreaterThan(20);
  });

  it('holt einen Monat schnell nach, mit großem Berg, vollem Wald und karger Weide', () => {
    for (const [deposit, most] of [
      [{ amount: 360_000, limit: 360_000 }, 360_000], [{ amount: 360_000, limit: 360_000, grow: 60 }, 864_000],
      [{ amount: 50, limit: 50, grow: 40 }, 864_000], [{ amount: 0, limit: 50, grow: 1220 }, 42_492], [{ amount: 1000, limit: 1000, grow: 12_100 }, 5285],
    ] as const) {
      const start = createFactory([pit(deposit)]);
      const ticks = 30 * 24 * HOUR;
      const began = performance.now();
      const { factory } = catchUp(start, ticks);
      const took = performance.now() - began;
      const { mined } = factory.sites[0]!.deposits.get(1)!;
      console.log(`Monat mit ${JSON.stringify(deposit)}: ${mined} abgebaut, ${took.toFixed(0)} ms`);
      expect(Math.abs(mined - most)).toBeLessThan(3);
      minedGoods(factory);
      expect(took).toBeLessThan(3000);
    }
  });

  it('trifft auch geschätzt, wann Ketten der Rohstoff ausgeht', () => {
    const random = randomFrom(5);
    const site = createSite(testSite(128, 48, { mined: [WARE.grain, WARE.wood, WARE.water] }));
    for (let i = 0; i < 32; i++) buildChain(site, (i % 8) * 16, Math.floor(i / 8) * 12);
    let id = 1;
    for (const b of site.buildings.values()) if (b.mines) {
      const limit = 500 + random(9000);
      putDeposit(site, { id: id++, ware: b.recipe!.outputs[0]![0], cells: [b.at], amount: limit, limit, grow: 0 });
    }
    const start = createFactory([site]);
    const sent = (f: Factory): number => f.sites[0]!.delivered[WARE.mutschel]!;
    const exact = sent(catchUp(reload(start), 8 * HOUR).factory);
    const guessed = sent(catchUp(reload(start), 8 * HOUR, { spent: () => 0.6 }).factory);
    console.log(`Leer werdende Ketten: ${guessed} geschätzt, ${exact} genau`);
    expect(Math.abs(guessed - exact) / exact).toBeLessThan(0.1);
  });

  it('schätzt bei knappem Budget nie mehr, als da ist, und verliert keine Ware', () => {
    let [off, all] = [0, 0];
    for (let seed = 1; seed <= 200; seed++) {
      const { site, random } = randomSite(seed);
      const start = createFactory([withDeposits(site, seed)]);
      advanceFactory(start, 200 + random(4000));
      const balance = (f: Factory): number[] => countGoods(f).map((n, ware) => n - bookedGoods(f)[ware]!);
      const expected = balance(start);
      const before = siteImage(start.sites[0]!).deposits;
      const exact = catchUp(reload(start), 5 * HOUR).factory;
      for (const spent of [() => 0.6, () => 1]) {
        const { factory } = catchUp(reload(start), 5 * HOUR, { spent });
        expect(balance(factory), `Startwert ${seed}`).toEqual(expected);
        minedGoods(factory);
        const [there] = factory.sites;
        for (const d of there!.deposits.values()) {
          const row = before!.find(([id]) => id === d.id)!;
          expect(d.amount).toBeGreaterThanOrEqual(0);
          expect(d.amount).toBeLessThanOrEqual(d.limit);
          if (!d.grow && !d.rest) expect(d.amount + d.mined).toBe(row[2] + row[5]);
          // Mit Restader nie mehr, als da war und seither nachkam.
          if (d.rest) expect(d.amount + d.mined).toBeLessThanOrEqual(row[2] + row[5] + Math.ceil((5 * HOUR) / d.rest));
          if (spent() === 1) continue;
          all++;
          const want = exact.sites[0]!.deposits.get(d.id)!.mined;
          if (Math.abs(d.mined - want) > 2 + 0.05 * want) off++;
        }
        expect(compareWithOracle(factory, 200, 20)).toBeNull();
      }
    }
    console.log(`Schätzung: ${off} von ${all} Vorkommen über 5 Prozent daneben`);
    expect(off / all).toBeLessThan(0.02);
  });
});
