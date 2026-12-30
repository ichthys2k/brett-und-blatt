import { describe, expect, it } from 'vitest';
import { RECIPES, WARE } from '@brett-und-blatt/fabrik';
import { HOUSES } from '@brett-und-blatt/fabrik-gelaende/works';

describe('Echazwerk im Gelände: alle Waren der Aufträge', () => {
  it('lassen sich mit den Häusern der Leiste herstellen', () => {
    const houses = new Set<number>(HOUSES);
    const made = new Set<number>();
    for (const recipe of RECIPES) {
      if (!houses.has(recipe.building)) continue;
      for (const [ware] of recipe.outputs) made.add(ware);
    }
    const wanted = ['brick', 'beam', 'iron', 'nails', 'tool', 'glass', 'book', 'eggs', 'milk', 'meat', 'leather', 'rail', 'sleeper', 'jug', 'game-box'] as const;
    expect(wanted.filter((key) => !made.has(WARE[key]))).toEqual([]);
  });
});
