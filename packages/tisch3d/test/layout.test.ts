/** Räumlicher Fokus und Lage-Rechnung (Tisch-Baukasten S1/S2, #964/#965). */
import { describe, expect, it } from 'vitest';
import { RACK_Z, gridCell, pointSpacing, rackCell, spotPosition, stepFocus, type FocusPoint } from '../src/layout';

const grid: FocusPoint[] = Array.from({ length: 9 }, (_, i) => ({ key: `f${i}`, x: ((i % 3) - 1) * 0.1, z: (Math.floor(i / 3) - 1) * 0.1 }));

describe('Abstand benachbarter Stellen', () => {
  it('nimmt den kleinsten Abstand und übergeht doppelte Stellen', () => {
    expect(pointSpacing([[0, 0], [0, 0], [0.3, 0.4], [2, 0]])).toBeCloseTo(0.5);
  });
  it('ist ohne zweite Stelle unbegrenzt', () => {
    expect(pointSpacing([[1, 1]])).toBe(Infinity);
  });
});

describe('Fokus mit dem Steuerkreuz', () => {
  it('beginnt am Ziel nächst dem eigenen Platz (vorn links)', () => {
    expect(stepFocus(grid, null, 'up')).toBe('f6');
  });
  it('springt in Pfeilrichtung zum nächsten Ziel und bleibt am Rand stehen', () => {
    expect(stepFocus(grid, 'f4', 'up')).toBe('f1');
    expect(stepFocus(grid, 'f4', 'left')).toBe('f3');
    expect(stepFocus(grid, 'f4', 'right')).toBe('f5');
    expect(stepFocus(grid, 'f4', 'down')).toBe('f7');
    expect(stepFocus(grid, 'f2', 'right')).toBe('f2');
  });
  it('überspringt Lücken in der Richtung', () => {
    const sparse = grid.filter((p) => p.key !== 'f5');
    expect(stepFocus(sparse, 'f3', 'right')).toBe('f4');
    expect(stepFocus(sparse, 'f4', 'right')).toBe('f2');
    expect(stepFocus([], null, 'up')).toBeNull();
  });
});

describe('Lage der Stellen', () => {
  it('Raster, Gestell und Vorrat', () => {
    expect(gridCell(3, 3, 0.12, 4)).toEqual([0, 0]);
    const rack = { kind: 'rack' as const, id: 'g', cols: 7, rows: 6, cell: 0.055 };
    expect(rackCell(rack, 0)[0]).toBeCloseTo(-3 * 0.055);
    expect(spotPosition(rack, 3, true)[0]).toBeCloseTo(0);
    expect(spotPosition(rack, 3, true)[2]).toBe(RACK_Z);
    const row = { kind: 'supply' as const, id: 'v', owner: 0, at: [0.2, -0.2] as [number, number], style: 'row' as const, piece: { shape: 'stone' as const, color: 'light' as const } };
    expect(spotPosition(row, 2)[2]).toBeCloseTo(-0.2 + 2 * 0.042);
  });
});
