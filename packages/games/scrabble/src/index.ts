import type { GameModule } from '@brett-und-blatt/engine';
import { scrabbleBot } from './bots';
import { hindsight } from './hindsight';
import { meta } from './meta';
import {
  SCRABBLE_LEARN_KINDS,
  SCRABBLE_LEARN_MIN,
  SCRABBLE_OWN_BONUS,
  applyMove,
  currentPlayers,
  evaluate,
  isLegal,
  learnOption,
  learningReport,
  legalMoves,
  playerView,
  result,
  sampleHidden,
  scrabbleWordsFromLearn,
  setup,
  type ScrabbleMove,
  type ScrabbleState,
} from './rules';
import { describeMove } from './describe';

export type { BoardCell, LastMove, PlacedTile, ScrabbleMove, ScrabbleState } from './rules';
export {
  checkPlay,
  EXCHANGE_MIN_BAG,
  learnOption,
  learningReport,
  SCRABBLE_LEARN_KINDS,
  SCRABBLE_LEARN_MIN,
  SCRABBLE_OWN_BONUS,
  scrabbleWordsFromLearn,
} from './rules';
export { scrabbleBot } from './bots';
export { isValidWord } from './dict';

export const gameModule: GameModule<ScrabbleState, ScrabbleMove> = {
  info: meta,
  options: [
    {
      id: 'rackSize',
      label: 'Bänkchen',
      choices: [
        { value: '7', label: '7 Steine' },
        { value: '8', label: '8 Steine (leichter)' },
      ],
      default: '7',
    },
    {
      id: 'bingoBonus',
      label: 'Prämie für 7 Steine',
      choices: [
        { value: '50', label: '50 Punkte' },
        { value: '0', label: 'Aus' },
      ],
      default: '50',
    },
    {
      id: 'unlistedWords',
      label: 'Wörter außerhalb der Liste',
      description: 'Die übrigen Plätze stimmen geheim ab; eine Mehrheit muss zustimmen.',
      choices: [
        { value: 'vote', label: 'Mit Abstimmung' },
        { value: 'strict', label: 'Nur Wörter aus der Liste' },
      ],
      default: 'vote',
    },
    learnOption,
  ],
  timePresets: {
    relaxed: { kind: 'none' },
    normal: { kind: 'chessClock', baseMs: 15 * 60_000, incrementMs: 10_000 },
    fast: { kind: 'perMove', moveMs: 90_000 },
  },
  setup,
  currentPlayers,
  legalMoves,
  isLegal,
  applyMove,
  playerView,
  describeMove,
  hindsight,
  publicMove: (move) => move.type !== 'exchange' && move.type !== 'vote',
  result,
  dailyScore: (state, seat) => state.final?.[seat] ?? null,
  evaluate,
  sampleHidden,
  timeoutMove: (state) => (state.proposal ? { type: 'vote', accept: false } : { type: 'pass' }),
  bots: [scrabbleBot],
};
