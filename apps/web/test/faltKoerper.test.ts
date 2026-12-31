import { foldNet, Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { emptyHeights, matchesViews, randomBuilding, sameView, trimView, viewOf } from '../src/lib/ansichten';
import { checkDrawing, cuboidLines, givenLines, pieces, ruleDrawing, SHEET, sketchDims, unitsOf } from '../src/lib/schraegbild';

describe('Schrägbild', () => {
  it('hat zwölf Kanten, davon drei gestrichelt', () => {
    const lines = cuboidLines([3, 2, 4]);
    expect(lines).toHaveLength(12);
    expect(lines.filter((l) => l.dashed)).toHaveLength(3);
  });

  it('erlaubt eine Kante in zwei Zügen und jede Lage auf dem Blatt', () => {
    const wanted = cuboidLines([2, 1, 2]);
    const [first, ...rest] = wanted;
    const mid: [number, number] = [(first!.from[0] + first!.to[0]) / 2, first!.from[1]];
    const split = [{ ...first!, to: mid }, { ...first!, from: mid }, ...rest];
    expect(checkDrawing(split, wanted).ok).toBe(true);
    const moved = split.map((l) => ({ ...l, from: [l.from[0] + 3, l.from[1] + 1] as const, to: [l.to[0] + 3, l.to[1] + 1] as const }));
    expect(checkDrawing(moved, wanted).ok).toBe(false);
    expect(checkDrawing(moved, wanted, true).ok).toBe(true);
    expect(checkDrawing(wanted.map((l) => ({ ...l, dashed: false })), wanted).style).toBeGreaterThan(0);
  });

  it('stellt nur Aufgaben, die aufs Blatt passen', () => {
    for (let i = 0; i < 60; i++)
      for (const level of ['leicht', 'schwer'] as const) {
        const lines = cuboidLines(sketchDims(Rng.fromSeed(`s-${i}`), level));
        for (const l of lines)
          for (const [x, y] of [l.from, l.to]) {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(SHEET.cols);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeLessThanOrEqual(SHEET.rows);
          }
        expect(pieces(lines).size).toBe(lines.flatMap(unitsOf).length);
      }
    expect(givenLines([3, 2, 4], 'schwer')).toHaveLength(3);
  });

  it('unterscheidet die falschen Zeichnungen von der richtigen', () => {
    for (const rule of ['dashed', 'half', 'direction', 'angle'] as const) expect(checkDrawing(ruleDrawing(rule), ruleDrawing('ok'), true).ok).toBe(false);
  });
});

describe('Drei Ansichten', () => {
  // vorne: 2 0 1 – hinten: 0 0 3
  const building = [
    [2, 0, 1],
    [0, 0, 3],
  ];

  it('zeigt Grundriss, Aufriss und die Seiten', () => {
    expect(trimView(viewOf(building, 'oben'))).toBe('..#/#.#');
    expect(trimView(viewOf(building, 'vorne'))).toBe('..#/#.#/#.#');
    expect(trimView(viewOf(building, 'rechts'))).toBe('.#/##/##');
    expect(trimView(viewOf(building, 'links'))).toBe('#./##/##');
  });

  it('lässt jede passende Bauweise gelten', () => {
    for (let i = 0; i < 40; i++) {
      const h = randomBuilding(Rng.fromSeed(`b-${i}`), 3, 3);
      expect(matchesViews(h, h, ['oben', 'vorne', 'links'])).toBe(true);
      expect(matchesViews(emptyHeights(3, 3), h, ['oben'])).toBe(false);
      expect(sameView(viewOf(h, 'vorne'), viewOf(h, 'vorne'))).toBe(true);
    }
    expect(foldNet([]).closed).toBe(false);
  });
});
