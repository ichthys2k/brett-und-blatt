import { describe, expect, it } from 'vitest';
import { buyProgress } from '../src';

describe('Fortschritt zum Kauf', () => {
  it('zeigt Anteil, Rest und Wartezeit', () => {
    expect(buyProgress(25, 100, 5)).toEqual({ fraction: 0.25, missing: 75, secondsLeft: 15 });
  });

  it('ohne Ertrag gibt es keine Wartezeit', () => {
    expect(buyProgress(10, 100, 0).secondsLeft).toBeNull();
  });

  it('ist voll, sobald der Vorrat reicht', () => {
    expect(buyProgress(100, 100, 1)).toEqual({ fraction: 1, missing: 0, secondsLeft: 0 });
    expect(buyProgress(500, 100, 1).fraction).toBe(1);
  });

  it('negativer Vorrat zählt als leer', () => {
    expect(buyProgress(-50, 100, 10)).toEqual({ fraction: 0, missing: 100, secondsLeft: 10 });
  });
});
