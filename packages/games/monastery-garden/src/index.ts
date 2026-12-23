import { generalBots, type GameModule, type OptionSpec } from '@brett-und-blatt/engine';
import { gardenBot } from './bots';
import { describeMove } from './describe';
import { meta } from './meta';
import { applyMove, currentPlayers, evaluate, legalMoves, playerView, result, sampleHidden, setup, timeoutMove, type GardenMove, type GardenState } from './rules';

export * from './rules';
export { gardenBot } from './bots';
export { describeMove } from './describe';
export { meta } from './meta';

const options: OptionSpec[] = [
  {
    id: 'orders',
    label: 'Klosteraufträge',
    choices: [
      { value: '2', label: '2 Aufträge' },
      { value: '3', label: '3 Aufträge (Standard)' },
      { value: '4', label: '4 Aufträge' },
    ],
    default: '3',
  },
  {
    id: 'helper',
    label: 'Gärtnerhilfe',
    description: 'Zeigt Saatzeiten und Nachbarregeln direkt am Feld und warnt vor kümmerlichen Pflanzen.',
    choices: [
      { value: 'on', label: 'an' },
      { value: 'off', label: 'aus' },
    ],
    default: 'on',
  },
  {
    id: 'short',
    label: 'Länge',
    choices: [
      { value: 'no', label: '6 Plättchen je Jahreszeit (etwa 15 Minuten)' },
      { value: 'yes', label: 'Kurz: 4 Plättchen je Jahreszeit (etwa 10 Minuten)' },
    ],
    default: 'no',
  },
];

export const gameModule: GameModule<GardenState, GardenMove> = {
  info: meta,
  options,
  timePresets: {
    relaxed: { kind: 'none' },
    normal: { kind: 'perMove', moveMs: 45_000 },
    fast: { kind: 'perMove', moveMs: 20_000 },
  },
  setup,
  currentPlayers,
  legalMoves,
  applyMove,
  playerView,
  result,
  dailyScore: (state, seat) => state.final?.[seat]?.total ?? null,
  describeMove,
  publicMove: () => true,
  evaluate,
  timeoutMove,
  sampleHidden,
  bots: [gardenBot, ...generalBots<GardenState, GardenMove, GardenState>()],
};
