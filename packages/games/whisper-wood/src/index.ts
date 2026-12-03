import { generalBots, type GameModule, type OptionSpec } from '@brett-und-blatt/engine';
import { woodBot } from './bots';
import { describeMove } from './describe';
import { meta } from './meta';
import {
  applyMove,
  currentPlayers,
  eventView,
  learnOption,
  legalMoves,
  playerView,
  result,
  sampleHidden,
  setup,
  timeoutMove,
  type WoodMove,
  type WoodState,
} from './rules';

export * from './board';
export * from './bots';
export * from './rules';
export { describeMove, fieldName } from './describe';
export { meta } from './meta';

const options: OptionSpec[] = [
  {
    id: 'target',
    label: 'Karten zum Sieg',
    choices: [
      { value: '2', label: '2 Karten (kurz)' },
      { value: '3', label: '3 Karten (Standard)' },
      { value: '4', label: '4 Karten' },
      { value: '5', label: '5 Karten (lang)' },
    ],
    default: '3',
  },
  {
    id: 'memo',
    label: 'Merkzettel',
    description: 'Zeigt an jedem Baum, was du darunter gesehen hast – eine Hilfe für Kinder.',
    choices: [
      { value: 'off', label: 'Aus – alles im Kopf behalten' },
      { value: 'on', label: 'An – Gesehenes bleibt sichtbar' },
    ],
    default: 'off',
  },
  {
    id: 'peek',
    label: 'Blick unter den Baum',
    choices: [
      { value: '2', label: '2 Sekunden' },
      { value: '3', label: '3 Sekunden (Standard)' },
      { value: '5', label: '5 Sekunden' },
    ],
    default: '3',
  },
  {
    id: 'wind',
    label: 'Wirbelwind',
    description: 'Nach jeder gewonnenen Karte tauschen zwei zugedeckte Bäume sichtbar den Platz.',
    choices: [
      { value: 'on', label: 'An (Standard)' },
      { value: 'off', label: 'Aus' },
    ],
    default: 'on',
  },
  {
    id: 'wrong',
    label: 'Falscher Tipp im Schloss',
    choices: [
      { value: 'village', label: 'Zurück ins Dorf (Standard)' },
      { value: 'stay', label: 'Am Schlosstor bleiben (milder)' },
    ],
    default: 'village',
  },
  learnOption,
];

export const gameModule: GameModule<WoodState, WoodMove> = {
  info: meta,
  options,
  timePresets: {
    relaxed: { kind: 'none' },
    normal: { kind: 'perMove', moveMs: 30_000 },
    fast: { kind: 'perMove', moveMs: 12_000 },
  },
  setup,
  currentPlayers,
  legalMoves,
  applyMove,
  playerView,
  result,
  timeoutMove,
  sampleHidden,
  eventView,
  describeMove,
  bots: [woodBot, ...generalBots<WoodState, WoodMove, WoodState>()],
};
