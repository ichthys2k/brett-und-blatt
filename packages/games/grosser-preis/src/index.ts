import type { GameModule, PrepareContext } from '@brett-und-blatt/engine';
import { prepare as prepareCatalog } from '@brett-und-blatt/game-knowledge-wheel';
import { prizeBot } from './bots';
import { meta } from './meta';
import { applyMove, currentPlayers, describeMove, legalMoves, options, playerView, result, sampleHidden, setup, type PrizeMove, type PrizeState } from './rules';

export { meta } from './meta';
export * from './questions';
export * from './rules';
export { prizeBot } from './bots';

export const gameModule: GameModule<PrizeState, PrizeMove> = {
  info: meta,
  options,
  timePresets: { relaxed: { kind: 'none' }, normal: { kind: 'none' }, fast: { kind: 'none' } },
  prepare: (context: PrepareContext) => prepareCatalog(context),
  setup,
  currentPlayers,
  legalMoves,
  applyMove,
  playerView,
  sampleHidden,
  describeMove,
  result,
  bots: [prizeBot],
};
