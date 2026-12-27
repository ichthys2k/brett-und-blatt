import { describe, expect, it } from 'vitest';
import {
  BUILDING, RECIPES, TICKS_PER_MINUTE, WARE, advanceSite, applyCommand, catchUp, createFactory, createSite, defaultRecipe, giveToMachine,
  loadFactory, planFold, saveFactory, siteFingerprint, siteFromImage, siteImage, takeFromMachine, unfoldEdit,
} from '../src';
import type { BuildingNode, Factory, FoldPlan, SavedFactory, Site } from '../src';
import { bookedGoods, builder, countGoods, must, randomChain, randomFrom, testSite } from '../src/testing';
import { strandItems } from '../src/topology';
import { compareWithOracle } from './helfer';

const twin = (site: Site): Site => siteFromImage(site.spec, siteImage(site))!.site;
const planned = (site: Site, from: number, to: number): FoldPlan => {
  const plan = planFold(site, from, to);
  if (typeof plan === 'string') throw new Error(plan);
  return plan;
};
const folded = (site: Site): BuildingNode[] => [...site.buildings.values()].filter((b) => b.fold);
const total = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);
/** Ware im Umlauf, um Verbrauch und Herstellung bereinigt. */
const goodsOf = (site: Site): number[] => {
  const factory = createFactory([site]);
  const booked = bookedGoods(factory);
  return countGoods(factory).map((n, w) => n - booked[w]!);
};

/** Prüffabriken, die sich falten lassen und deren Bahnen danach alle am Haus hängen. */
function* chains(count: number, scarce = false): Generator<{ seed: number; site: Site; plan: FoldPlan }> {
  for (let seed = 1, found = 0; found < count; seed++) {
    const chain = randomChain(seed, scarce);
    if (!chain) continue;
    advanceSite(chain.site, 600);
    const plan = planFold(chain.site, chain.from, chain.to);
    if (typeof plan === 'string') {
      expect(plan, `Startwert ${seed}`).toBe('few');
      continue;
    }
    if (plan.open > 0) continue;
    found++;
    yield { seed, site: chain.site, plan };
  }
}

/** Bau, Bestand, Werkstätten und jede Ware auf ihrem Feld (beim Umbau rückt eine Ware höchstens innerhalb ihres Feldes). */
function content(site: Site): unknown {
  const { nextBuilding: _, strands: _strands, ...image } = siteImage(site);
  const items = [...site.strands.values()].flatMap((s) => strandItems(site, s).map((i) => [i.lane, i.ware])).sort((a, b) => a[0]! - b[0]!);
  return { ...image, items };
}

describe('A8: Leistung des gefalteten Hauses', () => {
  /** Lieferung und Verbrauch in einer Stunde, offen und gefaltet. Fünf Stunden Anlauf, damit im offenen Bau auch die Lager voll sind. */
  const compare = (count: number, scarce: boolean): { product: number; ingredient: number; exact: number } => {
    let [product, ingredient, exact] = [0, 0, 0];
    for (const { seed, site, plan } of chains(count, scarce)) {
      const open = twin(site);
      must(site, { kind: 'edit', edit: plan.edit });
      if (plan.exact) exact++;
      const [a, b] = [open, site].map((s) => {
        advanceSite(s, s.tick + 300 * TICKS_PER_MINUTE);
        const [delivered, stock] = [[...s.delivered], [...s.stock]];
        advanceSite(s, s.tick + 60 * TICKS_PER_MINUTE);
        return { out: total(s.delivered) - total(delivered), used: stock.map((n, w) => n - s.stock[w]!) };
      }) as [{ out: number; used: number[] }, { out: number; used: number[] }];
      expect(a.out, `Startwert ${seed}`).toBeGreaterThan(0);
      product = Math.max(product, Math.abs(b.out / a.out - 1));
      if (!scarce) a.used.forEach((n, w) => n > 0 && (ingredient = Math.max(ingredient, Math.abs(b.used[w]! / n - 1))));
    }
    return { product, ingredient, exact };
  };

  it('weicht bei 100 Prüffabriken höchstens 1 Prozent vom offenen Bau ab, bei Produkten wie bei Zutaten', () => {
    const { product, ingredient, exact } = compare(100, false);
    console.log(`Falten, 100 Prüffabriken: Produkte höchstens ${(product * 100).toFixed(2)} %, Zutaten ${(ingredient * 100).toFixed(2)} % daneben, ${exact} exakt wiederholt`);
    expect(product).toBeLessThanOrEqual(0.01);
    expect(ingredient).toBeLessThanOrEqual(0.01);
  }, 120_000);

  it('bleibt auch bei knappen Zutaten nah am offenen Bau', () => {
    const { product } = compare(100, true);
    console.log(`Falten mit knappen Zutaten, 100 Prüffabriken: höchstens ${(product * 100).toFixed(2)} % daneben`);
    expect(product).toBeLessThanOrEqual(0.01);
  }, 120_000);

  it('gibt seine Waren gleichmäßig ab, nicht im Schwall', () => {
    const { site, plan } = [...chains(8)].find(({ plan: p }) => p.fold.outputs[0]![1] >= 2)!;
    must(site, { kind: 'edit', edit: plan.edit });
    advanceSite(site, site.tick + 20 * TICKS_PER_MINUTE);
    const each = plan.fold.ticks / plan.fold.outputs[0]![1];
    let [last, made] = [-1, folded(site)[0]!.total];
    for (let i = 0; i < 4000; i++) {
      advanceSite(site, site.tick + 1);
      const { total: now } = folded(site)[0]!;
      if (now === made) continue;
      expect(now - made).toBe(1);
      if (last >= 0) expect(Math.abs(site.tick - last - each)).toBeLessThanOrEqual(1);
      [last, made] = [site.tick, now];
    }
    expect(last).toBeGreaterThan(0);
  });
});

describe('A8: hin und zurück', () => {
  it('stellt sofort wieder genau denselben Bau mit jeder Ware her, ob auseinandergefaltet oder zurückgenommen', () => {
    for (const { seed, site, plan } of chains(60)) {
      const [before, goods] = [content(site), goodsOf(site)];
      const result = applyCommand(site, { kind: 'edit', edit: plan.edit });
      if (!result.ok) throw new Error(result.reason);
      expect(goodsOf(site), `Startwert ${seed}`).toEqual(goods);
      expect(site.machines).toBe(1);
      const other = twin(site);
      must(site, { kind: 'edit', edit: unfoldEdit(site, folded(site)[0]!.id)! });
      expect(content(site), `Startwert ${seed}`).toEqual(before);
      const redo = applyCommand(other, { kind: 'edit', edit: JSON.parse(JSON.stringify(result.undo)) as typeof result.undo });
      if (!redo.ok) throw new Error(redo.reason);
      expect(content(other), `Startwert ${seed}`).toEqual(before);
      must(other, { kind: 'edit', edit: redo.undo });
      expect(goodsOf(other)).toEqual(goods);
      expect(folded(other)).toHaveLength(1);
    }
  }, 60_000);

  it('verliert auch nach langer Zeit, beim Abreißen und Laden keine Ware', () => {
    for (const { seed, site, plan } of chains(60)) {
      const random = randomFrom(seed);
      let factory: Factory = createFactory([site]);
      const start = countGoods(factory).map((n, w) => n - bookedGoods(factory)[w]!);
      const balanced = (when: string): void =>
        expect(countGoods(factory).map((n, w) => n - bookedGoods(factory)[w]!), `Startwert ${seed}, ${when}`).toEqual(start);
      must(site, { kind: 'edit', edit: plan.edit });
      balanced('gefaltet');
      advanceSite(site, site.tick + 1 + random(20_000));
      balanced('gelaufen');
      const loaded = loadFactory([site.spec], JSON.parse(JSON.stringify(saveFactory(factory))) as SavedFactory);
      if (!loaded.ok) throw new Error(loaded.reason);
      expect(loaded.emptied).toEqual([]);
      expect(siteFingerprint(loaded.factory.sites[0]!)).toBe(siteFingerprint(site));
      factory = loaded.factory;
      const again = factory.sites[0]!;
      const house = folded(again)[0]!;
      if (random(3) === 0) must(again, { kind: 'remove', cells: [house.at] });
      else {
        must(again, { kind: 'edit', edit: unfoldEdit(again, house.id)! });
        expect(again.machines).toBe(plan.area.workshops);
        expect(folded(again)).toHaveLength(0);
      }
      balanced('auseinander');
      advanceSite(again, again.tick + 5000);
      balanced('danach');
    }
  }, 60_000);

  it('lässt ruhende Waren im Bestand, wenn sie beim Zurücknehmen fehlen', () => {
    const { site, plan } = [...chains(1)][0]!;
    const result = applyCommand(site, { kind: 'edit', edit: plan.edit });
    if (!result.ok) throw new Error(result.reason);
    const back = applyCommand(site, { kind: 'edit', edit: result.undo });
    if (!back.ok) throw new Error(back.reason);
    advanceSite(site, site.tick + 3000);
    site.stock.fill(0);
    must(site, { kind: 'edit', edit: back.undo });
    expect(site.stock.every((n) => n >= 0)).toBe(true);
    expect(folded(site)).toHaveLength(1);
  });
});

describe('A8: gefaltete Häuser in allen Rechenwegen', () => {
  it('rechnet Takt für Takt wie die Vergleichsrechnung, auch angetrieben, abgestellt und mit Handgriffen', () => {
    for (const { seed, site, plan } of chains(40, true)) {
      must(site, { kind: 'edit', edit: plan.edit });
      expect(compareWithOracle(createFactory([site]), 3000, 1), `Startwert ${seed}`).toBeNull();
      // Ohne Wasserräder läuft ein Haus, das Kraft braucht, halb so schnell.
      const wheels = [...site.buildings.values()].filter((b) => b.type.key === 'water-wheel').map((b) => b.at);
      if (wheels.length > 0) must(site, { kind: 'remove', cells: wheels });
      const house = folded(site)[0]!;
      takeFromMachine(site, house.id, 2);
      giveToMachine(site, house.id, plan.fold.inputs[0]![0], 3);
      expect(house.powered).toBe(false);
      expect(compareWithOracle(createFactory([site]), 2000, 7), `Startwert ${seed}`).toBeNull();
    }
  }, 120_000);

  it('holt die Abwesenheit genau so nach wie die volle Rechnung', () => {
    let factory: Factory;
    for (const { seed, site, plan } of chains(25, true)) {
      must(site, { kind: 'edit', edit: plan.edit });
      const slow = twin(site);
      const ticks = 3 * 60 * TICKS_PER_MINUTE + seed;
      const result = catchUp(createFactory([site]), ticks);
      factory = result.factory;
      expect(result.estimated).toBe(0);
      advanceSite(slow, slow.tick + ticks);
      expect(siteFingerprint(factory.sites[0]!), `Startwert ${seed}`).toBe(siteFingerprint(slow));
    }
  }, 60_000);

  it('hält beide Produkte im Gleichschritt: Ist eines voll, wartet das ganze Haus', () => {
    const site = createSite(testSite(40, 20), { [WARE.clay]: 1e6, [WARE.wood]: 1e6 });
    const { place, belt } = builder(site);
    place('yard', 1, 1, WARE.clay);
    place('yard', 1, 8, WARE.wood);
    place('brickworks', 10, 1);
    place('sawmill', 10, 9);
    place('target', 20, 1);
    place('target', 20, 9);
    belt([[4, 1], [9, 1]]);
    belt([[4, 8], [7, 8], [7, 2], [9, 2]]);
    belt([[4, 9], [9, 9]]);
    belt([[12, 1], [19, 1]]);
    belt([[12, 9], [19, 9]]);
    const plan = planned(site, 5, 12 * 40 + 14);
    expect(plan.fold.inputs.map(([w]) => w)).toEqual([WARE.wood, WARE.clay]);
    expect(plan.fold.outputs).toHaveLength(2);
    // Zwei Produkte führt der Kern nicht von selbst auf zwei Bahnen.
    expect(plan.open).toBe(2);
    must(site, { kind: 'edit', edit: plan.edit });
    advanceSite(site, 4000);
    const [house] = folded(site);
    expect(house!.status).toBe('blocked');
    const made = house!.total;
    advanceSite(site, 8000);
    expect(house!.total).toBe(made);
    expect(compareWithOracle(createFactory([site]), 500, 1)).toBeNull();
  });
});

describe('A8: Grenzen und Preis', () => {
  const chain = (charged = false): Site => {
    const site = createSite(testSite(40, 20, { charged, maxMachines: 4 }), { [WARE.grain]: 1e6, [WARE.water]: 1e6, [WARE.board]: 100 });
    const { place, belt } = builder(site);
    place('yard', 1, 1, WARE.grain);
    place('yard', 1, 8, WARE.water);
    place('mill', 10, 1);
    place('kneading-room', 18, 1);
    place('target', 26, 1);
    belt([[4, 1], [9, 1]]);
    belt([[12, 1], [17, 1]]);
    belt([[4, 8], [18, 8], [18, 3]], 3);
    belt([[20, 1], [25, 1]]);
    return site;
  };
  const cell = (x: number, y: number): number => y * 40 + x;

  it('nennt den Grund, wenn ein Rahmen nicht passt', () => {
    const site = chain();
    expect(planFold(site, cell(10, 0), cell(12, 4))).toBe('few');
    expect(planFold(site, cell(11, 0), cell(22, 4))).toBe('half');
    expect(planFold(site, cell(0, 0), cell(22, 9))).toBe('outside');
    expect(planFold(site, cell(8, 0), cell(27, 9))).toBe('outside');
    must(site, { kind: 'remove', cells: [cell(22, 1)] });
    expect(planFold(site, cell(8, 0), cell(21, 5))).toBe('idle');
    const other = chain();
    must(other, { kind: 'edit', edit: planned(other, cell(8, 0), cell(21, 5)).edit });
    expect(planFold(other, cell(8, 0), cell(21, 5))).toBe('folded');
    const mixed = chain();
    must(mixed, { kind: 'configure', id: 2, filter: WARE.wood });
    builder(mixed).belt([[4, 8]], 3);
    must(mixed, { kind: 'remove', cells: [cell(4, 7)].concat([cell(5, 1)]) });
    must(mixed, { kind: 'place', type: BUILDING.merger, at: cell(5, 1) });
    builder(mixed).belt([[5, 7], [5, 2]], 3);
    builder(mixed).belt([[4, 8], [5, 8]], 3);
    expect(planFold(mixed, cell(8, 0), cell(21, 5))).toBe('mixed');
  });

  it('zählt als ein Haus und ist so viel wert wie die Werkstätten darin', () => {
    const site = chain(true);
    expect(site.stock[WARE.board]).toBe(80);
    const plan = planned(site, cell(8, 0), cell(21, 5));
    expect(plan).toMatchObject({ exact: true, open: 0, area: { workshops: 2 } });
    must(site, { kind: 'edit', edit: plan.edit });
    expect([site.machines, site.stock[WARE.board]]).toEqual([1, 80]);
    must(site, { kind: 'remove', cells: [plan.at] });
    expect([site.machines, site.stock[WARE.board]]).toEqual([0, 100]);
    // Eine Kopie kostet dasselbe und kommt ohne ruhende Waren.
    const add = { id: site.nextBuilding, type: BUILDING.folded, at: cell(30, 10), recipe: -1, filter: -1, fold: plan.fold };
    const goods = goodsOf(site);
    must(site, { kind: 'edit', edit: { addBuildings: [add] } });
    expect(site.stock[WARE.board]).toBe(80);
    expect(goodsOf(site)).toEqual(goods);
    // Mit falschem oder ohne Innenleben gibt es kein Haus, und kein anderes trägt eines.
    for (const fold of [undefined, { ...plan.fold, ticks: 0 }, { ...plan.fold, inputs: [] }, { ...plan.fold, buildings: [{ ...plan.fold.buildings[0]!, at: 1e6 }] }]) {
      expect(applyCommand(site, { kind: 'edit', edit: { addBuildings: [{ ...add, id: 90, at: 0, fold }] } })).toEqual({ ok: false, reason: 'unknown' });
    }
    expect(applyCommand(site, { kind: 'edit', edit: { addBuildings: [{ ...add, id: 90, at: cell(35, 1), type: BUILDING.mill, recipe: defaultRecipe(BUILDING.mill) }] } })).toEqual({ ok: false, reason: 'unknown' });
  });

  it('faltet 40 Werkstätten zügig, 41 nicht mehr', () => {
    const site = createSite(testSite(128, 40), { [WARE.wood]: 1e6 });
    const { place, belt } = builder(site);
    place('yard', 0, 0, WARE.wood);
    for (let i = 0; i < 41; i++) {
      const [x, y] = [6 + (i % 14) * 8, 2 + Math.floor(i / 14) * 10];
      place('sawmill', x, y);
      place('store', x, y + 4);
      belt([[x, y + 2], [x, y + 3]]);
    }
    belt([[3, 1], [6, 1]], 1);
    belt([[6, 8], [6, 9]], 1);
    place('target', 6, 10);
    expect(planFold(site, 5, 39 * 128 + 127)).toBe('outside');
    expect(planFold(site, 5, 25 * 128 + 127)).toBe('outside');
    const start = performance.now();
    const plan = planFold(site, 5, 7 * 128 + 127);
    expect(typeof plan).toBe('object');
    const ms = performance.now() - start;
    console.log(`Falten mit 40 Werkstätten: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(2000);
    must(site, { kind: 'remove', cells: [10 * 128 + 6] });
    expect(planFold(site, 5, 39 * 128 + 127)).toBe('many');
    expect(RECIPES).toHaveLength(24);
  });
});
