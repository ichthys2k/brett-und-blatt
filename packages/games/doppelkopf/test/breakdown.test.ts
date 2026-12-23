import { resolveOptions } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';

describe('Spielzettel (#2338)', () => {
  it('die Zeilen ergeben zusammen den Spielwert', () => {
    let done = 0;
    for (let seed = 0; seed < 25; seed++) {
      let state = gameModule.setup(4, resolveOptions(gameModule, {}), `zettel-${seed}`);
      for (let i = 0; i < 200 && state.history.length === 0; i++) {
        const actor = gameModule.currentPlayers(state)[0]!;
        const moves = gameModule.legalMoves(state, actor);
        state = gameModule.applyMove(state, actor, moves[(seed + i) % moves.length]!).state;
      }
      const summary = state.history[0];
      if (!summary) continue;
      done++;
      const value = summary.items!.reduce((sum, item) => sum + (item.team === 're' ? item.points : -item.points), 0);
      expect(summary.points).toBe(!summary.noWinner && !summary.won ? -value : value);
    }
    expect(done).toBeGreaterThan(10);
  });
});
