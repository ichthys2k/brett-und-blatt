/** Tischbeschreibung (Tisch-Baukasten S10, #966). */
import { resolveOptions } from '@brett-und-blatt/engine';
import { tableContractChecks } from '@brett-und-blatt/engine/testing';
import type { TableOf } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

const { min, max } = gameModule.info.players;

describe('Tisch', () => {
  for (const check of tableContractChecks(gameModule, table as TableOf, { seatCounts: [...new Set([min, max])], randomGames: 4 })) it(check.name, check.run);
});

describe('Tisch: letzter Zug', () => {
  it('markiert nach jedem Zug den zuletzt gesetzten Stein', () => {
    let state = gameModule.setup(gameModule.info.players.min, resolveOptions(gameModule, {}), 'letzter-zug');
    expect(table(gameModule.playerView(state, 0), [], null).objects.filter((o) => o.mark === 'last')).toEqual([]);
    for (let step = 0; step < 6; step++) {
      const actor = gameModule.currentPlayers(state)[0] as number;
      const moves = gameModule.legalMoves(state, actor);
      const move = moves[0]!;
      state = gameModule.applyMove(state, actor, move).state;
      const marked = table(gameModule.playerView(state, actor), [], actor).objects.filter((o) => o.mark === 'last');
      expect(marked).toHaveLength(1);
      if (move.type === 'push') expect(marked[0]!.id).toBe(`gang-${state.cells[marked[0]!.spot.at as number]!.id}`);
      if (move.type === 'push') expect(state.cells.some((t) => t.id === state.spare.id)).toBe(false);
    }
  });
});
