/* Greifenpost (#2577, T6): Horste baut man überall, der Greif fliegt geradewegs von Horst zu Horst. */
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { BUILDING } from '@brett-und-blatt/fabrik';
import { createWorksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { openFactory, applyMove } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import { foundingMove, lineMove } from '@brett-und-blatt/fabrik-gelaende/shared/tools';
import { carriersOf } from '../src/console/fabrikGelaende/carriers';

const welt = holeSpielWelt();
const ground = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);

describe('Greifenhorst und Greifenpost', () => {
  it('verbindet zwei weit entfernte Plätze durch die Luft', () => {
    const opened = openFactory(createWorksite('gruppe'), ground, DIG_VERSIONS, 1_700_000_000_000, 'empty');
    if (!opened.ok) throw new Error(opened.reason);
    const factory = opened.factory;
    const good = (move: unknown) => {
      if (typeof move === 'string') throw new Error(move);
      expect(applyMove(factory, JSON.parse(JSON.stringify(move)))).toMatchObject({ ok: true });
    };
    const roosts: { area: number; id: number }[] = [];
    for (let tx = -6; tx <= 6 && roosts.length < 2; tx += 4) {
      for (let tz = -6; tz <= 6 && roosts.length < 2; tz += 3) {
        const move = foundingMove(factory.works, tx, tz);
        if (typeof move === 'string' || !applyMove(factory, JSON.parse(JSON.stringify(move))).ok) continue;
        const area = factory.works.hills.length - 1;
        const hill = factory.works.hills[area]!;
        for (let cell = 0; cell < hill.area.side ** 2; cell++) {
          const place = hill.foresee(BUILDING['griffin-roost'], cell);
          if (typeof place === 'string' || place.at !== cell) continue;
          good({ k: 'house', area, type: BUILDING['griffin-roost'], at: cell, ware: -1 });
          roosts.push({ area, id: [...hill.site.buildings.values()].at(-1)!.id });
          break;
        }
      }
    }
    expect(roosts).toHaveLength(2);
    const [from, to] = roosts as [(typeof roosts)[0], (typeof roosts)[0]];
    good(lineMove(factory.works, { from, to, ware: 1, vehicle: 'griffin', count: 2, partial: true }));
    const way = factory.works.travel(from, to, 'griffin')!;
    expect(way.there).toBe(way.back);
    const walk = factory.works.travel(from, to, 'donkey');
    if (walk) expect(way.there).toBeLessThan(walk.there);
    expect(carriersOf(factory.works, factory.works.hills[0]!.site.tick).map((c) => c.vehicle)).toContain('griffin');
  });
});
