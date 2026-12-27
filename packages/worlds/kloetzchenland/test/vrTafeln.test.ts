import { smallestTarget, tafelLayout, tafelTargets } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { RECIPES_PER_PAGE, chestTafel, craftTafel, ovenTafel, pageOf, type VrRecipe } from '../src/vrTafeln';

const recipes: VrRecipe[] = Array.from({ length: RECIPES_PER_PAGE + 3 }, (_, i) => ({ id: `r${i}`, label: `Rezept ${i} ×1`, need: '1 Holz (du hast 2)', blocker: i % 2 ? 'Du brauchst: Stein' : null }));
const targets = (model: Parameters<typeof tafelLayout>[0]) => tafelTargets(tafelLayout(model)).map((c) => c.id);

describe('Tafeln für Handwerk in VR', () => {
  it('blättert innerhalb der Grenzen', () => {
    expect(pageOf(recipes, 9, RECIPES_PER_PAGE)).toMatchObject({ page: 1, pages: 2 });
    expect(pageOf([], -1, 9)).toMatchObject({ page: 0, pages: 1 });
  });

  it('bietet Rezepte, Herstellen und Blättern', () => {
    const model = craftTafel({ title: 'Basteln', recipes, page: 0, selected: 'r0', onlyReady: false });
    expect(targets(model)).toEqual(expect.arrayContaining(['r:r0', 'make:1', 'make:5', 'pg:1', 'filter', 'close']));
    expect(smallestTarget(tafelLayout(model))).toBeGreaterThanOrEqual(0.06);
  });

  it('sperrt Herstellen ohne Material', () => {
    expect(targets(craftTafel({ title: 'Basteln', recipes, page: 0, selected: 'r1', onlyReady: false }))).not.toContain('make:1');
  });

  it('zeigt im Ofen Abholen und Abbrechen, gesperrt nur Rezepte und Schließen', () => {
    const open = ovenTafel({ title: 'Ofen', recipes, page: 0, selected: null, done: '2× Glas', queue: [{ n: 0, label: 'Glas, 20 s' }] });
    expect(targets(open)).toEqual(expect.arrayContaining(['collect', 'cancel:0', 'close']));
    const locked = ovenTafel({ title: 'Ofen', recipes, page: 0, selected: null, done: '2× Glas', queue: [{ n: 0, label: 'Glas, 20 s' }], locked: 'Nur ansehen' });
    expect(targets(locked)).not.toContain('collect');
    expect(targets(locked)).not.toContain('cancel:0');
  });

  it('legt aus der Kiste und hinein', () => {
    const model = chestTafel({ title: 'Kiste', chest: [{ index: 3, label: 'Holz ×4' }], bag: [{ index: 0, label: 'Stein ×2' }], chestPage: 0, bagPage: 0 });
    expect(targets(model)).toEqual(expect.arrayContaining(['take:3', 'put:0', 'all', 'close']));
  });
});
