import { generalBots, type GameModule } from '@brett-und-blatt/engine';
import { evaluate, fiveWinsBot } from './bots';
import { describeMove } from './describe';
import { meta } from './meta';
import { applyMove, currentPlayers, legalMoves, result, setup, type FiveWinsMove, type FiveWinsState } from './rules';

export type { FiveWinsMove, FiveWinsState } from './rules';

export const gameModule: GameModule<FiveWinsState, FiveWinsMove> = {
  info: meta,
  options: [
    {
      id: 'tiles',
      label: 'Plättchen je Person',
      description: 'Mit weniger Plättchen beginnt das Versetzen früher.',
      choices: [
        { value: '8', label: '8' },
        { value: '12', label: '12' },
        { value: '15', label: '15' },
      ],
      default: '12',
    },
  ],
  timePresets: {
    relaxed: { kind: 'none' },
    normal: { kind: 'perMove', moveMs: 45_000 },
    fast: { kind: 'perMove', moveMs: 20_000 },
  },
  setup: (seats, options) => setup(seats, options),
  currentPlayers,
  legalMoves,
  applyMove,
  playerView: (state) => state,
  result,
  describeMove,
  evaluate,
  bots: [fiveWinsBot, ...generalBots<FiveWinsState, FiveWinsMove, FiveWinsState>()],
};
