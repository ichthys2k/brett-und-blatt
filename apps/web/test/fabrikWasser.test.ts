/* Wasserwege (#2577, T5): Anleger nur am Fluss, Kähne fahren von Anleger zu Anleger flussab schneller als gezogen flussauf. */
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { ECHAZ, ERMS, NECKAR } from '@brett-und-blatt/world-mutschelbach/geo';
import { BUILDING } from '@brett-und-blatt/fabrik';
import { createWorksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { riverSpot, voyage } from '@brett-und-blatt/fabrik-gelaende/river';
import { openFactory, applyMove } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import { foundingMove, lineMove } from '@brett-und-blatt/fabrik-gelaende/shared/tools';
import { carriersOf } from '../src/console/fabrikGelaende/carriers';

const welt = holeSpielWelt();
const ground = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);

describe('Flussnetz', () => {
  it('findet die drei Flüsse und nichts fernab', () => {
    for (const line of [NECKAR, ECHAZ, ERMS]) {
      const [x, z] = line[Math.floor(line.length / 2)]!;
      expect(riverSpot(x, z)).not.toBeNull();
    }
    expect(riverSpot(1500, -200)).toBeNull();
  });

  it('fährt flussab schneller als zurück, auch vom Nebenfluss in den Neckar', () => {
    const at = (line: typeof NECKAR, n: number) => ({ x: line[n]![0], z: line[n]![1] });
    for (const [a, b] of [[at(ECHAZ, 1), at(ECHAZ, ECHAZ.length - 2)], [at(ERMS, 1), at(NECKAR, NECKAR.length - 1)], [at(NECKAR, 0), at(NECKAR, NECKAR.length - 1)]] as const) {
      const way = voyage(a, b)!;
      expect(way.there).toBeLessThan(way.back);
      expect(voyage(b, a)).toMatchObject({ there: way.back, back: way.there });
    }
  });
});

describe('Anleger und Kahn', () => {
  it('lassen sich an zwei Plätzen am Neckar bauen und verbinden', () => {
    const opened = openFactory(createWorksite('gruppe'), ground, DIG_VERSIONS, 1_700_000_000_000, 'empty');
    if (!opened.ok) throw new Error(opened.reason);
    const factory = opened.factory;
    const good = (move: unknown) => {
      if (typeof move === 'string') throw new Error(move);
      const r = applyMove(factory, JSON.parse(JSON.stringify(move)));
      expect(r).toMatchObject({ ok: true });
    };
    const landings: { area: number; id: number }[] = [];
    const tried = new Set<string>();
    for (const [x, z] of NECKAR) {
      if (landings.length === 2) break;
      const [tx, tz] = [Math.floor(x / 64), Math.floor(z / 64)];
      if (tried.has(`${tx},${tz}`)) continue;
      tried.add(`${tx},${tz}`);
      const move = foundingMove(factory.works, tx, tz);
      if (typeof move === 'string' || !applyMove(factory, JSON.parse(JSON.stringify(move))).ok) continue;
      const area = factory.works.hills.length - 1;
      const hill = factory.works.hills[area]!;
      for (let cell = 0; cell < hill.area.side ** 2; cell++) {
        const place = hill.foresee(BUILDING.landing, cell);
        if (typeof place === 'string' || place.at !== cell) continue;
        good({ k: 'house', area, type: BUILDING.landing, at: cell, ware: -1 });
        landings.push({ area, id: [...hill.site.buildings.values()].at(-1)!.id });
        break;
      }
    }
    expect(landings).toHaveLength(2);
    const [from, to] = landings as [(typeof landings)[0], (typeof landings)[0]];
    expect(factory.works.voyage(from, to)).not.toBeNull();
    good(lineMove(factory.works, { from, to, ware: 1, vehicle: 'barge', count: 1, partial: true }));
    expect(factory.works.course(from, to, 'barge').samples.length).toBeGreaterThan(10);
    expect(carriersOf(factory.works, factory.works.hills[0]!.site.tick).map((c) => c.vehicle)).toContain('barge');
  });
});
