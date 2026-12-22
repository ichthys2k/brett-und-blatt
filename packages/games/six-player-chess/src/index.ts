import { randomBot, type BotDefinition, type GameModule } from '@brett-und-blatt/engine';
import { sixChessBot } from './bot';
import { describeMove } from './describe';
import { meta } from './meta';
import { applyMove, currentPlayers, legalMoves, resignMove, result, setup, type SixChessMove, type SixChessState } from './rules';

export type { Piece, PieceType, SixChessMove, SixChessState } from './rules';
export { COLOR_NAMES, initialBoard, teamOf } from './rules';
export { CELLS, cellAt, cellName, isPromotionCell } from './board';

export const gameModule: GameModule<SixChessState, SixChessMove> = {
  info: meta,
  options: [
    {
      id: 'mode',
      label: 'Spielart',
      description: 'Jeder gegen jeden mit Punkten – oder Rot, Grün und Lila gegen Blau, Gelb und Türkis.',
      choices: [
        { value: 'ffa', label: 'Jeder gegen jeden' },
        { value: 'teams', label: 'Teams' },
      ],
      default: 'ffa',
    },
    {
      id: 'roundLimit',
      label: 'Rundengrenze',
      description: 'Nach der letzten Runde entscheiden die Punkte. Ohne Grenze endet die Partie erst nach langer Ruhe ohne Schlagen und Bauernzug.',
      choices: [
        { value: '20', label: '20 Runden' },
        { value: '30', label: '30 Runden' },
        { value: 'unlimited', label: 'Ohne Grenze' },
      ],
      default: '30',
    },
  ],
  timePresets: {
    relaxed: { kind: 'none' },
    normal: { kind: 'perMove', moveMs: 30_000, bankMs: 60_000 },
    fast: { kind: 'chessClock', baseMs: 300_000, incrementMs: 3_000 },
  },
  setup,
  currentPlayers,
  legalMoves,
  applyMove,
  playerView: (state) => state,
  result,
  resignMove,
  describeMove,
  // Die allgemeine Monte-Carlo-Suche wäre bei sechs Spielern auf 235 Feldern zu langsam.
  bots: [sixChessBot, randomBot as unknown as BotDefinition<SixChessState, SixChessMove>],
};
