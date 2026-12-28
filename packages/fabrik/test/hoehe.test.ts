import { heightAt } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import {
  BUILDING, KERNEL_VERSION, MAX_RISE, MAX_UNEVEN, TICKS_PER_MINUTE, WARE, advanceFactory, advanceSite, applyCommand, beltPath, canClimb, catchUp,
  createFactory, createSite, factoryFingerprint, heightOf, heightsFrom, laneDir, levelOf, loadFactory, neighbour, planFold, saveFactory,
  siteFingerprint, siteFromImage, siteImage, unfoldEdit,
} from '../src';
import type { BeltCell, Edit, Factory, SavedFactory, Site } from '../src';
import { beltEdit, feedOf, planBelt, plotAfter, shortestPath } from '../src/plan';
import { bookedGoods, buildChain, builder, countGoods, must, randomChain, randomCommand, randomFrom, randomHeights, randomSite, testSite } from '../src/testing';
import { compareWithOracle } from './helfer';

/** Höhen aus einer Regel je Feld. */
const relief = (width: number, height: number, cm: (x: number, y: number) => number): Int16Array =>
  Int16Array.from({ length: width * height }, (_, i) => cm(i % width, Math.floor(i / width)));

const load = (factory: Factory, saved: SavedFactory = saveFactory(factory)) =>
  loadFactory(factory.sites.map((s) => s.spec), JSON.parse(JSON.stringify(saved)) as SavedFactory);
const reload = (factory: Factory): Factory => {
  const result = load(factory);
  if (!result.ok) throw new Error(result.reason);
  expect(result.emptied).toEqual([]);
  return result.factory;
};

/** Werkhof links, Ziel rechts, dazwischen eine gerade Bahn; `cm` ist die Höhe je Spalte. */
function line(cm: (x: number) => number): Site {
  const site = createSite(testSite(16, 4, { stockLimit: 5000 }), { [WARE.grain]: 4000 }, 0, relief(16, 4, cm));
  const { place } = builder(site);
  place('yard', 0, 0, WARE.grain);
  place('target', 12, 0);
  must(site, { kind: 'edit', edit: { lanes: beltPath(16, [[3, 0], [11, 0]]).map((c) => [c.at * 2, 1]) } });
  return site;
}
const delivered = (site: Site): number => {
  advanceSite(site, 2 * TICKS_PER_MINUTE);
  return site.delivered[WARE.grain]!;
};

describe('Höhe: Abschrift vom Gelände', () => {
  it('trifft in jeder Feldmitte das Geländenetz, auf ganze Zentimeter gerundet', () => {
    const random = randomFrom(7);
    const points = Array.from({ length: 400 }, () => random(6000) - 3000);
    const field = { cm: (i: number, j: number): number => points[(j + 5) * 20 + i + 5]! };
    const heights = heightsFrom(field, -3, -2, 20, 16)!;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 20; x++) {
        const exact = heightAt(field, -6 + x + 0.5, -4 + y + 0.5) * 100;
        expect(Math.abs(heights[y * 20 + x]! - exact), `${x},${y}`).toBeLessThanOrEqual(0.5 + 1e-6);
      }
    }
    expect(heightsFrom({ cm: () => 0 }, 0, 0, 8, 8)).toBeNull();
  });
});

describe('Höhe: Gebäude', () => {
  it('stehen auf jeder Höhe, aber nur auf ebenem Grund', () => {
    for (const cm of [-5000, 0, 1234, 30_000]) {
      const site = createSite(testSite(8, 8), {}, 0, relief(8, 8, () => cm));
      must(site, { kind: 'place', type: BUILDING.mill, at: 9 });
      expect(levelOf(site, 9, { width: 2, height: 2 })).toBe(cm);
    }
    const edge = (step: number) => {
      const site = createSite(testSite(8, 8), {}, 0, relief(8, 8, (x) => (x < 4 ? 100 : 100 + step)));
      return applyCommand(site, { kind: 'place', type: BUILDING.mill, at: 3 });
    };
    expect(edge(MAX_UNEVEN).ok).toBe(true);
    expect(edge(MAX_UNEVEN + 1)).toEqual({ ok: false, reason: 'uneven' });
    // Ein Feld ist immer eben: Weichen und Wellen gehen auch am Hang.
    const slope = createSite(testSite(8, 8), {}, 0, relief(8, 8, (x) => 40 * x));
    must(slope, { kind: 'place', type: BUILDING.splitter, at: 3 });
  });

  it('halten den Boden unter sich und unter Bahnen fest', () => {
    const site = createSite(testSite(8, 8), {}, 0, relief(8, 8, () => 500));
    const { place, belt } = builder(site);
    place('field', 0, 0);
    belt([[2, 0], [5, 0]]);
    const dig = (cell: number, cm: number, more: Edit = {}) => applyCommand(site, { kind: 'edit', edit: { ...more, heights: [[cell, cm]] } });
    const before = siteFingerprint(site);
    expect(dig(1, 400)).toEqual({ ok: false, reason: 'occupied' });
    expect(dig(3, 400)).toEqual({ ok: false, reason: 'occupied' });
    expect(dig(3, 400, { lanes: [[6, 2]] })).toEqual({ ok: false, reason: 'occupied' });
    expect(dig(20, 30_001)).toEqual({ ok: false, reason: 'ground' });
    expect(dig(20, 1.5)).toEqual({ ok: false, reason: 'ground' });
    expect(dig(64, 0)).toEqual({ ok: false, reason: 'ground' });
    expect(siteFingerprint(site)).toBe(before);
    // Abreißen und Graben in einem Zug, und wieder zurück.
    const image = siteImage(site);
    const result = dig(3, 400, { lanes: [[6, 0]] });
    if (!result.ok) throw new Error(result.reason);
    expect(heightOf(site, 3)).toBe(400);
    expect(image.heights![3]).toBe(500);
    must(site, { kind: 'edit', edit: result.undo });
    expect(siteFingerprint(site)).toBe(before);
    // Ebnen und Bauen in einem Zug.
    const hill = createSite(testSite(8, 8), {}, 0, relief(8, 8, (x) => 30 * x));
    const mill = { addBuildings: [{ id: 1, type: BUILDING.mill, at: 2, recipe: 8, filter: -1 }] };
    expect(applyCommand(hill, { kind: 'edit', edit: mill })).toEqual({ ok: false, reason: 'uneven' });
    must(hill, { kind: 'edit', edit: { ...mill, heights: [2, 3, 10, 11].map((cell) => [cell, 75]) } });
    expect(levelOf(hill, 2, { width: 2, height: 2 })).toBe(75);
  });
});

describe('Höhe: Bahnen', () => {
  it('tragen am Hang genauso viel wie in der Ebene, bergauf wie bergab', () => {
    const flat = line(() => 0);
    const amount = delivered(flat);
    expect(amount).toBeGreaterThan(200);
    const { heights: _none, ...plain } = siteImage(flat);
    for (const sign of [1, -1]) {
      const hill = line((x) => sign * MAX_RISE * Math.min(9, Math.max(0, x - 2)));
      expect(delivered(hill)).toBe(amount);
      const { heights, ...image } = siteImage(hill);
      expect(heights).toBeDefined();
      expect(image).toEqual(plain);
    }
  });

  it('sind an einer zu hohen Stufe nicht verbunden, auch nicht mit einem Gebäude', () => {
    for (const [edge, held] of [[3, 0], [7, 4], [12, 9]] as const) {
      expect(delivered(line((x) => (x < edge ? 0 : MAX_RISE)))).toBeGreaterThan(200);
      for (const step of [MAX_RISE + 1, -MAX_RISE - 1]) {
        const site = line((x) => (x < edge ? 0 : step));
        expect(delivered(site)).toBe(0);
        expect([...site.strands.values()].reduce((n, s) => n + s.count, 0)).toBe(held);
      }
    }
  });

  it('werden beim Legen über eine zu steile Stelle abgelehnt', () => {
    const site = createSite(testSite(10, 4), {}, 0, relief(10, 4, (x) => (x < 5 ? 0 : 51)));
    const cells = beltPath(10, [[2, 1], [7, 1]]);
    expect(applyCommand(site, { kind: 'belt', cells })).toEqual({ ok: false, reason: 'steep' });
    expect(site.belts).toBe(0);
    must(site, { kind: 'belt', cells: cells.slice(0, 3) });
    must(site, { kind: 'belt', cells: cells.slice(3) });
    // Getrennt gelegt enden sie an der Kante. Das bleibt auch nach Abreißen und Zurücknehmen so.
    expect(site.strands.size).toBe(2);
    const before = siteFingerprint(site);
    const gone = applyCommand(site, { kind: 'remove', cells: cells.map((c) => c.at) });
    if (!gone.ok) throw new Error(gone.reason);
    must(site, { kind: 'edit', edit: gone.undo });
    expect(siteFingerprint(site)).toBe(before);
  });

  it('plant der Weg vom Finger bis zur steilen Stelle, die Suche führt außen herum', () => {
    // Eine Kante quer über die Fläche, unten eine Rampe.
    const site = createSite(testSite(16, 10), {}, 0, relief(16, 10, (x, y) => (y < 7 ? (x < 8 ? 0 : 150) : 50 * Math.min(3, Math.max(0, x - 6)))));
    const { place } = builder(site);
    place('field', 0, 0);
    place('target', 13, 0);
    const rules = {
      allowed: () => true,
      build: (parts: Parameters<typeof beltEdit>[1]) => {
        const after = plotAfter(site, beltEdit(site, parts));
        return typeof after === 'string' ? null : after;
      },
    };
    const straight = Array.from({ length: 13 }, (_, i) => i + 1);
    const plan = planBelt(site, rules, straight);
    expect(plan.reason).toMatch(/zu steil/);
    expect(plan.belt!.cells.at(-1)!.at).toBe(7);
    const path = shortestPath(site, 0, 13)!;
    expect(path.some((cell) => cell >= 7 * 16)).toBe(true);
    const around = planBelt(site, rules, path);
    expect(around.reason).toBeNull();
    must(site, { kind: 'belt', cells: around.belt!.cells.map((c): BeltCell => ({ ...c, tier: 1 })) });
    advanceSite(site, TICKS_PER_MINUTE);
    expect(site.delivered[WARE.grain]).toBeGreaterThan(5);
  });
});

describe('Höhe: Kern gegen Vergleichsrechnung', () => {
  it('stimmt in 400 Zufallsfabriken am Hang Takt für Takt überein', () => {
    let [visits, climbs, cliffs] = [0, 0, 0];
    for (let seed = 1; seed <= 400; seed++) {
      const { site } = randomSite(seed, 125, true);
      site.lanes.forEach((value, lane) => {
        const next = value ? neighbour(lane >> 1, laneDir(value), site.width, site.height) : -1;
        if (next < 0 || (!site.lanes[next * 2] && !site.owner[next]) || heightOf(site, next) === heightOf(site, lane >> 1)) return;
        if (canClimb(heightOf(site, next), heightOf(site, lane >> 1))) climbs++;
        else cliffs++;
      });
      expect(compareWithOracle(createFactory([site]), 1500, 25), `Startwert ${seed}`).toBeNull();
      visits += site.visits;
    }
    console.log(`Hang: ${climbs} Übergänge am Hang, ${cliffs} an Kanten, ${visits} Besuche`);
    // Der Vergleich taugt nur, wenn Bahnen klettern, an Kanten enden und Waren fahren.
    expect(climbs).toBeGreaterThan(300);
    expect(cliffs).toBeGreaterThan(100);
    expect(visits).toBeGreaterThan(15_000);
  });

  it('stimmt auch in laufenden Ketten überein, denen das Gelände einzelne Verbindungen nimmt', () => {
    let [cut, visits, tested] = [0, 0, 0];
    for (let seed = 1; tested < 60; seed++) {
      const chain = randomChain(seed);
      if (!chain) continue;
      tested++;
      const { spec, width, height } = chain.site;
      const random = randomFrom(seed);
      // Rampen, die jede Bahn schafft, dazu ein Absatz, an dessen Rand einzelne Bahnen enden.
      const east = [1000];
      while (east.length < width) east.push(east.at(-1)! + [0, 20, -20][random(3)]!);
      const [left, top] = [10 + random(40), random(height)];
      const ground = relief(width, height, (x, y) => east[x]! + (x >= left && y >= top && y < top + 8 ? 2 * MAX_RISE : 0));
      const loaded = siteFromImage(spec, { ...siteImage(chain.site), heights: ground });
      if (!loaded || loaded.runLost) throw new Error('Höhen passen nicht');
      const ends = (site: Site): number => [...site.strands.values()].filter((s) => !s.from || !s.to).length;
      cut += ends(loaded.site) - ends(chain.site);
      expect(compareWithOracle(createFactory([loaded.site]), 2000, 25), `Startwert ${seed}`).toBeNull();
      visits += loaded.site.visits;
    }
    console.log(`Ketten am Hang: ${cut} getrennte Enden, ${visits} Besuche`);
    expect(cut).toBeGreaterThan(40);
    expect(visits).toBeGreaterThan(10_000);
  });

  it('verliert beim Umbauen und Graben nichts, nimmt alles zurück und plant dieselben Anschlüsse', () => {
    let dug = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const { site, random } = randomSite(seed, 125, true);
      const factory = createFactory([site]);
      const start = countGoods(factory).map((n, ware) => n - bookedGoods(factory)[ware]!);
      for (let part = 0; part < 16; part++) {
        advanceSite(site, site.tick + 1 + random(300));
        const built = (): unknown => (({ belts, buildings, heights, stock }) => ({ belts, buildings, heights, stock }))(siteImage(site));
        const before = built();
        const command = randomCommand(site, random);
        const result = applyCommand(site, command);
        if (result.ok) {
          if (command.kind === 'edit' && command.edit.heights) dug++;
          const after = built();
          const back = applyCommand(site, { kind: 'edit', edit: JSON.parse(JSON.stringify(result.undo)) as Edit });
          if (!back.ok) throw new Error(`Startwert ${seed}: ${back.reason}`);
          expect(built(), `Startwert ${seed}`).toEqual(before);
          must(site, { kind: 'edit', edit: back.undo });
          expect(built(), `Startwert ${seed}`).toEqual(after);
        }
        const booked = bookedGoods(factory);
        expect(countGoods(factory), `Startwert ${seed}`).toEqual(start.map((n, ware) => n + booked[ware]!));
      }
      site.lanes.forEach((value, lane) => {
        const strand = site.laneStrand[lane];
        if (!value || !strand) return;
        const i = strand.lanes.indexOf(lane);
        const from = i > 0 ? strand.lanes[i - 1] : strand.from?.kind === 'joint' ? strand.from.ins[0]?.lanes.at(-1) : undefined;
        const feed = feedOf(site, lane);
        expect([feed?.lane ?? -1, feed?.building ?? 0]).toEqual([from ?? -1, i === 0 && strand.from?.kind === 'building' ? strand.from.key : 0]);
      });
    }
    expect(dug).toBeGreaterThan(100);
  });

  it('holt Abwesenheit am Hang genauso nach wie gerechnet', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const { site, random } = randomSite(seed, 125, true);
      advanceSite(site, random(500));
      const start = createFactory([site]);
      const exact = reload(start);
      const ticks = 1 + random(40_000);
      const result = catchUp(start, ticks);
      expect(result.estimated).toBe(0);
      advanceFactory(exact, site.tick + ticks);
      expect(factoryFingerprint(result.factory), `Startwert ${seed}`).toBe(factoryFingerprint(exact));
    }
  });

  it('faltet am Hang mit demselben Rezept wie in der Ebene und klappt wieder auf', () => {
    let found = 0;
    for (let seed = 1; found < 15; seed++) {
      const [flat, hill] = [randomChain(seed), randomChain(seed)];
      if (!flat || !hill) continue;
      // Sanfter Hang nach Süden, unter dem höchsten Bau noch eben genug.
      hill.site.heights = relief(hill.site.width, hill.site.height, (_, y) => 800 + y * MAX_UNEVEN);
      const [a, b] = [flat, hill].map(({ site, from, to }) => planFold(site, from, to));
      expect(typeof b).toBe(typeof a);
      if (typeof a === 'string' || typeof b === 'string') continue;
      found++;
      expect([b!.fold.inputs, b!.fold.outputs, b!.fold.ticks, b!.open], `Startwert ${seed}`).toEqual([a!.fold.inputs, a!.fold.outputs, a!.fold.ticks, a!.open]);
      const { site } = hill;
      const before = siteImage(site);
      const done = applyCommand(site, { kind: 'edit', edit: b!.edit });
      if (!done.ok) throw new Error(done.reason);
      expect(compareWithOracle(createFactory([site]), 600, 20), `Startwert ${seed}`).toBeNull();
      must(site, { kind: 'edit', edit: unfoldEdit(site, [...site.buildings.values()].find((n) => n.fold)!.id)! });
      expect(siteImage(site).buildings).toEqual(before.buildings);
      expect(siteImage(site).heights).toEqual(before.heights);
    }
  });
});

describe('Höhe: Speichern', () => {
  it('bewahrt die Höhen und ändert den weiteren Verlauf nicht', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const { site, random } = randomSite(seed, 125, true);
      advanceSite(site, 200 + random(900));
      const original = createFactory([site]);
      const copy = reload(original);
      expect(copy.sites[0]!.heights).toEqual(site.heights);
      for (const factory of [original, copy]) advanceFactory(factory, 2500);
      expect(factoryFingerprint(copy), `Startwert ${seed}`).toBe(factoryFingerprint(original));
    }
    // Über mehrere Stücke, nicht durch 16 teilbar, mit ebenen Stücken dazwischen.
    const site = createSite(testSite(37, 21), {}, 5, relief(37, 21, (x, y) => (x < 16 ? 700 : x < 32 ? 0 : 3 * x - 11 * y)));
    const saved = saveFactory(createFactory([site]));
    expect(saved['ort:1:hoehe:0,0']).toBe('700');
    expect(saved['ort:1:hoehe:1,0']).toBeUndefined();
    expect(reload(createFactory([site])).sites[0]!.heights).toEqual(site.heights);
  });

  it('lässt ebene Orte im Stand, wie sie waren, und lädt keinen Hang mit fehlenden Höhen', () => {
    const flat = createSite(testSite(16, 12));
    buildChain(flat, 0, 0);
    const plain = saveFactory(createFactory([flat]));
    expect(Object.keys(plain).join()).not.toMatch(/hoehe/);
    expect(JSON.stringify(plain)).not.toMatch(/heights/);
    expect(JSON.parse(plain.kopf!)).toMatchObject({ format: 1, kernel: KERNEL_VERSION });
    // Was ganz auf 0 zurückgegraben ist, gilt wieder als eben.
    must(flat, { kind: 'edit', edit: { heights: [[176, 80]] } });
    expect(flat.heights).not.toBeNull();
    must(flat, { kind: 'edit', edit: { heights: [[176, 0]] } });
    expect(flat.heights).toBeNull();

    const factory = createFactory([createSite(testSite(20, 20), {}, 0, randomHeights(3, 20, 20))]);
    const saved = saveFactory(factory);
    const key = Object.keys(saved).find((k) => k.includes(':hoehe:'))!;
    for (const damage of [undefined, '{', '[1,2]', '99999']) {
      const { [key]: _gone, ...rest } = saved;
      expect(load(factory, damage === undefined ? rest : { ...rest, [key]: damage })).toEqual({ ok: false, reason: 'broken' });
    }
  });
});
