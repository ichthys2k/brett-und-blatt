import type { GameModule } from '@brett-und-blatt/engine';
import { tableMatchBot } from './bots';
import { describeMove } from './describe';
import { meta } from './meta';
import { applyMove, currentPlayers, legalMoves, result, setup, type TableMatchMove, type TableMatchState } from './rules';

export type { TableMatchMove, TableMatchState } from './rules';

export const gameModule: GameModule<TableMatchState, TableMatchMove> = {
  info: meta,
  options: [],
  // Am echten Tisch läuft keine Uhr mit.
  timePresets: { relaxed: { kind: 'none' }, normal: { kind: 'none' }, fast: { kind: 'none' } },
  setup,
  currentPlayers,
  legalMoves,
  applyMove,
  playerView: (state) => ({ ...state, seed: '' }),
  result,
  describeMove,
  resignMove: (state, seat) => (state.done || !state.active[seat] ? null : { type: 'give' }),
  bots: [tableMatchBot],
};
