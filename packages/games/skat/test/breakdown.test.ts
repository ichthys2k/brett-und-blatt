import { resolveOptions } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { skatBreakdown } from '../src/breakdown';

describe('Spielzettel (#2338)', () => {
  it('rechnet den Spielwert nach und zeigt den Skat erst nach dem Spiel', () => {
    let done = 0;
    let taken = 0;
    for (let seed = 0; seed < 30; seed++) {
      let state = gameModule.setup(3, resolveOptions(gameModule, {}), `zettel-${seed}`);
      let bid = false;
      for (let i = 0; i < 100 && state.history.length === 0 && state.phase !== 'passedOut'; i++) {
        const actor = gameModule.currentPlayers(state)[0]!;
        const moves = gameModule.legalMoves(state, actor);
        const move = (!bid && moves.find((m) => m.type === 'bid')) || moves.find((m) => m.type === (seed % 2 ? 'takeSkat' : 'playHand')) || moves.find((m) => m.type === 'pass') || moves[0]!;
        if (move.type === 'bid') bid = true;
        expect(gameModule.playerView(state, actor as number)).not.toHaveProperty('dealtSkat');
        state = gameModule.applyMove(state, actor, move).state;
      }
      const summary = state.history[0];
      if (!summary) continue;
      done++;
      const rows = skatBreakdown(summary, 3, (s) => `P${s}`)[0]!.rows;
      const base = rows.find((r) => r.label === 'Grundwert');
      if (base) {
        const factor = rows.slice(1, rows.findIndex((r) => r.total)).reduce((sum, r) => sum + Number(r.value), 0);
        expect(Number(base.value) * factor).toBe(summary.gameValue);
      }
      expect(summary.dealtSkat).toHaveLength(2);
      if (summary.pressed?.length) taken++;
    }
    expect(done).toBeGreaterThan(10);
    expect(taken).toBeGreaterThan(0);
  });
});
