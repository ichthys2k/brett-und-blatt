import type { GameModule } from '@brett-und-blatt/engine';
import { chainBot } from './bots';
import { describeMove } from './describe';
import { meta } from './meta';
import { applyMove, currentPlayers, isLegal, legalMoves, options, playerView, result, sampleHidden, setup, systemDelayMs, timePresets, type WhoHasMove, type WhoHasState, type WhoHasView } from './rules';

export const gameModule: GameModule<WhoHasState, WhoHasMove, WhoHasView> = {
  info: meta,
  options,
  timePresets,
  setup,
  currentPlayers,
  legalMoves,
  isLegal,
  applyMove,
  systemDelayMs,
  playerView,
  sampleHidden,
  describeMove,
  result,
  bots: [chainBot],
};
