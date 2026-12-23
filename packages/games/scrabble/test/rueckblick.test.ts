import { describe, expect, it } from 'vitest';
import { hindsight, HINDSIGHT_BUDGET_MS } from '../src/hindsight';
import { legalMoves, setup, type ScrabbleMove } from '../src/rules';

/** Eine Partie, in der Platz 0 mit Wörtern auf der Hand passt und Platz 1 das beste Wort legt. */
function game() {
  const state = setup(2, {}, 'rueckblick');
  const plays = legalMoves(state, 0).filter((m) => m.type === 'play');
  return { plays: plays.length, data: { seats: 2, options: {}, seed: 'rueckblick', log: [{ actor: 0 as const, move: { type: 'pass' } satisfies ScrabbleMove }] } };
}

describe('Rückblick', () => {
  it('nennt die größte verpasste Legung des Platzes', () => {
    const { plays, data } = game();
    expect(plays).toBeGreaterThan(0);
    expect(hindsight(data, 0, () => 0)).toMatch(/^Dein bester Zug wäre „[A-ZÄÖÜ]+“ gewesen \((waagerecht|senkrecht) ab [A-O]\d+\): \d+ statt 0 Punkte, in deinem 1\. Zug\.$/);
  });

  it('schweigt für Plätze ohne eigenen Zug', () => {
    expect(hindsight(game().data, 1, () => 0)).toBeNull();
  });

  it('hält das Zeitbudget ein', () => {
    let calls = 0;
    // Die Uhr springt nach dem Start über die Frist: Es wird kein Zug mehr geprüft.
    expect(hindsight(game().data, 0, () => (calls++ === 0 ? 0 : HINDSIGHT_BUDGET_MS + 1))).toBeNull();
  });
});
