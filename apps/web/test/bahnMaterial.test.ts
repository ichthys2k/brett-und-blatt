/* Material für neue Gleise (Paket B6): Träger bringen es ans Lager am Anfang, erst dann liegt das Gleis. Nichts davon geht verloren. */
import { TRACK_RULES } from '@brett-und-blatt/bahn';
import { BUILDING, WARE, WARES, changeStock, type WareKey } from '@brett-und-blatt/fabrik';
import { gleisBestellungen, gleisRueckgabe, starteAnlieferung } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { Erdarbeit } from '@brett-und-blatt/fabrik-gelaende/erdarbeit';
import { geliefert } from '@brett-und-blatt/fabrik-gelaende/fuhren';
import type { Purse } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { HANG, exampleWorks, type Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { UNITS_PER_WARE } from '@brett-und-blatt/gelaende';
import { DigWork } from '@brett-und-blatt/graben';
import { DIG_VERSIONS, digPlace, freshDigSite, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RailEarth, layPlan, layReady } from '../src/console/bahn/railEarth';
import { RailGoods, priceOf } from '../src/console/bahn/railGoods';
import { EARTH_LINES, GOODS_LINES } from '../src/console/bahn/railGuide';
import { asRailPlan, planRail, trainTravel, type Peg, type RailPlan } from '../src/console/bahn/railModel';
import { createRailStore } from '../src/console/bahn/railStore';
import { advanceWorks } from '../src/console/fabrikGelaende/persist';
import { Runner } from '../src/console/fabrikGelaende/runner';

const welt = holeSpielWelt();
const peg = (x: number, z: number, extra: Partial<Peg> = {}): Peg => ({ x, z, up: 0, build: 'earth', rack: true, ...extra });
const PEGS = [peg(729, 962), peg(731, 858)];
const NOW = 1_800_000_000_000;
const KEYS = ['rail', 'sleeper', 'gravel', 'iron-gear', 'ashlar'] as const satisfies readonly WareKey[];

const purseOf = (goods: Partial<Record<string, number>> = {}): Purse => ({
  count: (key) => goods[key] ?? 0,
  take(key, n) {
    const taken = Math.min(n, goods[key] ?? 0);
    goods[key] = (goods[key] ?? 0) - taken;
    return taken;
  },
});

function fresh(delivery = true): Works {
  const works = exampleWorks(digPlace(welt));
  works.build(0, { art: 'haus', type: BUILDING['stack-yard'], feld: 4 * HANG.side + 20, ware: -1 });
  if (delivery) starteAnlieferung(works);
  return works;
}

/** Eine Seite, wie sie nach dem Laden dasteht. `planned`: mit Geländeaufträgen. */
function open(works: Works, { planned = false, purse = purseOf() as Purse | null } = {}) {
  const work = new DigWork(freshDigSite(welt, 'probe'), { ...digPlace(welt), land: { world: DIG_VERSIONS } });
  work.grounds = works.hills.flatMap((hill) => hill.orderGround ?? []);
  works.erdarbeit = new Erdarbeit(works, work);
  const runner = new Runner(works);
  runner.purse = purse;
  const earth = new RailEarth(works, work, planned);
  const store = createRailStore('test', () => works, false, undefined, () => earth);
  const goods = new RailGoods(runner, store);
  const sync = (): void => {
    goods.sync();
    layReady(runner, store, earth, goods);
    earth.sync(store.get().rails, true);
  };
  const stops = [runner.subscribe(() => goods.sync()), store.subscribe(() => goods.sync())];
  sync();
  const run = (seconds: number): void => {
    for (let n = 0; n < seconds * 4; n++) runner.frame(0.25, []);
    sync();
  };
  return { works, work, runner, earth, store, goods, sync, run, close: () => stops.forEach((stop) => stop()) };
}
type Page = ReturnType<typeof open>;

/** Sichert die Fabrik, schließt die Seite und lädt neu; die Planungen liegen in `localStorage`. */
function reload(page: Page, away = 0): Page {
  page.close();
  const works = advanceWorks(page.works, digPlace(welt), NOW, NOW + away);
  if (!works) throw new Error('Laden ging nicht');
  return open(works);
}

function draft(page: Page, pegs = PEGS): { plan: RailPlan; cost: ReturnType<typeof planRail>['survey']['cost'] } {
  const made = planRail(page.works, pegs, { earth: page.earth.ordering ? page.earth : null });
  expect(made.problems).toEqual([]);
  return { plan: asRailPlan(page.works, made)!, cost: made.survey.cost };
}
function order(page: Page, pegs = PEGS) {
  const made = draft(page, pegs);
  page.store.savePlan(made.plan);
  expect(page.goods.order(made.plan, made.cost)).toBe(true);
  return made;
}
/** Legt den Preis ins Baulager am Hang. */
function supply({ works }: Page, cost: { ware: string; count: number }[], part = 1): void {
  for (const [ware, n] of priceOf(cost)) changeStock(works.hills[0]!.site, ware, Math.floor(n * part));
}
/** Was für Gleise in Baulagern, Lagern, unterwegs und geliefert liegt. */
function total({ works }: Page): Record<string, number> {
  const werk = works.fuhrwerk!;
  return Object.fromEntries(KEYS.map((key) => {
    let n = 0;
    for (const { site } of works.hills) {
      n += site.stock[WARE[key]]!;
      for (const b of site.buildings.values()) if (b.type.kind === 'store') n += b.input[WARE[key]]!;
    }
    for (const { id } of gleisBestellungen(works)) n += geliefert(werk, id)[key] ?? 0;
    for (const { fuhre } of werk.arbeiter) {
      const load = fuhre?.phase === 'bringen' ? werk.auftraege.find((o) => o.id === fuhre.auftrag) : undefined;
      if (load?.art === 'tragen' && 'ware' in load.last && load.last.ware === WARE[key]) n += fuhre!.menge / UNITS_PER_WARE;
    }
    return [key, n];
  }));
}
const yard = ({ works }: Page): Record<string, number> => Object.fromEntries(KEYS.map((key) => [key, works.hills.reduce((n, { site }) => n + site.stock[WARE[key]]!, 0)]));
/** Verlegt, auch wenn erst die Ware für den Zug zu wählen ist. */
function lay(page: Page): void {
  const { works, store, earth, goods, runner } = page;
  if (store.get().rails.length > 0) return;
  expect(earth.line(store.get().plans, goods)).toBe(EARTH_LINES.choose);
  expect(layPlan(runner, store, earth, 0, works.waresAt(earth.endsOf(store.get().plans[0]!)!.from)[0]!, goods)).toBe(true);
}

const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) });
});
afterEach(() => void vi.unstubAllGlobals());

describe('Material für neue Gleise', () => {
  it('jede Ware der Streckenpreise steht im Katalog, und Erdbau ändert nur die Quader', () => {
    const { way, rack, deck, pier, wall } = TRACK_RULES.rail;
    for (const rules of Object.values(TRACK_RULES)) {
      for (const price of [rules.way, rules.rack, rules.deck, rules.pier, rules.wall]) for (const key of Object.keys(price)) expect(WARES.some((w) => w.key === key), key).toBe(true);
    }
    expect(way.rail).toBeGreaterThan(0);
    const fixed = Object.keys({ ...way, ...rack });
    expect(Object.keys({ ...deck, ...pier, ...wall }).filter((key) => fixed.includes(key))).toEqual([]);
    expect(() => priceOf([{ ware: 'gibt-es-nicht', count: 1 }])).toThrow('gibt-es-nicht');
  });

  it('ohne Material bleibt es eine Planung und sagt, was fehlt; mit Material liegt das Gleis, und genau der Preis ist weg', () => {
    const page = open(fresh());
    const { plan, cost } = order(page);
    page.run(30);
    expect(page.store.get()).toMatchObject({ rails: [], plans: [plan] });
    expect(page.goods.stateOf(plan)).toMatchObject({ done: false, why: expect.stringContaining('Schiene') });
    expect(page.earth.line(page.store.get().plans, page.goods)).toBe(GOODS_LINES.missing);

    supply(page, cost, 2);
    page.run(5);
    expect(page.goods.stateOf(plan)!.why).toBeNull();
    expect(page.earth.line(page.store.get().plans, page.goods)).toBe(GOODS_LINES.working);
    const before = total(page);
    expect(layPlan(page.runner, page.store, page.earth, 0, WARE.limestone, page.goods)).toBe(false);
    page.run(600);
    lay(page);
    expect(page.store.get().plans).toEqual([]);
    expect(Object.keys(page.store.get().rails[0]!).sort()).toEqual(['delivered', 'from', 'line', 'to', 'track']);
    expect(gleisBestellungen(page.works)).toEqual([]);
    const price = Object.fromEntries(cost.map(({ ware, count }) => [ware, count]));
    for (const key of KEYS) expect(total(page)[key], key).toBe(before[key]! - (price[key] ?? 0));
    expect(yard(page)).toEqual(total(page));
  });

  it('was im Beutel ist, liegt sofort da', () => {
    const page = open(fresh());
    const { plan, cost } = draft(page);
    const bag = Object.fromEntries(cost.map(({ ware, count }) => [ware, count + 1]));
    page.runner.purse = purseOf(bag);
    expect(page.goods.missing({ area: 0, id: plan.from.id }, cost)).toBeNull();
    page.store.savePlan(plan);
    page.goods.order(plan, cost);
    expect(page.goods.stateOf(plan)!.done).toBe(true);
    expect(cost.map(({ ware }) => bag[ware])).toEqual(cost.map(() => 1));
  });

  it('Verwerfen und Ändern mitten in der Lieferung legen alles ins Baulager', () => {
    for (const change of ['drop', 'edit'] as const) {
      data.clear();
      const page = open(fresh());
      const { cost } = order(page);
      supply(page, cost);
      const all = total(page);
      while (!page.works.fuhrwerk!.arbeiter.some((a) => a.fuhre?.phase === 'bringen') || Object.values(geliefert(page.works.fuhrwerk!, gleisBestellungen(page.works)[0]!.id)).every((n) => n === 0)) page.run(1);
      expect(yard(page)).not.toEqual(all);
      if (change === 'drop') page.store.dropPlan(0);
      else {
        page.store.editPlan(0);
        page.store.savePlan(draft(page, [PEGS[0]!, peg(731, 859)]).plan);
      }
      expect(yard(page), change).toEqual(all);
      expect(gleisBestellungen(page.works)).toEqual([]);
      expect(page.runner.changes).toBeGreaterThan(0);
    }
  });

  it('findet nach dem Laden mitten in der Lieferung zur Planung zurück, auch wenn der Boden sich geändert hat', () => {
    const first = open(fresh());
    const { plan, cost } = order(first, [peg(729, 962, { build: 'wall' }), peg(730, 910, { up: 2.5, build: 'wall' }), peg(731, 858)]);
    expect(cost.some(({ ware }) => ware === 'ashlar')).toBe(true);
    supply(first, cost);
    first.run(40);
    const all = total(first);
    const state = first.goods.stateOf(plan)!;
    expect(state.goods.some(({ da }) => da > 0)).toBe(true);
    const saved = data.get('brett-und-blatt:bahnplan:test');
    const page = reload(first);
    // Der Preis der Mauer hinge jetzt an einem anderen Boden; bestellt bleibt bestellt.
    page.works.hills[0]!.level(30 * HANG.side + 60);
    expect(page.goods.stateOf(plan)).toEqual(state);
    expect(total(page)).toEqual(all);
    page.run(900);
    lay(page);
    expect(Object.values(total(page)).every((n) => n === 0)).toBe(true);
    // Weder Planung noch Fabrik haben ein neues Feld.
    expect(Object.keys((JSON.parse(saved!) as object[])[0]!).sort()).toEqual(['from', 'to', 'track']);
  });

  it('liefert während einer langen Pause fertig, wenn alles da ist', () => {
    const first = open(fresh());
    const { plan, cost } = order(first);
    supply(first, cost);
    first.run(1);
    const page = reload(first, 3_600_000);
    expect(page.goods.stateOf(plan)?.done ?? page.store.get().rails.length === 1).toBe(true);
    lay(page);
    expect(Object.values(total(page)).every((n) => n === 0)).toBe(true);
  });

  it('ohne passende Planung nach dem Laden liegt alles im Baulager', () => {
    const first = open(fresh());
    const { cost } = order(first);
    supply(first, cost);
    first.run(40);
    const all = total(first);
    expect(yard(first)).not.toEqual(all);
    data.clear();
    const page = reload(first);
    expect(gleisBestellungen(page.works)).toEqual([]);
    expect(yard(page)).toEqual(all);
  });

  it('gleiche Preise am selben Lager: im Besuch getrennt, nach dem Laden nur zugeordnet, wenn es aufgeht', () => {
    const twin = [peg(729, 962, { up: 0.5 }), peg(731, 858)];
    const first = open(fresh());
    const { plan, cost } = order(first);
    supply(first, cost);
    first.run(40);
    const all = total(first);
    const other = draft(first, twin);
    expect(other.cost).toEqual(cost);
    first.store.savePlan(other.plan);
    first.sync();
    expect([first.goods.stateOf(plan) !== null, first.goods.stateOf(other.plan)]).toEqual([true, null]);

    // Eine Bestellung, zwei mögliche Planungen: zurück ins Baulager, und beide lassen sich neu bestellen.
    const unsure = reload(first);
    expect([unsure.goods.stateOf(plan), unsure.goods.stateOf(other.plan)]).toEqual([null, null]);
    expect(yard(unsure)).toEqual(all);
    unsure.goods.order(plan, cost);
    unsure.goods.order(other.plan, cost);
    const both = reload(unsure);
    expect(both.goods.orderOf(plan)!.id).not.toBe(both.goods.orderOf(other.plan)!.id);
    expect(total(both)).toEqual(all);
  });

  it('fällt das Lager am Anfang weg, kommt das Material zurück', () => {
    const page = open(fresh());
    const { plan, cost } = order(page);
    supply(page, cost);
    page.run(40);
    const all = total(page);
    const { site } = page.works.hills[0]!;
    page.runner.build(0, { art: 'abreissen', felder: [site.buildings.get(plan.from.id)!.at] });
    expect(site.buildings.has(plan.from.id)).toBe(false);
    expect(page.goods.stateOf(plan)).toBeNull();
    expect(yard(page)).toEqual(all);
    expect(page.store.get().plans).toEqual([plan]);
  });

  it('mit Geländeauftrag zählen Boden und Material; wer nur den Boden bestellt hatte, erfährt es', () => {
    const page = open(fresh(), { planned: true });
    const { plan, cost } = draft(page);
    expect(page.earth.start(plan.track)).toBeNull();
    page.store.savePlan(plan);
    expect(page.earth.ready(plan, page.goods)).toBe(false);
    page.runner.purse = purseOf(Object.fromEntries(cost.map(({ ware, count }) => [ware, count])));
    page.goods.order(plan, cost);
    // Material da, Boden nicht.
    expect(page.goods.stateOf(plan)!.done).toBe(true);
    expect(page.earth.ready(plan, page.goods)).toBe(false);
    // Auch ein abgebrochener Auftrag macht den Weg nicht frei.
    page.earth.drop(plan.track);
    expect(page.earth.stateOf(plan.track)).toBeNull();
    expect(page.earth.ready(plan, page.goods)).toBe(false);
    page.earth.start(plan.track);
    page.work.orders.find((o) => o.origin === 'rail')!.done = true;
    expect(page.earth.ready(plan, page.goods)).toBe(true);
    // Boden fertig, Material nie bestellt.
    page.store.orders.clear();
    page.sync();
    expect(page.earth.line([plan], page.goods)).not.toBeNull();
    for (const o of gleisBestellungen(page.works)) page.runner.returnRail([o]);
    page.store.orders.clear();
    expect(page.earth.ready(plan, page.goods)).toBe(false);
    expect(page.earth.line([plan], page.goods)).toBe(GOODS_LINES.order);
  });

  it('Abbauen gibt genau das Gelieferte zurück, auch mehrfach und nach dem Laden', () => {
    let page = open(fresh());
    const { cost } = draft(page);
    supply(page, cost);
    const all = total(page);
    const price = Object.fromEntries(cost.map(({ ware, count }) => [ware, count]));
    for (let round = 0; round < 3; round++) {
      order(page);
      page.run(900);
      lay(page);
      expect(page.store.get().rails[0]!.delivered).toEqual(price);
      for (const key of KEYS) expect(total(page)[key], key).toBe(all[key]! - (price[key] ?? 0));
      page = reload(page);
      const rail = page.store.get().rails[0]!;
      expect(rail.delivered).toEqual(price);
      page.runner.removeRail(rail, () => page.store.remove(0));
      expect(page.store.get().rails).toEqual([]);
      expect(total(page), `Runde ${round}`).toEqual(all);
    }
  });

  it('sagt vorher, was nicht ins Lager passt; das kommt ins Baulager', () => {
    const page = open(fresh());
    const { plan, cost } = order(page);
    supply(page, cost);
    page.run(900);
    lay(page);
    const rail = page.store.get().rails[0]!;
    const { site } = page.works.hills[0]!;
    const store = site.buildings.get(plan.from.id)!;
    // Nur noch für fünf Waren Platz.
    store.input.fill(0);
    store.input[WARE.limestone] = store.type.capacity! - 5;
    const back = gleisRueckgabe(page.works, rail.from, rail.delivered!);
    expect(back.lager.reduce((n, [, count]) => n + count, 0)).toBe(5);
    const before = total(page);
    const inStore = [...store.input];
    page.runner.removeRail(rail, () => page.store.remove(0));
    for (const [ware, count] of back.lager) expect(store.input[ware]).toBe(inStore[ware]! + count);
    for (const { ware, count } of cost) expect(total(page)[ware]).toBe(before[ware]! + count);
    expect(back.baulager.length).toBeGreaterThan(0);
  });

  it('ein altes oder kostenloses Gleis gibt nichts zurück', () => {
    const page = open(fresh(false));
    // Wie „Gleis bauen“ im Bedienfeld ohne Material und ohne Geländeauftrag.
    const made = planRail(page.works, PEGS);
    const [from, to, track] = [made.from!, made.to!, made.track];
    page.runner.saveRail(from, to, page.works.waresAt(from)[0]!, trainTravel(made.survey.line!), track, (line, delivered) => {
      expect(delivered).toBeUndefined();
      page.store.add({ track, from, to, line });
    });
    const rail = page.store.get().rails[0]!;
    expect(rail).not.toHaveProperty('delivered');
    const before = yard(page);
    page.runner.removeRail(rail, () => page.store.remove(0));
    expect(page.store.get().rails).toEqual([]);
    expect(page.works.lines()).toEqual([]);
    expect(yard(page)).toEqual(before);
  });

  it('ohne Anlieferung, ohne Beutel und in der Gruppe kostet das Gleis nichts', () => {
    expect(open(fresh(false)).goods.on).toBe(false);
    expect(open(fresh(), { purse: null }).goods.on).toBe(false);
    const page = open(fresh());
    expect(page.goods.on).toBe(true);
    expect(new RailGoods(page.runner, createRailStore('gruppe', () => page.works, true)).on).toBe(false);
  });
});
