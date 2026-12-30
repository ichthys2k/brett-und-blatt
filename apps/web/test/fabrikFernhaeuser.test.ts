/* Die Häuser für Harz, Bambus und Kautschuk (#2577, D8): Jedes steht im Angebot, lässt sich bauen und hat Zeichen und Preis. */
import { BUILDING, BUILDINGS, RECIPES, WARE, defaultRecipe } from '@brett-und-blatt/fabrik';
import { createWorksite } from '@brett-und-blatt/werkort';
import { DIG_VERSIONS, digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { HANG } from '@brett-und-blatt/fabrik-gelaende/hill';
import { applyMove, openFactory } from '@brett-und-blatt/fabrik-gelaende/shared/factory';
import { priceOf } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { HOUSES } from '@brett-und-blatt/fabrik-gelaende/works';
import { isArt } from '../src/console/fabrikGelaende/sticker';
import { recipeChoices } from '../src/console/fabrikGelaende/RecipeRow';

const ground = digPlace(holeSpielWelt());

describe('Häuser für die Fernwaren', () => {
  it('lassen sich bauen und haben Preis und Zeichen für alles, was sie brauchen und machen', () => {
    const r = openFactory(createWorksite('gruppe'), ground, DIG_VERSIONS, 1_800_000_000_000, 'empty');
    if (!r.ok) throw new Error(r.reason);
    const keys = ['rag-collector', 'paper-mill', 'print-shop', 'retort', 'ink-kitchen', 'flax-field', 'ropery', 'scaffold-works', 'pasture', 'spinning-room', 'loom', 'belt-maker'] as const;
    keys.forEach((key, n) => {
      const type = BUILDING[key];
      expect(HOUSES).toContain(type);
      expect(priceOf(type).length, key).toBeGreaterThan(0);
      const at = (4 + Math.floor(n / 4) * 6) * HANG.side + 6 + (n % 4) * 8;
      expect(applyMove(r.factory, { k: 'house', area: 0, type, at, ware: -1 }), key).toMatchObject({ ok: true });
      const recipe = RECIPES[defaultRecipe(type)]!;
      for (const [ware] of [...recipe.inputs, ...recipe.outputs]) expect(isArt(Object.keys(WARE).find((k) => WARE[k as keyof typeof WARE] === ware)!), `${BUILDINGS[type]!.name} ${ware}`).toBe(true);
      expect(isArt(key)).toBe(true);
    });
  });

  it('bietet bei der Druckerei beide Rezepte an, beim Posten die Proben', () => {
    expect(recipeChoices(BUILDING['print-shop'], [])).toHaveLength(2);
    expect(recipeChoices(BUILDING['trading-post'], [WARE.resin, WARE.bamboo])).toHaveLength(2);
    expect(recipeChoices(BUILDING.loom, [WARE.resin])).toHaveLength(0);
  });
});
