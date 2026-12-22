/** Tischbeschreibung (Tisch-Baukasten S3e, #966): alle Varianten, auch Fünfer mit Spinner und Mexican Train. */
import { resolveOptions } from '@brett-und-blatt/engine';
import { sampleLearnOptions, tableContractChecks } from '@brett-und-blatt/engine/testing';
import type { TableOf } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

describe('Tisch', () => {
  for (const variant of ['block', 'draw', 'fives', 'mexican'])
    for (const check of tableContractChecks(gameModule, table as TableOf, { options: { variant }, seatCounts: [2, 4], randomGames: 3 })) it(`${variant}: ${check.name}`, check.run);
  for (const check of tableContractChecks(gameModule, table as TableOf, { options: sampleLearnOptions('pair', 8), seatCounts: [2, 4], randomGames: 3 })) it(`Lernstoff: ${check.name}`, check.run);
});

describe('Tisch: letzter Zug', () => {
  it('markiert nach jedem Zug den zuletzt gesetzten Stein', () => {
    let state = gameModule.setup(gameModule.info.players.min, resolveOptions(gameModule, {}), 'letzter-zug');
    expect(table(gameModule.playerView(state, 0), [], null).objects.filter((o) => o.mark === 'last')).toEqual([]);
    for (let step = 0; step < 6; step++) {
      const actor = gameModule.currentPlayers(state)[0] as number;
      const moves = gameModule.legalMoves(state, actor);
      const move = moves.find((m) => m.type === 'play') ?? moves[0]!;
      state = gameModule.applyMove(state, actor, move).state;
      const marked = table(gameModule.playerView(state, actor), [], actor).objects.filter((o) => o.mark === 'last');
      const played = state.lastPlayed;
      expect(marked.map((o) => o.id.replace(/^(kette|zug)-/, ''))).toEqual(played ? [String(played.stone)] : []);
    }
  });
});
