import { describe, expect, it } from 'vitest';
import {
  BUILDING, RECIPES, TICKS_PER_MINUTE, WARE, advanceFactory, advanceSite, applyCommand, catchUp, changeDeposit, createFactory,
  createSite, defaultRecipe, factoryFingerprint, loadFactory, putDeposit, saveFactory, siteFingerprint, tipTrouble,
} from '../src';
import type { Factory, Site, SiteSpec } from '../src';
import { bookedGoods, builder, countGoods, must, randomFrom, testSite } from '../src/testing';
import { compareWithOracle } from './helfer';

const HOUR = 60 * TICKS_PER_MINUTE;
const spoil = (key: 'quarry' | 'gravel-bank' | 'ore-mine'): number => RECIPES.findIndex((r) => r.building === BUILDING[key] && r.spoil === 4);
const only = (site: Site, key: string) => [...site.buildings.values()].find((b) => b.type.key === key)!;
const heap = (site: Site, id = 2): number => site.deposits.get(id)!.amount;

/** Was hergestellt und weder verbraucht noch geliefert ist, liegt auf Bahnen, in Häusern, im Bestand oder auf Halden. */
function balanced(factory: Factory): void {
  const booked = bookedGoods(factory);
  const there = countGoods(factory);
  expect(there[WARE.soil]).toBe(booked[WARE.soil]);
}

const reload = (factory: Factory): Factory => {
  const r = loadFactory(factory.sites.map((s) => s.spec), JSON.parse(JSON.stringify(saveFactory(factory))) as Record<string, string>);
  if (!r.ok) throw new Error(r.reason);
  expect(r.emptied).toEqual([]);
  return r.factory;
};

/**
 * Steinbruch links, dahinter eine Sortierweiche: Erde fährt geradeaus zur Kippe (oder mit `end: false` in eine Sackgasse),
 * der Stein biegt ab zum Ziel. `limit` ist die Größe der Halde, ohne Angabe gibt es keine.
 */
function pit({ limit, tip = true, more = {} }: { limit?: number; tip?: boolean; more?: Partial<SiteSpec> } = {}): Site {
  const site = createSite(testSite(16, 10, more));
  const { place, belt } = builder(site);
  must(site, { kind: 'place', type: BUILDING.quarry, at: 4 * 16, recipe: spoil('quarry') });
  place('sorter', 6, 4, WARE.soil);
  place('target', 10, 6);
  belt([[2, 4], [5, 4]]);
  belt([[7, 4], [9, 4]]);
  belt([[6, 5], [6, 6], [9, 6]], 0);
  if (tip) place('tip', 10, 3);
  if (limit !== undefined) expect(putDeposit(site, { id: 2, ware: WARE.soil, cells: [3 * 16 + 12], amount: 0, limit, grow: 0 })).toBe(true);
  return site;
}
const stone = (site: Site, more: { amount?: number; rest?: number } = {}): void => {
  const amount = more.amount ?? 100_000;
  expect(putDeposit(site, { id: 1, ware: WARE.limestone, cells: [4 * 16], amount, limit: 100_000, grow: 0, rest: more.rest })).toBe(true);
};
/** Abraum je vollem Viertel; das laufende Stück ist noch nicht hergestellt. */
const quarter = (site: Site): void => expect(site.produced[WARE.soil]).toBe(Math.floor(site.produced[WARE.limestone]! / 4));

describe('Abraum', () => {
  it('hat eigene Rezepte für Steinbruch, Kiesbank und Erzgrube, die alten bleiben die Vorgabe', () => {
    for (const key of ['quarry', 'gravel-bank', 'ore-mine'] as const) {
      const [old, fresh] = [RECIPES[defaultRecipe(BUILDING[key])]!, RECIPES[spoil(key)]!];
      expect([old.spoil, old.outputs.length]).toEqual([undefined, 1]);
      expect([fresh.ticks, fresh.outputs]).toEqual([old.ticks, [...old.outputs, [WARE.soil, 1]]]);
      expect(fresh.id).toBeGreaterThan(71);
    }
    const site = createSite(testSite(8, 8));
    builder(site).place('quarry', 0, 0);
    advanceSite(site, HOUR);
    expect(site.produced[WARE.soil]).toBe(0);
  });

  it('fällt beim vierten Arbeitsgang an, nicht gebündelt', () => {
    const site = pit({ limit: 100_000 });
    for (let tick = 40; tick <= 1620; tick += 20) {
      advanceSite(site, tick);
      quarter(site);
    }
    const q = only(site, 'quarry');
    expect(site.produced[WARE.limestone]).toBe(40);
    expect([site.produced[WARE.soil], q.total, q.step]).toEqual([10, 50, 0]);
    advanceSite(site, 5 * TICKS_PER_MINUTE);
    expect(heap(site)).toBeGreaterThan(30);
    expect(only(site, 'tip').total).toBe(heap(site));
    balanced(createFactory([site]));
  });

  it('steht, wenn die Erde nicht wegkommt, und läuft weiter, sobald eine Kippe da ist', () => {
    const site = pit({ limit: 100_000, tip: false });
    advanceSite(site, 10 * TICKS_PER_MINUTE);
    const q = only(site, 'quarry');
    // Erde und Stein teilen sich die erste Bahn: Staut die Erde an der Weiche, bleibt auch der Stein dahinter stehen.
    expect(q.status).toBe('blocked');
    expect(q.output[1]).toBeGreaterThan(0);
    const before = site.produced[WARE.limestone]!;
    advanceSite(site, 20 * TICKS_PER_MINUTE);
    expect(site.produced[WARE.limestone]).toBe(before);
    builder(site).place('tip', 10, 3);
    advanceSite(site, 25 * TICKS_PER_MINUTE);
    expect(site.produced[WARE.limestone]).toBeGreaterThan(before + 50);
    balanced(createFactory([site]));
  });

  it('gibt auch vom Restader jedes vierte Mal Erde', () => {
    const site = pit({ limit: 100_000, more: { mined: [WARE.limestone] } });
    stone(site, { amount: 0, rest: 100 });
    advanceSite(site, 10 * TICKS_PER_MINUTE);
    expect(site.produced[WARE.limestone]).toBeGreaterThan(100);
    expect(site.produced[WARE.limestone]).toBeLessThanOrEqual(120);
    quarter(site);
    expect(site.deposits.get(1)!.mined - site.produced[WARE.limestone]!).toBeLessThanOrEqual(1);
    balanced(createFactory([site]));
  });

  it('füllt die Halde bis zur Grenze, dann staut die Bahn', () => {
    const site = pit({ limit: 3 });
    advanceSite(site, 20 * TICKS_PER_MINUTE);
    const tip = only(site, 'tip');
    expect([heap(site), tip.total, tipTrouble(site, tip), site.delivered[WARE.soil]]).toEqual([3, 3, 'full', 0]);
    expect(only(site, 'quarry').status).toBe('blocked');
    balanced(createFactory([site]));
    // Halde abgetragen oder vergrößert: Die Kippe nimmt wieder an.
    expect(changeDeposit(site, 2, -2)).toBe(-2);
    advanceSite(site, 30 * TICKS_PER_MINUTE);
    expect([heap(site), tip.total]).toEqual([3, 5]);
    expect(putDeposit(site, { id: 2, ware: WARE.soil, cells: [3 * 16 + 12], amount: 3, limit: 8, grow: 0 })).toBe(true);
    advanceSite(site, 40 * TICKS_PER_MINUTE);
    expect([heap(site), tip.total, tipTrouble(site, tip)]).toEqual([8, 10, 'full']);
  });

  it('nimmt nur Erde, nur auf eine Halde daneben, und die kleinste Kennung gilt', () => {
    const site = pit();
    const tip = only(site, 'tip');
    advanceSite(site, 5 * TICKS_PER_MINUTE);
    expect([tipTrouble(site, tip), tip.total]).toEqual(['missing', 0]);
    // Weder nachwachsende Erde noch ein anderer Stoff ist eine Halde.
    putDeposit(site, { id: 3, ware: WARE.soil, cells: [3 * 16 + 12], amount: 0, limit: 50, grow: 20 });
    putDeposit(site, { id: 4, ware: WARE.limestone, cells: [3 * 16 + 12], amount: 0, limit: 50, grow: 0 });
    expect(tipTrouble(site, tip)).toBe('missing');
    putDeposit(site, { id: 9, ware: WARE.soil, cells: [3 * 16 + 12], amount: 0, limit: 50, grow: 0 });
    expect(tip.deposit!.id).toBe(9);
    putDeposit(site, { id: 7, ware: WARE.soil, cells: [5 * 16 + 10], amount: 0, limit: 50, grow: 0 });
    expect(tip.deposit!.id).toBe(7);
    advanceSite(site, 10 * TICKS_PER_MINUTE);
    expect([heap(site, 7) > 0, heap(site, 9)]).toEqual([true, 0]);

    // Stein auf der Bahn zur Kippe bleibt liegen.
    const wrong = createSite(testSite(12, 6));
    const { place, belt } = builder(wrong);
    place('quarry', 0, 2);
    place('tip', 6, 2);
    belt([[2, 2], [5, 2]]);
    putDeposit(wrong, { id: 1, ware: WARE.soil, cells: [1 * 12 + 6], amount: 0, limit: 9, grow: 0 });
    advanceSite(wrong, 5 * TICKS_PER_MINUTE);
    expect([heap(wrong, 1), only(wrong, 'quarry').status]).toEqual([0, 'blocked']);
  });

  it('übersteht Abreißen und Zurücknehmen mitten in der Arbeit', () => {
    for (let tick = 130; tick <= 250; tick += 20) {
      const site = pit({ limit: 100_000, tip: false });
      advanceSite(site, tick);
      const before = siteFingerprint(site);
      const removed = applyCommand(site, { kind: 'remove', cells: [4 * 16] });
      if (!removed.ok) throw new Error(removed.reason);
      balanced(createFactory([site]));
      must(site, { kind: 'edit', edit: removed.undo });
      expect(siteFingerprint(site), `Takt ${tick}`).toBe(before);
    }
  });

  it('zählt nach einem Rezeptwechsel neu und stellt den Zähler beim Zurücknehmen wieder her', () => {
    const site = pit({ limit: 100_000 });
    advanceSite(site, 110);
    const q = only(site, 'quarry');
    expect(q.step).toBe(2);
    const before = siteFingerprint(site);
    const changed = applyCommand(site, { kind: 'configure', id: q.id, recipe: defaultRecipe(BUILDING.quarry) });
    if (!changed.ok) throw new Error(changed.reason);
    expect(q.step).toBe(0);
    reload(createFactory([site]));
    must(site, { kind: 'edit', edit: changed.undo });
    expect([q.step, siteFingerprint(site)]).toEqual([2, before]);
  });

  it.each([0, 1, 2, 3])('lädt bei Zählerstand %i und rechnet genauso weiter', (step) => {
    const control = createFactory([pit({ limit: 100_000 })]);
    // Ein Arbeitsgang dauert 40 Takte, nach zehn steht der Zähler auf 2.
    advanceFactory(control, 400 + 40 * ((step + 2) % 4) + 17);
    expect(only(control.sites[0]!, 'quarry').step).toBe(step);
    const loaded = reload(control);
    expect(only(loaded.sites[0]!, 'quarry').step).toBe(step);
    expect(factoryFingerprint(loaded)).toBe(factoryFingerprint(control));
    for (const factory of [control, loaded]) advanceFactory(factory, 3000);
    expect(factoryFingerprint(loaded)).toBe(factoryFingerprint(control));
  });
});

/**
 * Zufällige Abraumfabrik: bis zu vier Gruben untereinander, je mit Sortierweiche, Kippe, Sackgasse oder Ziel. Halden klein, groß
 * oder gar nicht, Gestein manchmal knapp oder nur noch Restader.
 */
function randomPits(seed: number): Site {
  const random = randomFrom(seed);
  const width = 40;
  const site = createSite(testSite(width, 36, { mined: [WARE.limestone, WARE['river-sand']], stockLimit: 30 }));
  const { place, belt } = builder(site);
  for (let k = 0; k < 1 + random(4); k++) {
    const y = 1 + 8 * k;
    const key = (['quarry', 'quarry', 'gravel-bank', 'ore-mine'] as const)[random(4)]!;
    const [split, far] = [4 + random(8), 16 + random(20)];
    must(site, { kind: 'place', type: BUILDING[key], at: y * width, recipe: random(6) === 0 ? defaultRecipe(BUILDING[key]) : spoil(key) });
    const soil = WARE.soil;
    place('sorter', split, y, soil);
    belt([[2, y], [split - 1, y]], 0, random(3) === 0 ? 2 : 1);
    belt([[split + 1, y], [far - 1, y]], 0);
    const end = random(8);
    if (end > 0) place('tip', far, y);
    if (end === 1) place('store', far - 3, y + 1);
    const low = random(3) === 0 ? 'store' : 'target';
    place(low, split + 3, y + 3);
    belt([[split, y + 1], [split, y + 3], [split + 2, y + 3]], 0);
    if (random(8) > 0) {
      const limit = 1 + random([3, 40, 700, 50_000][random(4)]!);
      putDeposit(site, { id: 10 + k, ware: soil, cells: [(y + 2) * width + far], amount: random(4) === 0 ? random(limit + 1) : 0, limit, grow: 0 });
    }
    if (key !== 'ore-mine' && random(4) > 0) {
      const ware = key === 'quarry' ? WARE.limestone : WARE['river-sand'];
      const limit = [5, 90, 2000, 100_000][random(4)]!;
      const rest = random(2) ? 20 * (1 + random(20)) : 0;
      putDeposit(site, { id: 1 + k, ware, cells: [y * width], amount: limit, limit, grow: rest ? 0 : random(3) ? 0 : 20 * (1 + random(9)), rest });
    }
  }
  return site;
}
/** Mit angefangenem Bestand zählt die Bilanz nur den Zuwachs. */
const startHeaps = (site: Site): number => [...site.deposits.values()].reduce((n, d) => n + (d.ware === WARE.soil ? d.amount : 0), 0);
const sameBalance = (factory: Factory, start: number): void => expect(countGoods(factory)[WARE.soil]! - start).toBe(bookedGoods(factory)[WARE.soil]);

describe('Abraum in Zufallsfabriken', () => {
  it('rechnet im Kern wie in der Vergleichsrechnung', () => {
    let tipped = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const site = randomPits(seed);
      const start = startHeaps(site);
      const factory = createFactory([site]);
      expect(compareWithOracle(factory, 3000, 1 + (seed % 37)), `Startwert ${seed}`).toBeNull();
      tipped += startHeaps(factory.sites[0]!) - start;
      sameBalance(factory, start);
    }
    expect(tipped).toBeGreaterThan(1000);
  });

  it('holt genau nach wie die volle Rechnung', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const [site, control] = [randomPits(seed), createFactory([randomPits(seed)])];
      const start = startHeaps(site);
      const ticks = (1 + (seed % 5)) * 20 * TICKS_PER_MINUTE + seed;
      const factory = catchUp(createFactory([site]), ticks).factory;
      advanceFactory(control, ticks);
      expect(factoryFingerprint(factory), `Startwert ${seed}`).toBe(factoryFingerprint(control));
      sameBalance(factory, start);
    }
  });

  it('erfindet und verliert beim Schätzen keine Erde', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const site = randomPits(seed);
      const start = startHeaps(site);
      const { factory } = catchUp(createFactory([site]), 8 * HOUR + seed, { spent: () => 1 });
      sameBalance(factory, start);
      for (const d of factory.sites[0]!.deposits.values()) {
        expect(d.amount, `Startwert ${seed}`).toBeGreaterThanOrEqual(0);
        expect(d.amount).toBeLessThanOrEqual(d.limit);
      }
      reload(factory);
    }
  });
});
