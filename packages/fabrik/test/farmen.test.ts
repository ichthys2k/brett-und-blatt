import { describe, expect, it } from 'vitest';
import {
  BUILDING, KERNEL_VERSION, RECIPES, TICKS_PER_MINUTE, WARE, advanceSite, applyCommand, catchUp, createFactory, createSite,
  factoryFingerprint, loadFactory, saveFactory,
} from '../src';
import type { BuildingKey, Factory, Site, WareKey } from '../src';
import { builder, must, randomFrom, testSite } from '../src/testing';
import { compareWithOracle } from './helfer';

const herdRecipe = (building: BuildingKey, ware: WareKey): number =>
  RECIPES.find((r) => r.building === BUILDING[building] && r.herd && r.outputs[0]![0] === WARE[ware])!.id;
const at = (site: Site, x: number, y: number): number => y * site.width + x;
const house = (site: Site, id = 1) => site.buildings.get(id)!;

/** Eine Farm mit Bahn zu einem Ziel. */
function farm(building: BuildingKey, ware: WareKey, herd: number): Site {
  const site = createSite(testSite(14, 6));
  must(site, { kind: 'place', type: BUILDING[building], at: at(site, 1, 2), recipe: herdRecipe(building, ware), herd });
  const { place, belt } = builder(site);
  place('target', 10, 2);
  belt([[3, 2], [9, 2]]);
  return site;
}

const reload = (factory: Factory): Factory => {
  const r = loadFactory(factory.sites.map((s) => s.spec), JSON.parse(JSON.stringify(saveFactory(factory))) as Record<string, string>);
  if (!r.ok) throw new Error(r.reason);
  expect(r.emptied).toEqual([]);
  return r.factory;
};

describe('Farmen', () => {
  it('liefert je Tier gleich viel: doppelt so viele Tiere, doppelt so viel Ware', () => {
    const per = (herd: number): number => {
      const site = farm('hen-run', 'eggs', herd);
      advanceSite(site, 60 * TICKS_PER_MINUTE + 1);
      return house(site).total;
    };
    expect([per(1), per(2), per(8)]).toEqual([30, 60, 240]);
  });

  it('steht ohne Tiere still und läuft an, sobald welche da sind', () => {
    const site = farm('sheep-pen', 'wool', 0);
    advanceSite(site, 10 * TICKS_PER_MINUTE);
    expect([house(site).total, house(site).status]).toEqual([0, 'starved']);
    const result = applyCommand(site, { kind: 'configure', id: 1, herd: 4 });
    expect(result.ok).toBe(true);
    advanceSite(site, 20 * TICKS_PER_MINUTE + 1);
    expect(house(site).total).toBe(40);
    if (!result.ok) return;
    // Rücknahme: wieder ohne Tiere.
    expect(applyCommand(site, { kind: 'edit', edit: result.undo }).ok).toBe(true);
    expect(house(site).herd).toBe(0);
  });

  it('nimmt nur so viele Tiere, wie hineinpassen, und nur in Farmen', () => {
    const site = farm('cow-pen', 'milk', 12);
    for (const herd of [13, -1, 1.5]) expect(applyCommand(site, { kind: 'configure', id: 1, herd }).ok, String(herd)).toBe(false);
    must(site, { kind: 'place', type: BUILDING.mill, at: at(site, 1, 4) });
    expect(applyCommand(site, { kind: 'configure', id: 3, herd: 1 }).ok).toBe(false);
  });

  it('gibt beim Weidehof Häute und Fleisch, ohne Herde bleibt er wie bisher', () => {
    const site = farm('ranch', 'hides', 12);
    advanceSite(site, 4 * TICKS_PER_MINUTE);
    expect(site.produced[WARE.hides]).toBe(site.produced[WARE.meat]);
    expect(site.produced[WARE.meat]).toBeGreaterThan(8);
    const old = createSite(testSite(14, 6));
    builder(old).place('ranch', 1, 2);
    advanceSite(old, 4 * TICKS_PER_MINUTE);
    expect([old.produced[WARE.meat], house(old).recipe!.ticks]).toEqual([0, 160]);
  });

  it('behält die Zahl beim Speichern, und das Nachholen rechnet wie am Stück', () => {
    const factory = createFactory([farm('farm-field', 'grain', 37)]);
    const loaded = reload(factory);
    expect(house(loaded.sites[0]!).herd).toBe(37);
    const jumped = reload(factory);
    advanceSite(factory.sites[0]!, 3 * 60 * TICKS_PER_MINUTE);
    expect(factoryFingerprint(catchUp(jumped, 3 * 60 * TICKS_PER_MINUTE).factory)).toBe(factoryFingerprint(factory));
    expect(KERNEL_VERSION).toBeGreaterThanOrEqual(8);
  });

  it('schätzt langsame Farmen auch ohne Rechenbudget nah am genauen Ergebnis', () => {
    for (const [ware, herd] of [['grain', 1], ['flax', 1], ['madder', 1], ['madder', 3]] as const) {
      const build = (): Factory => createFactory([farm('farm-field', ware, herd)]);
      const exact = build();
      advanceSite(exact.sites[0]!, 3 * 60 * TICKS_PER_MINUTE);
      const want = house(exact.sites[0]!).total;
      const got = house(catchUp(build(), 3 * 60 * TICKS_PER_MINUTE, { spent: () => 1 }).factory.sites[0]!).total;
      expect(Math.abs(got - want), `${ware} ${herd}: ${got} statt ${want}`).toBeLessThanOrEqual(Math.ceil(want / 8));
    }
  });

  it('weist eine unsinnige Zahl zurück, statt sie als null zu lesen', () => {
    const site = farm('hen-run', 'eggs', 4);
    expect(applyCommand(site, { kind: 'configure', id: 1, herd: Number.NaN }).ok).toBe(false);
    expect(applyCommand(site, { kind: 'place', type: BUILDING['hen-run'], at: at(site, 1, 4), herd: Number.NaN }).ok).toBe(false);
    expect(house(site).herd).toBe(4);
  });

  it('rechnet im Kern wie in der Vergleichsrechnung, auch wenn die Zahl sich ändert', () => {
    const farms = RECIPES.filter((r) => r.herd);
    for (let seed = 1; seed <= 60; seed++) {
      const random = randomFrom(seed);
      const site = createSite(testSite(24, 16));
      const { place, belt } = builder(site);
      for (const [i, y] of [1, 6, 11].entries()) {
        const r = farms[random(farms.length)]!;
        must(site, { kind: 'place', type: r.building, at: at(site, 1, y), recipe: r.id, herd: random(r.herd! + 1) });
        place(i === 1 ? 'store' : 'target', 14, y);
        belt([[3, y], [13, y]]);
      }
      const factory = createFactory([site]);
      for (let round = 0; round < 4; round++) {
        expect(compareWithOracle(factory, 600 + random(1800), 300), `Startwert ${seed}`).toBeNull();
        const id = [1, 3, 5][random(3)]!;
        const b = house(site, id);
        expect(b.recipe!.herd).toBeGreaterThan(0);
        applyCommand(site, { kind: 'configure', id, herd: random(b.recipe!.herd! + 1) });
      }
    }
  });
});
