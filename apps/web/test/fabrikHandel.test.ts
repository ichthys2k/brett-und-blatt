/* Handel mit den Fernländern (#2577, D8): erst die eigene Probe, dann liefert der Posten gegen Mutscheln. */
import { BUILDING, WARE, advanceFactory, takeFromMachine } from '@brett-und-blatt/fabrik';
import { createWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { HANG } from '@brett-und-blatt/fabrik-gelaende/hill';
import { applyMove, openFactory, putFactory } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import type { FactoryMove } from '@brett-und-blatt/fabrik-gelaende/shared/moves';
import { tradeRecipe } from '@brett-und-blatt/fabrik-gelaende/trade';

const ground = digPlace(holeSpielWelt());
const NOW = 1_800_000_000_000;
const open = (worksite = createWorksite('gruppe'), now = NOW) => {
  const r = openFactory(worksite, ground, DIG_VERSIONS, now, 'empty');
  if (!r.ok) throw new Error(r.reason);
  return r.factory;
};
const post: FactoryMove = { k: 'house', area: 0, type: BUILDING['trading-post'], at: 4 * HANG.side + 20, ware: -1 };

describe('Handel mit den Fernländern', () => {
  it('liefert erst nach der Probe, gegen eine Mutschel je Stück, und merkt sich die Probe', () => {
    const f = open();
    const refused = applyMove(f, post);
    expect(refused.ok ? '' : refused.reason).toContain('Probe');
    expect(applyMove(f, { k: 'sample', ware: WARE.wood }).ok).toBe(false);
    expect(applyMove(f, { k: 'sample', ware: WARE['copper-ore'] }).ok).toBe(true);
    expect(applyMove(f, { k: 'sample', ware: WARE['copper-ore'] }).ok).toBe(false);
    expect(applyMove(f, { ...post, recipe: tradeRecipe(WARE.resin) }).ok).toBe(false);
    expect(applyMove(f, post)).toMatchObject({ ok: true });

    const site = f.works.hills[0]!.site;
    const house = [...site.buildings.values()].find((b) => b.type.key === 'trading-post')!;
    // Ohne Mutscheln kommt nichts.
    advanceFactory(f.works.factory, site.tick + 1200);
    expect(takeFromMachine(site, house.id, 1, WARE['copper-ore'])).toBeNull();

    const put = putFactory(createWorksite('gruppe'), f, DIG_VERSIONS);
    if (!put.ok) throw new Error(put.reason);
    expect(open(put.worksite, f.ms).works.samples).toEqual([WARE['copper-ore']]);
  });
});
