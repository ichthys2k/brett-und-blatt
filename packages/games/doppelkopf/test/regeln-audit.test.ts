import { cardId, type CardId } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { applyMove, playerView, setup, type DokoState } from '../src/rules.js';

const C = (suit: 'C' | 'S' | 'H' | 'D', rank: number, copy = 1): CardId => cardId(suit, rank as never, copy as never);

function playTrick(state: DokoState, cards: Array<[number, CardId]>): DokoState {
  let s = state;
  for (const [p, c] of cards) {
    s = { ...s, hands: { ...s.hands, [p]: [...(s.hands[p] ?? []).filter((x) => x !== c), c] } };
    s = applyMove(s, p, { type: 'play', card: c }).state;
  }
  return s;
}

function hochzeitState(done: number): DokoState {
  const s0 = setup(4, {}, 'x');
  return {
    ...s0,
    phase: 'play',
    contract: { type: 'hochzeit', soloist: 0 },
    hochzeitSeat: 0,
    reTeam: [0],
    revealedRe: [0],
    hochzeitTrickCount: done,
    completedTricks: Array.from({ length: done }, () => ({ winner: 0, cards: [], points: 0 })),
    leaderSeat: 0,
    currentTrick: [],
    hands: { 0: [], 1: [], 2: [], 3: [] },
    reEyes: 0,
    kontraEyes: 0,
  } as DokoState;
}

describe('Hochzeit (SPL-3-1, SPL-3-5)', () => {
  it('der Partner wird nur in den ersten drei Stichen gefunden', () => {
    const late = playTrick(hochzeitState(3), [[0, C('D', 9)], [1, C('D', 13)], [2, C('D', 10)], [3, C('D', 9, 2)]]);
    expect(late.reTeam).toEqual([0]);
  });

  it('im dritten Stich wird der Partner noch gefunden und beiden angezeigt', () => {
    const s = playTrick(hochzeitState(2), [[0, C('D', 9)], [1, C('D', 13)], [2, C('D', 10)], [3, C('D', 9, 2)]]);
    expect(s.reTeam.sort()).toEqual([0, 2].sort());
    for (const seat of [0, 1, 2, 3]) expect(playerView(s, seat).reTeam.sort()).toEqual([0, 2]);
  });
});

describe('Alleinspieler im Normalspiel (SPL-3-3)', () => {
  function lastTrick(reEyes: number, kontraEyes: number, reWinsLast: boolean): DokoState {
    const s0 = setup(4, {}, 'x');
    const s = {
      ...s0,
      phase: 'play',
      contract: { type: 'normal' },
      reTeam: [0],
      reEyes,
      kontraEyes,
      leaderSeat: 0,
      completedTricks: Array.from({ length: 11 }, () => ({ winner: 0, cards: [], points: 0 })),
      currentTrick: [],
      hands: { 0: [], 1: [], 2: [], 3: [] },
    } as DokoState;
    const high = C('D', 10, 2);
    return playTrick(s, [
      [0, reWinsLast ? high : C('D', 9)],
      [1, reWinsLast ? C('D', 13) : high],
      [2, C('D', 10)],
      [3, C('D', 9, 2)],
    ]);
  }

  it('gewinnt der Einzelne, bekommt er das Dreifache, die Summe ist null', () => {
    const s = lastTrick(130, 90, true);
    const d = s.history.at(-1)!;
    expect(d.won).toBe(true);
    const diffs = Object.values(d.scorePerPlayer);
    expect(diffs.reduce((a, b) => a + b, 0)).toBe(0);
    expect(d.scorePerPlayer[0]).toBe(3 * d.points);
  });

  it('verliert der Einzelne, zahlt er dreifach', () => {
    const s = lastTrick(40, 150, false);
    const d = s.history.at(-1)!;
    expect(d.won).toBe(false);
    expect(Object.values(d.scorePerPlayer).reduce((a, b) => a + b, 0)).toBe(0);
    expect(d.scorePerPlayer[0]).toBe(-3 * d.points);
  });
});
