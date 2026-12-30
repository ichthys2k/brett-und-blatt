/* Kupfermine in den Bambusbergen (#2577, V3): Auf dem großen Kupferlager fördert die Erzgrube Kupfererz, sonst wie bisher Bohnerz. */
import { BUILDING, RECIPES, WARE } from '@brett-und-blatt/fabrik';
import { createWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, VORKOMMEN, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { applyMove, openFactory } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import { foundingMove } from '@brett-und-blatt/fabrik-gelaende/shared/tools';
import { samplesAt } from '@brett-und-blatt/fabrik-gelaende/trade';

const welt = holeSpielWelt();
const ground = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);

describe('Kupfermine', () => {
  it('fördert auf dem Lager in den Bambusbergen Kupfererz', () => {
    const lager = VORKOMMEN.find((v) => v.id === 'kupfer-gross')!;
    expect(samplesAt(lager.x, lager.z)).toContain(WARE['copper-ore']);
    const opened = openFactory(createWorksite('gruppe'), ground, DIG_VERSIONS, 1_700_000_000_000, 'empty');
    if (!opened.ok) throw new Error(opened.reason);
    const factory = opened.factory;
    const move = foundingMove(factory.works, Math.floor(lager.x / 64), Math.floor(lager.z / 64));
    if (typeof move === 'string') throw new Error(move);
    expect(applyMove(factory, JSON.parse(JSON.stringify(move)))).toMatchObject({ ok: true });
    const area = factory.works.hills.length - 1;
    const hill = factory.works.hills[area]!;
    expect(hill.offers(BUILDING['ore-mine'])).toBe(true);
    const cell = Array.from({ length: hill.area.side ** 2 }, (_, n) => n).find((n) => {
      const place = hill.foresee(BUILDING['ore-mine'], n);
      return typeof place !== 'string' && place.at === n;
    })!;
    expect(applyMove(factory, { k: 'house', area, type: BUILDING['ore-mine'], at: cell, ware: -1 })).toMatchObject({ ok: true });
    const mine = [...hill.site.buildings.values()].at(-1)!;
    expect(RECIPES[mine.recipe!.id]!.outputs[0]![0]).toBe(WARE['copper-ore']);
    expect(mine.deposit).not.toBeNull();
  });
});
