import { botMove } from '@brett-und-blatt/abenteuer';
import { Rng } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { gameModule } from '../src';

describe('Koop', () => {
  it('lässt alle gleichzeitig ziehen und wartet, bis alle fertig sind', () => {
    let state = gameModule.setup(3, {}, 'koop');
    expect(gameModule.currentPlayers(state)).toEqual([0, 1, 2]);
    state = gameModule.applyMove(state, 1, { type: 'ready' }).state;
    expect(gameModule.currentPlayers(state)).toEqual([0, 2]);
    expect(state.round).toBe(1);
  });

  it('gewinnt oder verliert gemeinsam', () => {
    let state = gameModule.setup(2, {}, 'ende');
    for (let step = 0; !gameModule.result(state); step++) {
      const seat = gameModule.currentPlayers(state)[0] as number;
      state = gameModule.applyMove(state, seat, botMove(gameModule.playerView(state, seat))).state;
      expect(step).toBeLessThan(2000);
    }
    const end = gameModule.result(state)!;
    if (end.kind === 'win') expect(end.winners).toEqual([0, 1]);
    else expect(end.kind).toBe('loss');
  });

  it('füllt Verdecktes mit denselben Karten auf, nur in anderer Reihenfolge', () => {
    const state = gameModule.setup(2, {}, 'sicht');
    const sample = gameModule.sampleHidden!(gameModule.playerView(state, 0), 0, Rng.fromSeed('x'));
    for (const seat of [0, 1]) {
      const cards = (list: { uid: number; card: string }[]) => list.map((c) => `${c.uid}:${c.card}`).sort();
      expect(cards(sample.players[seat]!.draw)).toEqual(cards(state.players[seat]!.draw));
    }
  });
});

describe('Vertrag für Spielmodule', () => {
  for (const check of gameContractChecks(gameModule)) test(check.name, check.run);
});
