import { Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src/index.js';
import { applyMove, legalMoves, playerView, sampleHidden, setup, type SkatState } from '../src/rules.js';

function play(state: SkatState, actor: number, move: Parameters<typeof applyMove>[2]): SkatState {
  return applyMove(state, actor, move).state;
}

describe('Reizen: Vorhand wird gefragt (SPL-4-1)', () => {
  it('Vorhand darf übernehmen, wenn Mittel- und Hinterhand passen', () => {
    let s = setup(3, {}, 'abc');
    const [vh, mh, hh] = s.activeSeats;
    s = play(s, mh!, { type: 'pass' });
    s = play(s, hh!, { type: 'pass' });
    expect(s.phase).toBe('bidding');
    expect(legalMoves(s, vh!).map((m) => m.type).sort()).toEqual(['hold', 'pass']);
    expect(legalMoves(s, mh!)).toEqual([]);
    s = play(s, vh!, { type: 'hold' });
    expect(s.phase).toBe('skatDecision');
    expect(s.declarerSeat).toBe(vh);
    expect(s.highestBid).toBe(18);
  });

  it('Passt auch Vorhand, wird eingepasst', () => {
    let s = setup(3, {}, 'abc');
    const [vh, mh, hh] = s.activeSeats;
    s = play(s, mh!, { type: 'pass' });
    s = play(s, hh!, { type: 'pass' });
    s = play(s, vh!, { type: 'pass' });
    expect(s.phase).toBe('passedOut');
    expect(s.declarerSeat).toBeNull();
  });
});

/** Letzter Stich eines Grand-Spiels ohne Buben; der Alleinspieler (Platz 0) verliert den Stich. */
function lastTrickState(declarerEyes: number, declarerWonEarlier: boolean): SkatState {
  const base = setup(3, {}, 'abc');
  const trick = (winner: number) => ({ winner, cards: [], points: 0 });
  const completed = Array.from({ length: 9 }, (_, i) => trick(declarerWonEarlier && i === 0 ? 0 : 1));
  return {
    ...base,
    phase: 'play',
    declarerSeat: 0,
    highestBid: 18,
    declaration: { gameType: 'grand', hand: false },
    hands: { 0: ['D7'], 1: ['D8'], 2: ['D9'] },
    skat: ['D10', 'H7'],
    discardedCards: [],
    currentTrick: [],
    completedTricks: completed,
    leaderSeat: 1,
    declarerEyes,
    opponentEyes: 120 - declarerEyes - 10,
    declarerTricksCount: declarerWonEarlier ? 1 : 0,
    scores: { 0: 0, 1: 0, 2: 0 },
    history: [],
  } as unknown as SkatState;
}

function finish(state: SkatState): SkatState {
  let s = state;
  s = play(s, 1, { type: 'play', card: 'D8' });
  s = play(s, 2, { type: 'play', card: 'D9' });
  return play(s, 0, { type: 'play', card: 'D7' });
}

describe('Wertung verlorener Spiele (SPL-4-3)', () => {
  it('Schneider verloren erhöht den Verlust um eine Stufe', () => {
    // Skat D10 = 10 Augen, dazu 15 -> 25 Augen, aber ein Stich gewonnen
    const s = finish(lastTrickState(15, true));
    expect(s.phase).toBe('roundOver');
    const sum = s.history.at(-1)!;
    expect(sum.won).toBe(false);
    // ohne 4 (keine Buben): 5 Stufen + Schneider verloren = 6 x 24 = 144
    expect(sum.gameValue).toBe(144);
    expect(sum.declarerScoreDiff).toBe(-(2 * 144 + 50));
  });

  it('Schwarz verloren erhöht um zwei Stufen', () => {
    const s = finish(lastTrickState(0, false));
    const sum = s.history.at(-1)!;
    expect(sum.won).toBe(false);
    expect(sum.gameValue).toBe(24 * 7);
  });

  it('Verloren mit mehr als 30 Augen bleibt bei der Grundstufe', () => {
    const s = finish(lastTrickState(40, true));
    expect(s.history.at(-1)!.gameValue).toBe(24 * 5);
  });
});

describe('Verlorenes Spiel am Vierertisch', () => {
  /** Platz 3 gibt und setzt aus; der Alleinspieler (Platz 0) verliert. */
  const lostAtFour = (options: Record<string, string> = {}): SkatState => {
    const flags = setup(4, options, 'vier');
    return finish({ ...lastTrickState(40, true), playerCount: 4, dealerSeat: 3, activeSeats: [0, 1, 2], scores: { 0: 0, 1: 0, 2: 0, 3: 0 }, dealerShares: flags.dealerShares } as SkatState);
  };

  it('auch der aussetzende Geber bekommt 30 Punkte', () => {
    const s = lostAtFour();
    expect(s.history.at(-1)!.won).toBe(false);
    expect([s.scores[1], s.scores[2], s.scores[3]]).toEqual([30, 30, 30]);
  });

  it('vorher begonnene Partien (ohne die verborgene Option) werten wie damals', () => {
    const s = lostAtFour({ dealerShare: 'off' });
    expect([s.scores[1], s.scores[2], s.scores[3]]).toEqual([30, 30, 0]);
  });
});

describe('Aufgegebene Züge (SPL-4-4)', () => {
  it('concede und claimRest gibt es nicht mehr als Züge', () => {
    const s = lastTrickState(15, true);
    expect(gameModule.isLegal!(s, 0, { type: 'concede' } as never)).toBe(false);
    expect(gameModule.isLegal!(s, 0, { type: 'claimRest' } as never)).toBe(false);
  });
});

describe('sampleHidden bei Ouvert (SPL-4-5)', () => {
  it('verteilt keine Karte doppelt', () => {
    let s = setup(3, {}, 'abc');
    const [vh, mh, hh] = s.activeSeats;
    s = play(s, mh!, { type: 'bid', value: 18 });
    s = play(s, vh!, { type: 'pass' });
    s = play(s, hh!, { type: 'pass' });
    const d = s.declarerSeat!;
    s = play(s, d, { type: 'playHand' });
    s = play(s, d, { type: 'declare', declaration: { gameType: 'null', hand: true, ouvert: true } });
    const other = s.activeSeats.find((x) => x !== d)!;
    const v = playerView(s, other);
    for (let i = 0; i < 30; i++) {
      const smp = sampleHidden(v, other, new Rng(Rng.fromSeed('t' + i).state));
      const all = [...Object.values(smp.hands).flat(), ...smp.skat];
      expect(new Set(all).size).toBe(all.length);
      expect(smp.hands[d]).toEqual(s.hands[d]);
    }
  });
});
