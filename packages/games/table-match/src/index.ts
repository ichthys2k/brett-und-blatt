import type { GameModule } from '@brett-und-blatt/engine';
import { tableMatchBot } from './bots';
import { helperDelayMs, helperOptions, helperTimerKey } from '@brett-und-blatt/helfer';
import { describeMove } from './describe';
import { meta } from './meta';
import { applyMove, currentPlayers, legalMoves, result, setup, isLegal, type TableMatchMove, type TableMatchState } from './rules';

export type { TableMatchMove, TableMatchState } from './rules';

export const gameModule: GameModule<TableMatchState, TableMatchMove> = {
  info: meta,
  options: helperOptions,
  // Die Sanduhr ist der einzige Teil in Echtzeit; ihr Ablauf ist kein Geheimnis, alle Geräte zeigen dieselbe Frist.
  clockOption: 'hourglass',
  publicSystemTimer: true,
  systemDelayMs: (state) => helperDelayMs(state.helpers),
  systemTimerKey: (state) => helperTimerKey(state.helpers),
  // Am echten Tisch läuft keine Uhr mit.
  timePresets: { relaxed: { kind: 'none' }, normal: { kind: 'none' }, fast: { kind: 'none' } },
  setup,
  currentPlayers,
  legalMoves,
  isLegal,
  applyMove,
  playerView: (state) => ({ ...state, seed: '' }),
  result,
  describeMove,
  resignMove: (state, seat) => (state.done || !state.active[seat] ? null : { type: 'give' }),
  bots: [tableMatchBot],
};
