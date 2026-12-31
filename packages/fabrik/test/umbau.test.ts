import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BUILDING, BUILDINGS, WARE, advanceFactory, advanceSite, applyCommand, applyFactoryCommand, createFactory, createSite, defaultRecipe,
  FORMAT, factoryFingerprint, loadFactory, readTimetable, saveFactory, siteFingerprint, siteImage, wagonAt,
} from '../src';
import type { Factory, FactoryCommand, SavedFactory, Site } from '../src';
import { feedOf, placeEdit, plotAfter } from '../src/plan';
import { strandItems } from '../src/topology';
import {
  buildChain, countGoods, largeFactory, must, randomCommand, randomSite, smallFactory, testSite, wildFactory,
} from '../src/testing';
import { compareWithOracle } from './helfer';

/** Bau, Bestand und Lage jeder Ware, ohne die Nummern für das nächste Gebäude. */
function content(site: Site): unknown {
  const image = siteImage(site);
  const items = [...site.strands.values()].flatMap((s) => strandItems(site, s).map((i) => [i.lane, i.ware])).sort((a, b) => a[0]! - b[0]!);
  return {
    belts: image.belts, buildings: image.buildings, stock: image.stock, machines: image.machines, items,
    routes: image.routes, consumed: image.consumed,
  };
}

const reload = (factory: Factory): Factory => {
  const result = loadFactory(factory.sites.map((s) => s.spec), JSON.parse(JSON.stringify(saveFactory(factory))) as SavedFactory);
  if (!result.ok) throw new Error(result.reason);
  expect(result.emptied).toEqual([]);
  return result.factory;
};

describe('K3: Befehle und Rücknahme', () => {
  it('stellt mit der Rücknahme Bau, Bestände und Waren wieder her', () => {
    let undone = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const { site, random } = randomSite(seed);
      for (let i = 0; i < 15; i++) {
        advanceSite(site, site.tick + 1 + random(300));
        const before = content(site);
        const steps = [];
        for (let k = random(3) + 1; k > 0; k--) {
          const result = applyCommand(site, randomCommand(site, random));
          if (result.ok) steps.push(JSON.parse(JSON.stringify(result.undo)) as typeof result.undo);
        }
        if (steps.length === 0) continue;
        const changed = JSON.stringify(siteImage(site).belts) + JSON.stringify(siteImage(site).buildings);
        const redo = [];
        for (const edit of steps.reverse()) {
          const result = applyCommand(site, { kind: 'edit', edit });
          if (!result.ok) throw new Error(result.reason);
          redo.push(result.undo);
        }
        expect(content(site), `Startwert ${seed}`).toEqual(before);
        undone++;
        for (const edit of redo.reverse()) expect(applyCommand(site, { kind: 'edit', edit }).ok).toBe(true);
        expect(JSON.stringify(siteImage(site).belts) + JSON.stringify(siteImage(site).buildings)).toBe(changed);
      }
    }
    expect(undone).toBeGreaterThan(2000);
  });

  it('nimmt auch später zurück, ohne Waren zu verlieren', () => {
    const site = createSite(testSite(16, 12, { charged: true }), { [WARE.board]: 100 });
    buildChain(site, 0, 0);
    expect(site.stock[WARE.board]).toBe(60);
    advanceSite(site, 4000);
    const factory = createFactory([site]);
    const built = countGoods(factory)[WARE.board];
    const result = applyCommand(site, { kind: 'remove', cells: [0, 8, 6 * 16 + 3] });
    if (!result.ok) throw new Error(result.reason);
    expect(site.stock[WARE.board]).toBe(70);
    advanceSite(site, 6000);
    expect(applyCommand(site, { kind: 'edit', edit: result.undo }).ok).toBe(true);
    expect(site.stock[WARE.board]).toBe(60);
    expect(countGoods(factory)[WARE.board]).toBe(built);
    advanceSite(site, 10_000);
    const before = site.delivered[WARE.mutschel]!;
    advanceSite(site, 11_200);
    expect(site.delivered[WARE.mutschel]! - before).toBe(12);
  });

  it('lehnt Unmögliches ganz ab und lässt den Ort unverändert', () => {
    const site = createSite(testSite(10, 10, { charged: true, blocked: [55], maxBelts: 5, maxMachines: 1 }), { [WARE.board]: 9 });
    const place = (type: number, at: number) => applyCommand(site, { kind: 'place', type, at });
    const before = siteFingerprint(site);
    expect(place(BUILDING.mill, 0)).toEqual({ ok: false, reason: 'material' });
    expect(place(BUILDING.field, 9)).toEqual({ ok: false, reason: 'ground' });
    expect(place(BUILDING.field, 44)).toEqual({ ok: false, reason: 'ground' });
    expect(place(999, 0)).toEqual({ ok: false, reason: 'unknown' });
    const row = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ at: from + i, dir: 0, tier: 1 }) as const);
    expect(applyCommand(site, { kind: 'belt', cells: row(20, 6) })).toEqual({ ok: false, reason: 'limit' });
    expect(applyCommand(site, { kind: 'belt', cells: row(53, 4) })).toEqual({ ok: false, reason: 'ground' });
    expect(applyCommand(site, { kind: 'remove', cells: [0] })).toEqual({ ok: false, reason: 'nothing' });
    expect(siteFingerprint(site)).toBe(before);
    must(site, { kind: 'place', type: BUILDING.field, at: 0 });
    expect(place(BUILDING.field, 1)).toEqual({ ok: false, reason: 'occupied' });
    expect(place(BUILDING.field, 4)).toEqual({ ok: false, reason: 'limit' });
    expect(applyCommand(site, { kind: 'belt', cells: row(1, 2) })).toEqual({ ok: false, reason: 'occupied' });
  });

  it('nimmt Verbindungen zurück, auch wenn der Zug unterwegs ist', () => {
    const factory = createFactory([1, 2].map((id) => createSite(testSite(8, 8, { id }), { [WARE.grain]: 100 })));
    const run = (command: FactoryCommand): FactoryCommand => {
      const result = applyFactoryCommand(factory, command);
      if (!result.ok) throw new Error(result.reason);
      return result.undo;
    };
    run({ site: 1, command: { kind: 'route', route: { to: 2, ware: WARE.grain, capacity: 10, travelTicks: 900 } } });
    advanceFactory(factory, 50);
    const undo = run({ site: 1, command: { kind: 'unroute', id: 1 } });
    expect(factory.sites[0]!.routes.get(1)!.closed).toBe(true);
    run(undo);
    advanceFactory(factory, 4000);
    expect(factory.sites[1]!.stock[WARE.grain]).toBeGreaterThan(110);
  });

  it('baut die volle wilde Fabrik in kurzer Zeit um', () => {
    const { factory, edit } = wildFactory(3);
    advanceFactory(factory, 2400);
    const times: number[] = [];
    for (let i = 0; i < 300; i++) {
      const start = performance.now();
      edit();
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    const visits = (): number => factory.sites.reduce((sum, s) => sum + s.visits, 0);
    const [start, before] = [performance.now(), visits()];
    advanceFactory(factory, 3600);
    const ms = (performance.now() - start) / 60;
    console.log(`wild: Umbau Mitte ${times[150]!.toFixed(2)} ms, 95 % ${times[285]!.toFixed(2)} ms; ${Math.round((visits() - before) / 60)} Besuche und ${ms.toFixed(2)} ms je Spielsekunde`);
    expect(times[150]).toBeLessThan(50);
  });
});

describe('K3: Speichern', () => {
  it('ändert mitten im Lauf den weiteren Verlauf nicht', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { site, random } = randomSite(seed, 45);
      advanceSite(site, 200 + random(900));
      // Auch direkt nach einem Befehl, bevor er wirkt.
      if (seed % 2) applyCommand(site, randomCommand(site, random));
      const original = createFactory([site]);
      const copy = reload(original);
      expect(factoryFingerprint(copy)).toBe(factoryFingerprint(original));
      for (const factory of [original, copy]) advanceFactory(factory, site.tick === 0 ? 1500 : 2500);
      expect(factoryFingerprint(copy), `Startwert ${seed}`).toBe(factoryFingerprint(original));
    }
  });

  it('gilt auch für die wilde Fabrik mit Zügen und verschiedenen Takten', () => {
    const { factory, edit } = wildFactory(11);
    advanceFactory(factory, 1500);
    for (let i = 0; i < 40; i++) edit();
    advanceSite(factory.sites[2]!, 1900);
    for (const message of factory.sites[2]!.outbox) expect(message.arrive).toBeGreaterThan(1900);
    factory.sites[2]!.outbox.splice(0).forEach((m) => {
      const site = factory.sites.find((s) => s.id === m.to)!;
      site.inbox.push(m);
      site.clock.add(site.tick, m.arrive, site.traffic);
    });
    const copy = reload(factory);
    advanceFactory(factory, 4000);
    advanceFactory(copy, 4000);
    expect(factoryFingerprint(copy)).toBe(factoryFingerprint(factory));
    expect(compareWithOracle(copy, 100, 50)).toBeNull();
  });

  it('bleibt für die volle Fabrik unter 600.000 Zeichen', () => {
    const factory = largeFactory();
    advanceFactory(factory, 6000);
    const start = performance.now();
    const saved = saveFactory(factory);
    const middle = performance.now();
    const size = Object.values(saved).reduce((sum, text) => sum + text.length, 0);
    const run = Object.entries(saved).filter(([key]) => key.includes(':lauf:')).reduce((sum, [, text]) => sum + text.length, 0);
    expect(factoryFingerprint(reload(factory))).toBe(factoryFingerprint(factory));
    const goods = factory.sites.flatMap((s) => [...s.strands.values()]).reduce((sum, s) => sum + s.count, 0);
    console.log(`groß gespeichert: ${size} Zeichen, davon ${run} Laufzustand mit ${goods} Waren, ${(middle - start).toFixed(0)} ms`);
    expect(size).toBeLessThan(600_000);
    expect(Math.max(...Object.values(saved).map((text) => text.length))).toBeLessThan(48_000);
  });

  it('behält den Bau, wenn der Laufzustand fehlt oder beschädigt ist', () => {
    const factory = smallFactory();
    advanceFactory(factory, 3000);
    const specs = factory.sites.map((s) => s.spec);
    const saved = saveFactory(factory);
    const runKey = Object.keys(saved).find((key) => key.includes(':lauf:'))!;
    for (const damage of [undefined, '{', '{"strands":[[0,-1,999,3]],"machines":[]}', '{"strands":[],"machines":[]}']) {
      const broken = { ...saved };
      if (damage === undefined) delete broken[runKey];
      else broken[runKey] = damage;
      const result = loadFactory(specs, broken);
      if (!result.ok) throw new Error(result.reason);
      expect(result.emptied).toEqual([1]);
      expect(siteImage(result.factory.sites[0]!).belts).toEqual(siteImage(factory.sites[0]!).belts);
      expect(siteImage(result.factory.sites[0]!).strands).toEqual([]);
    }
    expect(loadFactory(specs, {})).toEqual({ ok: false, reason: 'broken' });
    expect(loadFactory(specs, { ...saved, kopf: saved.kopf!.replace('"format":1', `"format":${FORMAT + 1}`) })).toEqual({ ok: false, reason: 'newer' });
    expect(loadFactory([{ ...specs[0]!, width: 40 }], saved)).toEqual({ ok: false, reason: 'size' });
    // Eine größere Fläche nimmt den Bau unverändert auf.
    expect(loadFactory([{ ...specs[0]!, width: 90, height: 20 }], saved)).toMatchObject({ ok: true, emptied: [] });
  });
});

describe('K3: Fahrplan', () => {
  it('ist ohne den Kern lesbar und lässt die Wagen fahren', () => {
    expect(readFileSync(new URL('../src/timetable.ts', import.meta.url), 'utf8')).not.toMatch(/^\s*import\b|\bimport\(/m);
    const factory = createFactory([1, 2].map((id) => createSite(testSite(8, 8, { id, stockLimit: 500 }), { [WARE.jug]: id === 1 ? 400 : 0 })));
    applyFactoryCommand(factory, { site: 1, command: { kind: 'route', route: { to: 2, ware: WARE.jug, capacity: 20, travelTicks: 1000 } } });
    advanceFactory(factory, 501);
    const plan = readTimetable(saveFactory(factory).fahrplan!)!;
    expect(plan.entries).toEqual([
      { from: 1, to: 2, ware: 'Krug', capacity: 20, travel: 1000, round: 2000, phase: 'out', since: 1, load: 20 },
    ]);
    const wagon = plan.entries[0]!;
    expect(wagonAt(wagon, 501)).toEqual({ phase: 'out', along: 0.5, loaded: true });
    // Ohne Kern fährt der Wagen genau dort, wo ihn der Kern später auch sieht.
    advanceFactory(factory, 1501);
    const later = readTimetable(saveFactory(factory).fahrplan!)!.entries[0]!;
    expect(later.phase).toBe('back');
    expect(wagonAt(wagon, 1501)).toEqual(wagonAt(later, 1501));
    expect(wagonAt(wagon, 2101)).toMatchObject({ phase: 'out', loaded: true });
    expect(readTimetable('kaputt')).toBeNull();
  });
});

describe('Planen ohne Stränge', () => {
  it('kennt dieselben Anschlüsse wie die Stränge des Kerns', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { site } = randomSite(seed, 80);
      site.lanes.forEach((value, lane) => {
        const strand = site.laneStrand[lane];
        if (!value || !strand) return;
        const i = strand.lanes.indexOf(lane);
        const before = i > 0 ? strand.lanes[i - 1] : strand.from?.kind === 'joint' ? strand.from.ins[0]?.lanes.at(-1) : undefined;
        const building = i === 0 && strand.from?.kind === 'building' ? strand.from.key : 0;
        const feed = feedOf(site, lane);
        expect([feed?.lane ?? -1, feed?.building ?? 0], `Ort ${seed}, Spur ${lane}`).toEqual([before ?? -1, building]);
      });
    }
  });

  it('sagt den Bau nach einer Änderung richtig voraus', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { site, random } = randomSite(seed, 40);
      for (let i = 0; i < 40; i++) {
        const type = random(BUILDINGS.length);
        const { edit, reason } = placeEdit(site, type, random(site.width * site.height), defaultRecipe(type));
        expect(edit === null).toBe(reason !== null);
        if (!edit) continue;
        const after = plotAfter(site, edit);
        if (typeof after === 'string') throw new Error(after);
        must(site, { kind: 'edit', edit });
        expect(after.lanes).toEqual(site.lanes);
        expect(after.owner).toEqual(site.owner);
      }
    }
  });
});
