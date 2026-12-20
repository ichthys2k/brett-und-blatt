import { describe, expect, it } from 'vitest';
import { EPOCHS, MUTSCHELTAG_ORDER, ZACKEN, isMutscheltag, orderOfDay, starOfRank } from '../src';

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

describe('Mutscheltag (#2081)', () => {
  it('liegt am ersten Donnerstag nach Dreikönig', () => {
    // 2027: 7. Januar ist ein Donnerstag; 2026: 8. Januar; 2028: 13. Januar.
    expect(isMutscheltag('2027-01-07')).toBe(true);
    expect(isMutscheltag('2026-01-08')).toBe(true);
    expect(isMutscheltag('2028-01-13')).toBe(true);
    expect(isMutscheltag('2027-01-14')).toBe(false);
    expect(isMutscheltag('2027-01-06')).toBe(false);
    expect(isMutscheltag('2027-02-11')).toBe(false);
    expect(isMutscheltag('kaputt')).toBe(false);
  });

  it('hat am Mutscheltag immer den gleichen Auftrag des Ausrufers', () => {
    expect(orderOfDay('2027-01-07')).toBe(MUTSCHELTAG_ORDER);
    expect(orderOfDay('2027-01-07', 'weihnacht')).toBe(MUTSCHELTAG_ORDER);
    expect(orderOfDay('2027-01-08')).not.toBe(MUTSCHELTAG_ORDER);
  });
});
