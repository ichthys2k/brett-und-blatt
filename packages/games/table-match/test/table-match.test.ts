import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { gameModule, type TableMatchMove, type TableMatchState } from '../src';

function play(seats: number, moves: [number, TableMatchMove][], seed = 'test'): TableMatchState {
  let state = gameModule.setup(seats, {}, seed);
  for (const [seat, move] of moves) state = gameModule.applyMove(state, seat, move).state;
  return state;
}

describe('Tischpartie', () => {
  it('ein Sieg zählt erst, wenn alle zugestimmt haben', () => {
    const half = play(3, [[0, { type: 'claim', outcome: 2 }], [1, { type: 'agree' }]]);
    expect(gameModule.result(half)).toBeNull();
    expect(gameModule.result(gameModule.applyMove(half, 2, { type: 'agree' }).state)).toEqual({ kind: 'win', winners: [2] });
  });

  it('Ablehnen verwirft den Vorschlag; Unentschieden geht', () => {
    const state = play(2, [[0, { type: 'claim', outcome: 0 }], [1, { type: 'reject' }]]);
    expect(state.claim).toBeNull();
    expect(state.rejectedBy).toBe(1);
    expect(gameModule.result(play(2, [[1, { type: 'claim', outcome: 'draw' }], [0, { type: 'agree' }]]))).toEqual({ kind: 'draw' });
  });

  it('zu zweit gewinnt beim Verschenken sofort die andere Person, zu dritt scheidet man aus', () => {
    expect(gameModule.result(play(2, [[0, { type: 'give' }]]))).toMatchObject({ kind: 'win', winners: [1] });
    const three = play(3, [[0, { type: 'give' }]]);
    expect(gameModule.result(three)).toBeNull();
    expect(gameModule.legalMoves(three, 0)).toEqual([]);
  });

  it('die Münze braucht alle Zustimmungen, trifft jeden Platz und ist vorher nicht zu sehen', () => {
    const winners = new Set<number>();
    for (let i = 0; i < 20; i++) {
      const state = play(2, [[0, { type: 'claim', outcome: 'coin' }], [1, { type: 'agree' }]], `s${i}`);
      const result = gameModule.result(state);
      if (result?.kind === 'win') winners.add(result.winners[0]!);
    }
    expect([...winners].sort()).toEqual([0, 1]);
    expect(gameModule.playerView(play(2, []), 0).seed).toBe('');
  });
});

describe('Vertrag für Spielmodule', () => {
  for (const check of gameContractChecks(gameModule)) test(check.name, check.run);
});
