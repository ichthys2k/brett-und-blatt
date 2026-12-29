import { describe, expect, it } from 'vitest';
import {
  BUILDING, BUILDINGS, BUILDING_CHAPTER, CHAPTERS, FARM_WARES, RECIPES, SOURCES, SPOIL_WARES, TECH, TERRAIN_COSTS, TRADE, WARE, WARES, WARE_CHAPTER,
  applyCommand, createFactory, createSite, defaultRecipe, foldArea, inTree, validFold,
} from '../src';
import type { BuildingKey, Fold, Recipe, WareKey } from '../src';
import { FOLD_INPUTS } from '../src/fold';
import { beltEdit, planBelt, plotAfter, shortestPath } from '../src/plan';
import { builder, must, testSite } from '../src/testing';
import { compareWithOracle } from './helfer';

const key = (ware: number): WareKey => WARES[ware]!.key as WareKey;
/** Preis im Gelände. */
const price = (building: number): WareKey[] => {
  const b = BUILDINGS[building]!;
  const terrain = TERRAIN_COSTS[b.key as BuildingKey];
  return terrain ? (Object.keys(terrain) as WareKey[]) : b.cost.map(([ware]) => key(ware));
};
const chapterOf = (building: number): number => BUILDING_CHAPTER[BUILDINGS[building]!.key as BuildingKey]!;
/** Rezepte, die der Techbaum meint: alle außer dem alten Flugblatt ohne Tinte, der Albweide der Stufe 7 und den Farmen. */
const tree = RECIPES.filter((r) => inTree(BUILDINGS[r.building]!.key as BuildingKey, r));
const great = CHAPTERS.flatMap((c) => Object.keys(c.greatWork.bill) as WareKey[]);
const priced = BUILDINGS.flatMap((b) => price(b.id));

describe('Techbaum', () => {
  it('stellt jede Ware her und braucht jede irgendwo', () => {
    const made = new Set(tree.flatMap((r) => r.outputs.map(([ware]) => key(ware))));
    const used = new Set<WareKey>([...tree.flatMap((r) => r.inputs.map(([ware]) => key(ware))), ...great, ...priced]);
    for (const ware of WARES) {
      // Farmwaren sind ein Nebenweg außerhalb des Techbaums (farmen.test.ts).
      if (FARM_WARES.includes(ware.key as WareKey)) continue;
      // Abraum ebenso: Kein Rezept braucht ihn, er kommt auf Halden (abraum.test.ts).
      if (SPOIL_WARES.includes(ware.key as WareKey)) continue;
      expect(made.has(ware.key as WareKey), `${ware.key} wird nicht hergestellt`).toBe(true);
      expect(used.has(ware.key as WareKey), `${ware.key} wird nicht gebraucht`).toBe(true);
    }
  });

  it('verlangt nichts aus einem späteren Kapitel', () => {
    for (const r of tree) {
      const chapter = WARE_CHAPTER[key(r.outputs[0]![0])];
      expect(r.inputs.length, BUILDINGS[r.building]!.key).toBeLessThanOrEqual(FOLD_INPUTS);
      for (const [ware] of r.inputs) expect(WARE_CHAPTER[key(ware)], `${BUILDINGS[r.building]!.key}: ${key(ware)}`).toBeLessThanOrEqual(chapter);
    }
    for (const b of BUILDINGS) {
      const chapter = chapterOf(b.id);
      if (chapter === undefined) continue;
      for (const ware of price(b.id)) expect(WARE_CHAPTER[ware], `${b.key} kostet ${ware}`).toBeLessThanOrEqual(chapter);
    }
    for (const c of CHAPTERS) for (const ware of Object.keys(c.greatWork.bill) as WareKey[]) expect(WARE_CHAPTER[ware], ware).toBeLessThanOrEqual(c.chapter);
    for (const t of TECH) {
      for (const ware of t.wares) expect(WARE_CHAPTER[ware], t.name).toBeLessThanOrEqual(t.chapter);
      for (const name of t.requires) expect(TECH.find((o) => o.name === name)!.chapter, t.name).toBeLessThanOrEqual(t.chapter);
    }
    for (const r of tree) expect(chapterOf(r.building), BUILDINGS[r.building]!.key).toBeDefined();
  });

  it('kommt bis Kapitel 4 ohne Fernwaren aus, ab dann nur über den Handelsposten', () => {
    const far = (Object.keys(SOURCES) as WareKey[]).filter((ware) => SOURCES[ware]!.farLand);
    expect([...far].sort()).toEqual([...TRADE.wares].sort());
    for (const ware of far) expect(WARE_CHAPTER[ware]).toBeGreaterThanOrEqual(5);
    const closure = (ware: WareKey, seen: Set<WareKey>): Set<WareKey> => {
      if (seen.has(ware)) return seen;
      seen.add(ware);
      const r = tree.find((o) => o.outputs[0]![0] === WARE[ware])!;
      for (const [input] of r.inputs) closure(key(input), seen);
      // Vor Kapitel 2 wird Kalkstein von Hand abgebaut, da zählt der Preis des Steinbruchs nicht.
      if (chapterOf(r.building) <= WARE_CHAPTER[ware]) for (const cost of price(r.building)) closure(cost, seen);
      return seen;
    };
    const early = WARES.map((w) => w.key as WareKey).filter((ware) => WARE_CHAPTER[ware] <= 4 && !FARM_WARES.includes(ware) && !SPOIL_WARES.includes(ware));
    for (const ware of early) expect([...closure(ware, new Set())].filter((w) => far.includes(w)), ware).toEqual([]);
  });

  it('holt Quarzsand aus der Sandgrube; das alte Rezept des Handelspostens bleibt an seinem Platz', () => {
    const old = RECIPES.findIndex((r) => r.building === BUILDING['trading-post'] && r.outputs[0]![0] === WARE['quartz-sand']);
    expect([old, RECIPES[old]!.retired, RECIPES[old]!.ticks]).toEqual([30, true, 60]);
    expect(RECIPES[defaultRecipe(BUILDING['trading-post'])]!.outputs).toEqual([[WARE['copper-ore'], 1]]);
    expect(tree.filter((r) => r.outputs[0]![0] === WARE['quartz-sand']).map((r) => r.building)).toEqual([BUILDING['sand-pit']]);
    expect(SOURCES['quartz-sand']!.farLand).toBe(false);
    // Die Nummern der Rezepte davor und dahinter haben sich nicht verschoben: Stände speichern sie.
    expect([25, 63, 70, 71].map((i) => RECIPES[i]!.building)).toEqual([BUILDING.quarry, BUILDING['farm-field'], BUILDING.ranch, BUILDING['sand-pit']]);
    // Eine alte Fabrik mit dem Posten rechnet weiter.
    const site = createSite(testSite(12, 6));
    must(site, { kind: 'place', type: BUILDING['trading-post'], at: 2 * 12 + 2, recipe: old });
    expect(compareWithOracle(createFactory([site]), 600, 20)).toBeNull();
  });

  it('teilt jedes Großwerk in zehn Abschnitte, die zusammen die Rechnung ergeben', () => {
    expect(CHAPTERS.map((c) => c.chapter)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const { greatWork } of CHAPTERS) {
      expect(greatWork.sections).toHaveLength(10);
      const sum: Partial<Record<WareKey, number>> = {};
      for (const section of greatWork.sections) for (const [ware, n] of Object.entries(section)) sum[ware as WareKey] = (sum[ware as WareKey] ?? 0) + n;
      expect(sum).toEqual(greatWork.bill);
    }
  });

  it('lässt die Stufen ohne Gelände, wie sie waren', () => {
    const planks = [[WARE.board, 10]];
    for (const b of BUILDINGS.filter((o) => !o.terrain)) {
      const source = b.kind === 'machine' && b.id !== BUILDING.folded && RECIPES[defaultRecipe(b.id)]!.inputs.length === 0;
      expect(b.cost, b.key).toEqual(b.kind === 'machine' && !source && b.id !== BUILDING.folded ? planks : []);
    }
    // Die freie Fabrik bietet weiter genau die 24 alten Waren an.
    const free = new Set(RECIPES.filter((r) => !BUILDINGS[r.building]!.terrain).flatMap((r) => r.outputs.map(([ware]) => ware)));
    expect([...free].sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, i) => i));
    // Das alte Flugblatt bleibt die Vorgabe der Druckerei.
    expect(RECIPES[defaultRecipe(BUILDING['print-shop'])]!.inputs).toEqual([[WARE.paper, 1]]);
    expect([WARE['game-box'], BUILDING['mill-pond'], RECIPES[24]!.building]).toEqual([23, 41, BUILDING['hill-pasture']]);
  });

  it.each(RECIPES.slice(25).filter((r) => r.inputs.length > 0).map((r) => [`${BUILDINGS[r.building]!.key} ${r.id}`, r] as [string, Recipe]))(
    '%s rechnet im Kern wie in der Vergleichsrechnung',
    (_, recipe) => {
      const width = 24;
      const site = createSite(testSite(width, 40), Object.fromEntries(WARES.map((w) => [w.id, 10_000])));
      const machine = 18 * width + 14;
      must(site, { kind: 'place', type: recipe.building, at: machine, recipe: recipe.id });
      const link = (from: number, to: number): void => {
        const path = shortestPath(site, from, to)!;
        const plan = planBelt(site, { allowed: () => true, build: (parts) => {
          const after = plotAfter(site, beltEdit(site, parts));
          return typeof after === 'string' ? null : after;
        } }, path);
        expect(applyCommand(site, { kind: 'edit', edit: beltEdit(site, plan.belt!, 1) }).ok).toBe(true);
      };
      const yards = recipe.inputs.map(([ware], i) => {
        const yard = (4 + 9 * i) * width + 2;
        must(site, { kind: 'place', type: BUILDING.yard, at: yard, filter: ware });
        return yard;
      });
      const target = 18 * width + 20;
      must(site, { kind: 'place', type: BUILDING.target, at: target });
      link(machine, target);
      for (const yard of yards) link(yard, machine);
      expect(compareWithOracle(createFactory([site]), recipe.ticks * 2 + 2400, 600)).toBeNull();
      expect(site.delivered[recipe.outputs[0]![0]]).toBeGreaterThan(0);
    },
  );
});

describe('Große Geräte', () => {
  it('lassen sich nicht einfalten', () => {
    const site = createSite(testSite(24, 12));
    const { place } = builder(site);
    place('sawmill', 2, 2);
    place('lathe', 8, 2);
    const type = BUILDINGS[BUILDING.lathe]!;
    expect(typeof foldArea(site, 0, 11 * 24 + 23)).toBe('object');
    const fold: Fold = {
      width: 2, height: 2, dx: 0, dy: 0, belts: [], buildings: [{ id: 1, type: type.id, at: 0, recipe: defaultRecipe(type.id), filter: -1 }],
      inputs: [[WARE.board, 1]], outputs: [[WARE.figure, 2]], ticks: 60,
    };
    Object.assign(type, { heavy: true });
    try {
      expect(foldArea(site, 0, 11 * 24 + 23)).toBe('heavy');
      expect(validFold({ ...fold })).toBe(false);
    } finally {
      delete type.heavy;
    }
    expect(validFold({ ...fold })).toBe(true);
  });
});
