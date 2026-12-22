import { describeMove } from '@brett-und-blatt/abenteuer';
import type { GameModule } from '@brett-und-blatt/engine';
import { dragonEggBot } from './bots';
import { meta } from './meta';
import {
  applyMove, currentPlayers, legalMoves, playerView, result, sampleHidden, setup,
  type DragonEggMove, type DragonEggState, type DragonEggView,
} from './rules';

export type { DragonEggMove, DragonEggState, DragonEggView } from './rules';

export const gameModule: GameModule<DragonEggState, DragonEggMove, DragonEggView> = {
  info: meta,
  options: [],
  timePresets: {
    relaxed: { kind: 'none' },
    normal: { kind: 'perMove', moveMs: 90_000 },
    fast: { kind: 'perMove', moveMs: 45_000 },
  },
  setup,
  currentPlayers,
  legalMoves,
  applyMove,
  playerView,
  result,
  describeMove: (view, move) => describeMove(view, view.seat, move),
  sampleHidden,
  timeoutMove: () => ({ type: 'ready' }),
  bots: [dragonEggBot],
};
