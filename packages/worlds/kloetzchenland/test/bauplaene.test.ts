import { describe, expect, it } from 'vitest';
import { BAUPLAENE, bauplanReason, neueBauplaene, recipeUnlocked } from '../src/bauplaene';
import { KLOETZCHEN_RECIPES, isSurvivalItem } from '../src/hud';
import { craftWithChests } from '../src/kistenBasteln';
import { RECIPES, canCraft, collectDrops, craft, createKreislaufState } from '../src/kreislauf';
import { kloetzchenSammelbuch } from '../src/sammelbuch';

const PLAN_IDS = BAUPLAENE.map((p) => p.recipe);
const voll = { eis: 9, laub: 9, sand: 9, schnee: 9, erde: 9, zweig: 9, planken: 9, holz: 9, pflaster: 9 };

describe('Baupläne (#1802)', () => {
  it('schaltet je Fund genau einen Bauplan frei, nur über `gesammelt`', () => {
    for (const plan of BAUPLAENE) {
      expect(recipeUnlocked({}, plan.recipe)).toBe(false);
      expect(recipeUnlocked({ [plan.find]: 0 }, plan.recipe)).toBe(false);
      expect(recipeUnlocked({ [plan.find]: 1 }, plan.recipe)).toBe(true);
    }
    expect(bauplanReason({}, 'komposterde')).toBe('Bauplan fehlt noch: Finde einmal Glühpilz');
    expect(bauplanReason({ gluehpilz: 1 }, 'komposterde')).toBeNull();
  });

  it('lehnt gesperrte Rezepte ab, auch mit Zutaten aus der Kiste', () => {
    for (const plan of BAUPLAENE) {
      const state = { ...createKreislaufState(), beutel: voll };
      const recipe = RECIPES.find((r) => r.id === plan.recipe)!;
      expect(canCraft(state, recipe)).toBe(false);
      expect(craft(state, plan.recipe)).toBeNull();
      const kiste = [{ key: 'eigene', slots: [{ item: 'eis', count: 9 }, { item: 'laub', count: 9 }, { item: 'sand', count: 9 }] }];
      expect(craftWithChests(createKreislaufState(), kiste, plan.recipe)).toBeNull();
      const frei = collectDrops(state, [{ item: plan.find, count: 1 }]);
      expect(canCraft(frei, recipe)).toBe(true);
      expect(craft(frei, plan.recipe)?.beutel[recipe.makes.item]).toBe((frei.beutel[recipe.makes.item] ?? 0) + recipe.makes.count);
    }
  });

  it('meldet nur neu freigeschaltete Baupläne', () => {
    expect(neueBauplaene({}, { kaktus: 1 }).map((p) => p.recipe)).toEqual(['kaktus-ziehen']);
    expect(neueBauplaene({ kaktus: 1 }, { kaktus: 4 })).toEqual([]);
    expect(neueBauplaene({ eis: 2 }, { eis: 2 })).toEqual([]);
    expect(neueBauplaene({}, { holz: 3 })).toEqual([]);
  });

  it('lässt alle bisherigen Rezepte frei und bringt keine Schleife mit Gewinn', () => {
    for (const r of KLOETZCHEN_RECIPES) if (!PLAN_IDS.includes(r.id)) expect(recipeUnlocked({}, r.id), r.id).toBe(true);
    for (const id of PLAN_IDS) {
      const made = KLOETZCHEN_RECIPES.find((r) => r.id === id)!.makes[0]!.item;
      expect(isSurvivalItem(made)).toBe(false);
      // Kein anderes Rezept stellt dieses Stück her.
      expect(KLOETZCHEN_RECIPES.filter((r) => r.makes.some((m) => m.item === made)).map((r) => r.id)).toEqual([id]);
    }
    // Schnee → Eis → Schnee verliert.
    const eis = KLOETZCHEN_RECIPES.find((r) => r.id === 'eis')!;
    const schaben = KLOETZCHEN_RECIPES.find((r) => r.id === 'schnee-schaben')!;
    expect((eis.makes[0]!.count / schaben.needs[0]!.count) * schaben.makes[0]!.count).toBeLessThan(eis.needs[0]!.count);
  });

  it('steht im Sammelbuch; die Funde bleiben Funde', () => {
    const book = kloetzchenSammelbuch({ gesammelt: { eis: 1 }, gebastelt: {}, tiere: null });
    const plaene = book.sections.find((s) => s.id === 'bauplaene')!;
    expect(plaene.entries.map((e) => [e.id, e.found])).toEqual([['schnee-schaben', true], ['komposterde', false], ['kaktus-ziehen', false]]);
    const funde = book.sections.find((s) => s.id === 'funde')!.entries.map((e) => e.id);
    expect(funde).toEqual(expect.arrayContaining(['erde', 'schnee', 'kaktus']));
  });
});
