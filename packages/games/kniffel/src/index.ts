import { generalBots, learnOptionSpec, RECHARGE_MIN_ITEMS, type GameModule } from '@brett-und-blatt/engine';
import { kniffelBot } from './bots';
import { meta } from './meta';
import { applyMove, calculateScore, currentPlayers, evaluate, isLegal, legalMoves, playerView, result, sampleHidden, setup, type KniffelMove, type KniffelState, type KniffelView } from './rules';
import { describeMove } from './describe';

export type { KniffelMove, KniffelState, KniffelView, Category, UpperCategory, LowerCategory } from './rules';
export { calculateScore };

export const gameModule: GameModule<KniffelState, KniffelMove, KniffelView> = {
  info: meta,
  options: [
    {
      id: 'aufgaben',
      label: 'Aufgaben für einen Wurf',
      description: 'Wer am Zug ist und eine Aufgabe richtig löst, darf einmal zusätzlich würfeln. Wähle dazu ein Thema bei „Eigener Lernstoff“, sonst bleibt alles wie immer. Am besten ohne Zugzeit.',
      choices: [
        { value: 'aus', label: 'Aus' },
        { value: 'an', label: 'An' },
      ],
      default: 'aus',
    },
    // `customUi`: So zeigt auch die Online-Lobby die Stoffauswahl.
    { ...learnOptionSpec(['choice'], RECHARGE_MIN_ITEMS), id: 'stoff', when: { aufgaben: ['an'] }, customUi: true },
  ],
  timePresets: {
    relaxed: { kind: 'none' },
    normal: { kind: 'perMove', moveMs: 60_000 },
    fast: { kind: 'perMove', moveMs: 30_000 },
  },
  setup,
  currentPlayers,
  legalMoves,
  isLegal,
  applyMove,
  playerView,
  describeMove,
  sampleHidden,
  result,
  evaluate,
  bots: [kniffelBot, ...generalBots<KniffelState, KniffelMove, KniffelView>()],
};
