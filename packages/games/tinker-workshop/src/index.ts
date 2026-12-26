import type { GameModule } from '@brett-und-blatt/engine';
import { solutionBot } from './bots';
import { describeMove } from './describe';
import { meta } from './meta';
import { PUZZLES, puzzleNumber } from './puzzles';
import {
  applyMove, currentPlayers, dailyScore, legalMoves, result, setup, tryMove, type TinkerMove, type TinkerState,
} from './rules';

export { nextSolutionMove } from './bots';
export { bottleneckText, diagnose, findBottleneck, type Bottleneck, type BottleneckKind } from './bottleneck';
export { advancePlayback, createPlayback, currentCounts, wareDots, type Playback } from './playback';
export { cellName, describeMove } from './describe';
export { cellAt, HEIGHT, needOf, PUZZLES, puzzleNumber, puzzleOf, WIDTH, type Goal, type Puzzle } from './puzzles';
export { dragPath, extendPath, placeAt, planBelt, shortestPath, type BeltPlan } from './path';
export {
  createRunSite, MAX_BUILD_MOVES, MAX_MINUTES, simulate, solutionMarks, STREAK, tryMove, usedCells,
  type BuildMove, type MoveCell, type MoveRouter, type RunResult, type TinkerMove, type TinkerState,
} from './rules';

export const gameModule: GameModule<TinkerState, TinkerMove> = {
  info: meta,
  options: [
    {
      id: 'puzzle',
      label: 'Auftrag',
      choices: PUZZLES.map((p) => ({ value: p.id, label: `${puzzleNumber(p.id)} ${p.name}` })),
      default: PUZZLES[0]!.id,
    },
  ],
  // Ein Rätsel läuft nie gegen die Uhr.
  timePresets: { relaxed: { kind: 'none' }, normal: { kind: 'none' }, fast: { kind: 'none' } },
  setup: (_seats, options) => setup(options.puzzle ?? PUZZLES[0]!.id),
  currentPlayers,
  legalMoves,
  isLegal: (state, actor, move) => tryMove(state, actor, move) !== null,
  applyMove,
  playerView: (state) => state,
  result,
  dailyScore,
  timeoutMove: () => ({ type: 'finish' }),
  describeMove,
  bots: [solutionBot],
};
