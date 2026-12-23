import { describe, expect, it } from 'vitest';
import { sortHand } from '../src/handOrder';

describe('Mau-Mau: Handkarten sortieren', () => {
  const hand = ['S1.1', 'H7.1', 'C11.1', 'H1.1', 'C7.1'] as const;

  it('sortiert nach Farbe, dann Wert (Ass zuletzt)', () => {
    expect(sortHand(hand, 'color')).toEqual(['C7.1', 'C11.1', 'H7.1', 'H1.1', 'S1.1']);
  });

  it('sortiert nach Wert, dann Farbe', () => {
    expect(sortHand(hand, 'number')).toEqual(['C7.1', 'H7.1', 'C11.1', 'H1.1', 'S1.1']);
  });
});
