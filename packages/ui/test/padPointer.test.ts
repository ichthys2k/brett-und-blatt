import { describe, expect, it } from 'vitest';
import { padPointerSpeed, rangeValueAt } from '../src/input/padPointer';

describe('Controller-Zeiger', () => {
  it('steht in der Mitte still und ist bei vollem Ausschlag am schnellsten', () => {
    expect(padPointerSpeed(0, 0)).toEqual({ dx: 0, dy: 0 });
    expect(padPointerSpeed(1, 0).dx).toBeGreaterThan(padPointerSpeed(0.4, 0).dx * 2);
    const diagonal = padPointerSpeed(1, 1);
    expect(Math.hypot(diagonal.dx, diagonal.dy)).toBeCloseTo(padPointerSpeed(1, 0).dx);
  });

  it('rastet einen Schieberegler an der geklickten Stelle ein', () => {
    const regler = { min: 500, max: 2500, step: 100 };
    expect(rangeValueAt(regler, 0)).toBe(500);
    expect(rangeValueAt(regler, 0.52)).toBe(1500);
    expect(rangeValueAt(regler, 2)).toBe(2500);
  });
});
