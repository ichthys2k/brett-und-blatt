/* Die Übersicht „Vorrat“ im Baumodus: was zum Bauen da ist und was der Boden hergibt. */
import { BUILDING, WARE, changeStock } from '@brett-und-blatt/fabrik';
import { DEPOSITS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { NO_PURSE, type Purse } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { supplyOf, usable } from '@brett-und-blatt/fabrik-gelaende/supply';
import { exampleWorks } from '@brett-und-blatt/fabrik-gelaende/works';

const works = () => exampleWorks(digPlace(holeSpielWelt(), DEPOSITS));
const bag = (wood: number): Purse => ({ count: (key) => (key === 'wood' ? wood : 0), take: () => 0 });

describe('Vorrat im Baumodus', () => {
  it('nennt am Hang den Kalk im Berg und die Quelle, im Tal nichts davon', () => {
    const [hang, tal] = works().hills;
    const at = supplyOf(hang!, null);
    expect(at.ground).toEqual([{ ware: WARE.limestone, amount: hang!.stock, grows: false }]);
    expect([at.water, at.free, at.own]).toEqual(['spring', true, false]);
    const below = supplyOf(tal!, NO_PURSE);
    expect([below.ground, below.water, below.free]).toEqual([[], null, false]);
  });

  it('zählt Baulager, Beutel und Lager zusammen', () => {
    const tal = works().hills[1]!;
    expect([supplyOf(tal, NO_PURSE).yard, supplyOf(tal, NO_PURSE).stores]).toEqual([[], 1]);
    changeStock(tal.site, WARE.wood, 5);
    const store = [...tal.site.buildings.values()].find((b) => b.type.id === BUILDING['stack-yard'])!;
    store.input[WARE.wood] = 2;
    const supply = supplyOf(tal, bag(3));
    expect([supply.yard, supply.bag, supply.stored]).toEqual([[[WARE.wood, 5]], [[WARE.wood, 3]], [[WARE.wood, 2]]]);
    expect(usable(supply)).toEqual([[WARE.wood, 10]]);
  });

  it('zeigt in der öffentlichen Stadt nur den eigenen Teil', () => {
    const tal = works().hills[1]!;
    changeStock(tal.site, WARE.wood, 9);
    [...tal.site.buildings.values()].find((b) => b.type.kind === 'store')!.input[WARE.wood] = 4;
    const supply = supplyOf(tal, { ...NO_PURSE, mine: () => false, stock: () => [] });
    expect([supply.own, supply.yard, supply.stores, supply.stored]).toEqual([true, [], 0, []]);
  });
});
