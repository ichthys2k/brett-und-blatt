import { describe, expect, it } from 'vitest';
import type { BufferGeometry } from 'three';

import { FIGURE_IDS, buildFigure, figureBudget } from '../src/stage/figures';
import { PROP_BUDGET, PROP_IDS, buildProp } from '../src/stage/props';
import { STRUCTURE_BUDGET, STRUCTURE_IDS, STRUCTURE_SIZE, buildScaffold, buildStructure } from '../src/stage/structures';

const triangles = (g: BufferGeometry): number => (g.getIndex()?.count ?? 0) / 3;

function checkGeometry(g: BufferGeometry, budget: number): void {
  const n = g.getAttribute('position').count;
  expect(n).toBeGreaterThan(20);
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['aMask', 1], ['aMove', 1], ['aPivot', 3]] as const) {
    const a = g.getAttribute(name);
    expect(a.itemSize, name).toBe(size);
    expect(a.count, name).toBe(n);
    expect((a.array as Float32Array).every((v) => Number.isFinite(v)), name).toBe(true);
  }
  expect((g.getIndex()!.array as Uint32Array).every((i) => i < n)).toBe(true);
  expect(triangles(g)).toBeLessThanOrEqual(budget);
}

describe('Figuren der Bühne', () => {
  it('jede Figur genau einmal', () => expect(new Set(FIGURE_IDS).size).toBe(51));
  for (const id of FIGURE_IDS) {
    it(`${id}: endlich, im Budget, am Boden, mit Teamfarbe`, () => {
      const g = buildFigure(id);
      checkGeometry(g, figureBudget(id));
      const box = g.boundingBox!;
      expect(box.min.y).toBeGreaterThan(-0.12);
      // Kleine aufgestellte Dinge und der Riese der Schneeball-Arena haben eigene Höhen.
      const own: Partial<Record<string, [number, number]>> = { baeuerchen: [0.8, 1.15], schaf: [0.75, 1.1], fass: [0.9, 1.25], stein: [1.1, 1.4], doppelsechs: [1.6, 1.95], riese: [2.3, 2.9], mutschelmann: [2.6, 3.2], huegel: [0.3, 0.6], loch: [0.3, 0.65], klotz: [0.5, 0.75], schneeburg: [1, 1.5], rampe: [0.55, 0.9], stab: [0.15, 0.3], schubkugel: [0.9, 1.2], bennoturm: [2.6, 3.3], konradoben: [2.5, 3.3], schneeriese: [3.4, 4.3] };
      const [lo, hi] = own[id] ?? ( figureBudget(id) > 900 ? [1.8, 2.7] : [1.2, 2.2]);
      expect(box.max.y).toBeGreaterThan(lo);
      expect(box.max.y).toBeLessThan(hi);
      const mask = g.getAttribute('aMask').array as Float32Array;
      expect(mask.some((v) => v > 0.9)).toBe(true);
    });
  }
});

describe('Gebäude der Bühne', () => {
  it('jedes Gebäude genau einmal', () => expect(new Set(STRUCTURE_IDS).size).toBe(22));
  for (const id of STRUCTURE_IDS) {
    it(`${id}: endlich, im Budget, passt auf seine Felder`, () => {
      const g = buildStructure(id);
      checkGeometry(g, STRUCTURE_BUDGET);
      const box = g.boundingBox!;
      expect(box.min.y).toBeGreaterThan(-0.12);
      // Der Bau wächst bis `height`: Darüber darf höchstens Zierrat stehen.
      expect(box.max.y).toBeLessThan(STRUCTURE_SIZE[id].height * 1.12);
      expect(box.max.y).toBeGreaterThan(STRUCTURE_SIZE[id].height * 0.75);
    });
  }
  it('Baugerüst', () => checkGeometry(buildScaffold(), 400));
});

describe('Kleine Dinge', () => {
  for (const id of PROP_IDS) it(id, () => checkGeometry(buildProp(id), id === 'welle' ? 1300 : PROP_BUDGET));
});
