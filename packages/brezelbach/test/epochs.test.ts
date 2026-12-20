import { describe, expect, it } from 'vitest';
import { EPOCHS, ZACKEN, starOfRank } from '../src';

describe('Mutschelstern: acht Epochen (#2081)', () => {
  it('hat acht Zacken mit eindeutigen Kennungen und Texten', () => {
    expect(ZACKEN).toBe(8);
    expect(new Set(EPOCHS.map((e) => e.id)).size).toBe(8);
    for (const e of EPOCHS) {
      expect(e.name).not.toBe('');
      expect(e.text).not.toBe('');
    }
  });

  it('füllt je Aufstieg eine Zacke', () => {
    expect(starOfRank(0)).toEqual({ filled: 0, current: EPOCHS[0], golden: false, beyond: 0 });
    expect(starOfRank(3).filled).toBe(3);
    expect(starOfRank(3).current).toBe(EPOCHS[3]);
  });

  it('wird nach acht Aufstiegen golden und zählt Jubiläen weiter', () => {
    expect(starOfRank(7).golden).toBe(false);
    const gold = starOfRank(8);
    expect(gold).toEqual({ filled: 8, current: null, golden: true, beyond: 0 });
    expect(starOfRank(11).beyond).toBe(3);
  });

  it('übersteht ungültige Eingaben', () => {
    expect(starOfRank(-2).filled).toBe(0);
    expect(starOfRank(Number.NaN).filled).toBe(0);
  });
});
