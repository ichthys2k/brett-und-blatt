import { describe, expect, it } from 'vitest';
import {
  BUILDING, BUILDINGS, RECIPES, TICKS_PER_MINUTE, WARE, WARES, advanceFactory, advanceSite, beltPath, createFactory, createSite,
  factoryFingerprint, siteFingerprint, warePosition,
} from '../src';
import { Clock } from '../src/clock';
import { bookedGoods, buildChain, builder, countGoods, randomCommand, randomSite, testSite, largeFactory, smallFactory } from '../src/testing';
import { applyCommand } from '../src';

describe('Katalog', () => {
  it('hat gerade Dauern, ganze Mengen und zu jeder Zutat eine Herkunft', () => {
    const made = new Set(RECIPES.flatMap((r) => r.outputs.map(([ware]) => ware)));
    for (const r of RECIPES) {
      expect(r.ticks % 2).toBe(0);
      expect(BUILDINGS[r.building]!.kind).toBe('machine');
      for (const [ware, n] of [...r.inputs, ...r.outputs]) {
        expect(Number.isInteger(n) && n > 0).toBe(true);
        expect(made.has(ware)).toBe(true);
      }
    }
    // Ein gefaltetes Haus bringt sein Rezept selbst mit.
    for (const b of BUILDINGS) expect(RECIPES.some((r) => r.building === b.id)).toBe(b.kind === 'machine' && b.id !== BUILDING.folded);
    expect(new Set(WARES.map((w) => w.key)).size).toBe(WARES.length);
  });
});

describe('Uhr', () => {
  it('gibt nahe und ferne Termine im richtigen Takt heraus', () => {
    const clock = new Clock<string>();
    clock.add(0, 9000, 'fern');
    clock.add(0, 5000, 'mittel');
    clock.add(0, 3, 'nah');
    const seen: string[] = [];
    for (let tick = clock.next(0, 10_000); tick <= 10_000; tick = clock.next(tick, 10_000)) seen.push(`${tick}:${clock.take(tick).join()}`);
    expect(seen).toEqual(['3:nah', '5000:mittel', '9000:fern']);
  });
});

describe('K1: Kern', () => {
  it('liefert mit der Mutschelkette nach dem Anlauf genau 12 je Minute', () => {
    const site = createSite(testSite(16, 12));
    buildChain(site, 0, 0);
    advanceSite(site, 3 * TICKS_PER_MINUTE);
    for (let minute = 0; minute < 10; minute++) {
      const before = site.delivered[WARE.mutschel]!;
      advanceSite(site, site.tick + TICKS_PER_MINUTE);
      expect(site.delivered[WARE.mutschel]! - before).toBe(12);
    }
  });

  it('trägt 120 Waren je Minute auf der einfachen und 240 auf der schnellen Bahn', () => {
    for (const tier of [1, 2] as const) {
      const site = createSite(testSite(20, 8, { stockLimit: 5000 }), { [WARE.grain]: 4000 });
      const { place, belt } = builder(site);
      place('yard', 0, 0, WARE.grain);
      place('target', 10, 0);
      belt([[3, 0], [9, 0]], 0, tier);
      advanceSite(site, TICKS_PER_MINUTE);
      const before = site.delivered[WARE.grain]!;
      advanceSite(site, 2 * TICKS_PER_MINUTE);
      expect(site.delivered[WARE.grain]! - before).toBe(tier * 120);
    }
  });

  it('schläft, wenn alles voll ist', () => {
    const site = createSite(testSite(16, 12));
    buildChain(site, 0, 0);
    applyCommand(site, { kind: 'remove', cells: [8 * 16 + 11] });
    advanceSite(site, 20 * TICKS_PER_MINUTE);
    const { visits } = site;
    advanceSite(site, 500 * TICKS_PER_MINUTE);
    expect(site.visits).toBe(visits);
  });

  it('verliert und verdoppelt in 1.000 Zufallsfabriken nichts, auch nicht beim Umbau', () => {
    let moved = 0;
    for (let seed = 1; seed <= 1000; seed++) {
      const { site, random } = randomSite(seed);
      const factory = createFactory([site]);
      const start = countGoods(factory).map((n, ware) => n - bookedGoods(factory)[ware]!);
      for (let part = 0; part < 12; part++) {
        advanceSite(site, site.tick + 1 + random(400));
        applyCommand(site, randomCommand(site, random));
        const booked = bookedGoods(factory);
        expect(countGoods(factory), `Startwert ${seed}`).toEqual(start.map((n, ware) => n + booked[ware]!));
      }
      moved += site.visits;
    }
    expect(moved).toBeGreaterThan(100_000);
  });

  it('ergibt in zwei Läufen denselben Fingerabdruck, auch in anderer Bau- und Schrittfolge', () => {
    const [a, b] = [smallFactory(), smallFactory()];
    advanceFactory(a, 5000);
    for (let tick = 0; tick <= 5000; tick += 7) advanceFactory(b, tick);
    advanceFactory(b, 5000);
    expect(factoryFingerprint(a)).toBe(factoryFingerprint(b));
    advanceFactory(b, 5001);
    expect(factoryFingerprint(a)).not.toBe(factoryFingerprint(b));

    // Dieselbe Bahn von hinten nach vorn gelegt.
    const cells = beltPath(20, [[2, 0], [2, 7], [9, 7], [9, 1]]);
    const [forward, backward] = [cells, [...cells].reverse()].map((list) => {
      const site = createSite(testSite(20, 9));
      for (const cell of list) applyCommand(site, { kind: 'belt', cells: [cell] });
      applyCommand(site, { kind: 'place', type: BUILDING.field, at: 0 });
      advanceSite(site, 3000);
      return siteFingerprint(site);
    });
    expect(forward).toBe(backward);
  });

  it('zeichnet jede Ware auf ihrem Feld und nie zwei auf demselben Fleck', () => {
    const site = createSite(testSite(16, 12));
    buildChain(site, 0, 0);
    for (let tick = 100; tick < 4000; tick += 37) {
      advanceSite(site, tick);
      for (const s of site.strands.values()) {
        let ahead = s.lanes.length;
        for (let j = 0; j < s.count; j++) {
          const here = warePosition(s, j, tick + 0.5);
          expect(here).toBeLessThanOrEqual(Math.max(0, ahead - (j ? 0.9 : 0)));
          ahead = here;
        }
      }
    }
  });

  it('hält den Aufwand der großen Fabrik klein (Ereignisse statt Millisekunden)', () => {
    const factory = largeFactory();
    advanceFactory(factory, 3 * TICKS_PER_MINUTE);
    const before = factory.sites.reduce((sum, s) => sum + s.visits, 0);
    const mutscheln = factory.sites.reduce((sum, s) => sum + s.delivered[WARE.mutschel]!, 0);
    const start = performance.now();
    advanceFactory(factory, 4 * TICKS_PER_MINUTE);
    const ms = (performance.now() - start) / 60;
    const perSecond = (factory.sites.reduce((sum, s) => sum + s.visits, 0) - before) / 60;
    const belts = factory.sites.reduce((sum, s) => sum + s.belts, 0);
    const machines = factory.sites.reduce((sum, s) => sum + s.machines, 0);
    console.log(`groß: ${machines} Quellen und Werkstätten, ${belts} Bahnfelder, ${Math.round(perSecond)} Besuche und ${ms.toFixed(2)} ms je Spielsekunde`);
    expect(machines).toBe(2400);
    // 300 Ketten zu je 12 Mutscheln, keine stört ihre Nachbarn.
    expect(factory.sites.reduce((sum, s) => sum + s.delivered[WARE.mutschel]!, 0) - mutscheln).toBe(3600);
    expect(perSecond).toBeLessThan(8000);
  });
});
