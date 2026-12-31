/* Inventar I3: Waren von Hand ins Lager und heraus. Umräumen ist kein Liefern. */
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { BUILDING, WARE, WARES } from '@brett-und-blatt/fabrik';
import { applyMove, factoryChecksum, openFactory, putFactory, type SharedFactory } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import { isFactoryMove, type FactoryMove } from '@brett-und-blatt/fabrik-gelaende/shared/moves';
import type { Purse } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { createWorksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';

const welt = holeSpielWelt();
const ground = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);
const NOW = 1_700_000_000_000;

function open(): SharedFactory {
  const empty = createWorksite('gruppe');
  const first = openFactory(empty, ground, DIG_VERSIONS, NOW, 'empty');
  if (!first.ok) throw new Error(first.reason);
  const stored = putFactory(empty, first.factory, DIG_VERSIONS);
  if (!stored.ok) throw new Error(stored.reason);
  const again = openFactory(stored.worksite, ground, DIG_VERSIONS, NOW, 'empty');
  if (!again.ok) throw new Error(again.reason);
  return again.factory;
}

/** Ein Beutel für Holz mit begrenztem Platz. */
function bag(wood: number, room = 20): Purse & { wood: () => number } {
  let have = wood;
  return {
    wood: () => have,
    count: (key) => (key === 'wood' ? have : 0),
    take: (key, n) => { const t = key === 'wood' ? Math.min(n, have) : 0; have -= t; return t; },
    give: (key, n) => { const g = key === 'wood' ? Math.max(0, Math.min(n, room - have)) : 0; have += g; return g; },
  };
}

/** Ein Stapelplatz (fasst 100) auf dem Hang. */
function mitLager() {
  const f = open();
  const hill = f.works.hills[0]!;
  for (let cell = 0; cell < hill.area.side ** 2; cell += 1) {
    if (applyMove(f, { k: 'house', area: 0, type: BUILDING['stack-yard'], at: cell, ware: -1 }).ok) break;
  }
  const lager = [...hill.site.buildings.values()].find((b) => b.type.kind === 'store' && b.type.capacity === 100)!;
  return { f, site: () => f.works.hills[0]!.site, lager: () => f.works.hills[0]!.site.buildings.get(lager.id)!, id: lager.id };
}
const stow = (id: number, n: number, ware: number = WARE.wood): FactoryMove => ({ k: 'stow', area: 0, id, ware, n });
const fetch = (id: number, n: number): FactoryMove => ({ k: 'fetch', area: 0, id, ware: WARE.wood, n });

describe('Umräumen von Hand (Inventar I3)', () => {
  it('lässt die Summe gleich, zählt nichts als geliefert und rechnet überall gleich', () => {
    const run = () => {
      const { f, site, lager, id } = mitLager();
      const purse = bag(15);
      const before = [...site().delivered];
      for (let i = 0; i < 100; i += 1) {
        expect(applyMove(f, stow(id, 10), purse).ok).toBe(true);
        expect(purse.wood() + lager().input[WARE.wood]!).toBe(15);
        expect(applyMove(f, fetch(id, 10), purse).ok).toBe(true);
      }
      expect([purse.wood(), lager().input[WARE.wood], [...site().delivered]]).toEqual([15, 0, before]);
      return factoryChecksum(f);
    };
    expect(run()).toBe(run());
  });

  it('bewegt bei vollem Lager oder Beutel nur, was passt, und sagt sonst warum', () => {
    const { f, lager, id } = mitLager();
    const purse = bag(200, 8);
    expect(applyMove(f, stow(id, 150), purse).ok).toBe(true);
    expect([lager().input[WARE.wood], purse.wood()]).toEqual([100, 100]);
    expect(applyMove(f, stow(id, 1), purse)).toEqual({ ok: false, reason: 'Dieses Lager ist voll.' });
    expect(applyMove(f, fetch(id, 5), bag(8, 8))).toEqual({ ok: false, reason: 'Dein Beutel ist voll.' });
    const small = bag(5, 8);
    expect(applyMove(f, fetch(id, 10), small).ok).toBe(true);
    expect([small.wood(), lager().input[WARE.wood]]).toEqual([8, 97]);
  });

  it('legt ins Baulager nur hinein und hält sich an die Lagerware', () => {
    const { f, site, lager, id } = mitLager();
    const purse = bag(10);
    expect(applyMove(f, stow(0, 4), purse).ok).toBe(true);
    expect([site().stock[WARE.wood], purse.wood()]).toEqual([4, 6]);
    expect(isFactoryMove(fetch(0, 1))).toBe(false);
    lager().filter = WARE.limestone;
    expect(applyMove(f, stow(id, 1), purse)).toEqual({ ok: false, reason: `In dieses Lager kommt nur ${WARES[WARE.limestone]!.name}.` });
  });
});
