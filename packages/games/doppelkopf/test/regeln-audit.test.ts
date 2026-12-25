import { cardId, type CardId } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { Rng } from '@brett-und-blatt/engine';
import { applyMove, partiesPublic, playerView, sampleHidden, setup, type DokoState } from '../src/rules.js';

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

describe('Augen der Parteien in der Sicht', () => {
  function normalState(patch: Partial<DokoState> = {}): DokoState {
    const s0 = setup(4, {}, 'x');
    return {
      ...s0,
      phase: 'play',
      contract: { type: 'normal' },
      reTeam: [1, 2],
      revealedRe: [],
      completedTricks: [
        { winner: 1, cards: [], points: 10 },
        { winner: 3, cards: [], points: 25 },
      ],
      leaderSeat: 3,
      currentTrick: [],
      reEyes: 10,
      kontraEyes: 25,
      ...patch,
    } as DokoState;
  }

  it('bleiben im Normalspiel verborgen, solange die Parteien nicht für alle feststehen', () => {
    const s = normalState();
    expect(partiesPublic(s)).toBe(false);
    for (const seat of [0, 1, 2, 3, 'spectator'] as const) {
      const v = playerView(s, seat);
      expect([v.reEyes, v.kontraEyes]).toEqual([0, 0]);
    }
    const one = playerView(normalState({ revealedRe: [1] }), 0);
    expect([one.reEyes, one.kontraEyes]).toEqual([0, 0]);
  });

  it('stehen in der Sicht, sobald beide Re-Plätze offen sind, bei Solo und Hochzeit und nach dem Spiel', () => {
    for (const patch of [{ revealedRe: [1, 2] }, { contract: { type: 'damensolo', soloist: 1 }, reTeam: [1], revealedRe: [1] }, { phase: 'roundOver' }] as Partial<DokoState>[]) {
      const v = playerView(normalState(patch), 0);
      expect([v.reEyes, v.kontraEyes]).toEqual([10, 25]);
    }
    const said = playerView(normalState({ revealedRe: [1], announcements: [{ seat: 2, team: 're', call: 're' }] }), 0);
    expect([said.reEyes, said.kontraEyes]).toEqual([10, 25]);
  });

  it('die Stichprobe rechnet verborgene Augen aus den Stichen nach', () => {
    const s = setup(4, {}, 'probe');
    const state = { ...s, phase: 'play', contract: { type: 'normal' } } as DokoState;
    const sample = sampleHidden(playerView(state, 0), 0, Rng.fromSeed('p'));
    expect(sample.reEyes + sample.kontraEyes).toBe(0);
    expect(playerView(sample, 0)).toEqual(playerView(state, 0));
  });
});
