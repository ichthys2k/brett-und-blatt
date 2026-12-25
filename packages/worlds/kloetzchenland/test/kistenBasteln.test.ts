import { BLOCK_KISTE } from '@brett-und-blatt/welt3d/light';
import { emptyInventoryBook, inventoryBalance, recordInventoryChange } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { applyEigeneKiste } from '../src/eigeneKiste';
import { chestsAround, chestStock, craftWithChests, withStock } from '../src/kistenBasteln';
import { craft, createKreislaufState, ITEM_KEYS, RECIPES, type Beutel, type ItemKey } from '../src/kreislauf';

/* Basteln mit Zutaten aus den eigenen Kisten: Beutel zuerst, nichts doppelt, nichts verloren. */

const recipe = RECIPES.find((r) => !r.station && Object.keys(r.needs).length === 1)!;
const [item, n] = Object.entries(recipe.needs)[0] as [ItemKey, number];
const made = recipe.makes.item;
const stateWith = (beutel: Beutel) => ({ ...createKreislaufState(), beutel });

describe('craftWithChests', () => {
  it('nimmt zuerst aus dem Beutel und nur den Rest aus den Kisten, der Reihe nach', () => {
    const state = stateWith({ [item]: 1 });
    const sources = [
      { key: 'eigene', slots: [null, { item, count: n - 1 }] },
      { key: '1,2,3', slots: [{ item, count: 10 }] },
    ];
    const r = craftWithChests(state, sources, recipe.id, [], 2)!;
    expect(r.state.beutel[item] ?? 0).toBe(0);
    expect(r.state.beutel[made]).toBe(recipe.makes.count * 2);
    expect(r.state.gebastelt[made]).toBe(recipe.makes.count * 2);
    // Zusammen verschwindet genau, was das Rezept braucht.
    expect(1 + n - 1 + 10 - (chestStock(r.changed)[item] ?? 0)).toBe(2 * n);
    expect(sources[0]!.slots[1]).toEqual({ item, count: n - 1 });
  });

  it('rührt die Kisten nicht an, wenn der Beutel reicht', () => {
    const r = craftWithChests(stateWith({ [item]: n }), [{ key: 'eigene', slots: [{ item, count: 5 }] }], recipe.id)!;
    expect(r.changed).toEqual([]);
  });

  it('geht das Basteln nicht, ändert sich nichts', () => {
    const state = stateWith({});
    const sources = [{ key: 'eigene', slots: [{ item, count: n - 1 }] }];
    expect(craftWithChests(state, sources, recipe.id)).toBeNull();
    expect(craftWithChests(state, sources, 'gibt-es-nicht')).toBeNull();
    // Rezept an der Werkbank ohne Werkbank: die Zutaten bleiben in der Kiste.
    const bench = RECIPES.find((r) => r.station)!;
    const full = [{ key: 'eigene', slots: Object.entries(bench.needs).map(([i, c]) => ({ item: i, count: c })) }];
    const before = JSON.stringify(full);
    expect(craftWithChests(state, full, bench.id, [])).toBeNull();
    expect(JSON.stringify(full)).toBe(before);
    expect(state.beutel).toEqual({});
  });

  it('das Inventarbuch bleibt stimmig: Hineingelegtes ist schon abgebucht, nur der Beutelanteil zählt', () => {
    const items = ITEM_KEYS;
    const track = (book: ReturnType<typeof emptyInventoryBook>, before: Beutel, after: Beutel) => recordInventoryChange(book, 'kloetzchenland', 'g1', before, after);
    let beutel: Beutel = { [item]: n };
    let book = track(emptyInventoryBook(), {}, beutel);
    // Alles in die eigene Kiste legen.
    const put = applyEigeneKiste([], beutel, { type: 'quick', from: { container: 'beutel', index: 0 } });
    if (!put.ok) throw new Error('put');
    book = track(book, beutel, put.beutel);
    beutel = put.beutel;
    const r = craftWithChests(stateWith(beutel), [{ key: 'eigene', slots: put.slots }], recipe.id)!;
    book = track(book, beutel, r.state.beutel);
    const balance = inventoryBalance(book, 'kloetzchenland', items);
    expect(balance[item] ?? 0).toBe(0);
    expect(balance[made]).toBe(recipe.makes.count);
    expect(chestStock(r.changed)[item] ?? 0).toBe(0);
    // Dasselbe Ergebnis wie direkt aus dem Beutel.
    expect(r.state.gebastelt).toEqual(craft(stateWith({ [item]: n }), recipe.id)!.gebastelt);
  });

  it('voller Beutel: ohne Platz für das Ergebnis bleibt auch die Kiste unberührt', () => {
    const state = stateWith({ [made]: 9999 });
    const full = [{ key: 'eigene', slots: [{ item, count: n }] }];
    expect(craftWithChests(state, full, recipe.id)).toBeNull();
    expect(full[0]!.slots).toEqual([{ item, count: n }]);
    expect(state.beutel).toEqual({ [made]: 9999 });
  });

  it('zählt Beutel und Kisten zusammen und findet nur stehende Kisten in der Nähe, die nächste zuerst', () => {
    expect(withStock({ holz: 1 }, chestStock([{ key: 'eigene', slots: [{ item: 'holz', count: 2 }, null] }]))).toEqual({ holz: 3 });
    const blocks = new Set(['2,1,0', '1,1,0', '9,1,0']);
    const found = chestsAround((x, y, z) => (blocks.has(`${x},${y},${z}`) ? BLOCK_KISTE : 0), [0.5, 1, 0.5], ['2,1,0', '1,1,0', '9,1,0', '0,1,1']);
    expect(found).toEqual(['1,1,0', '2,1,0']);
  });
});
