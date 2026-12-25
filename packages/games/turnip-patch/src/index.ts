import { generalBots, type GameModule, type OptionSpec } from '@brett-und-blatt/engine';
import { turnipBot } from './bots';
import { meta } from './meta';
import {
  applyMove,
  currentPlayers,
  legalMoves,
  playerView,
  result,
  sampleHidden,
  setup,
  timeoutMove,
  type TurnipMove,
  type TurnipState,
} from './rules';
import { describeMove } from './describe';

export * from './rules';
export * from './board';
export * from './bots';
export { meta } from './meta';

const options: OptionSpec[] = [
  {
    id: 'variant',
    label: 'Spielart',
    choices: [
      { value: 'turn', label: 'Drehrübe: Rübe drehen, Löcher gehen auf und zu (Original)' },
      { value: 'mole', label: 'Maulwurf: der nächste Erdhügel ist zu sehen (für die Kleinsten)' },
    ],
    default: 'turn',
  },
  {
    id: 'hares',
    label: 'Hasen je Spieler',
    choices: [
      { value: '4', label: '4 Hasen (lang)' },
      { value: '3', label: '3 Hasen (Standard)' },
      { value: '2', label: '2 Hasen' },
      { value: '1', label: '1 Hase (ganz kurz)' },
    ],
    default: '3',
  },
  {
    id: 'fallTurn',
    label: 'Wer ins Loch fällt …',
    choices: [
      { value: 'out', label: '… ist aus dem Spiel (Original)' },
      { value: 'start', label: '… muss zurück auf die Wiese (milder)' },
    ],
    default: 'out',
    when: { variant: ['turn'] },
  },
  {
    id: 'fall',
    label: 'Wer ins Loch fällt …',
    choices: [
      { value: 'fence', label: '… muss zurück zum letzten freien Zaunpfahl' },
      { value: 'start', label: '… muss zurück auf die Wiese (streng)' },
    ],
    default: 'fence',
    when: { variant: ['mole'] },
  },
  {
    id: 'goal',
    label: 'Gewonnen hat …',
    choices: [
      { value: 'first', label: 'wer zuerst einen Hasen an der Rübe hat' },
      { value: 'all', label: 'wer zuerst alle Hasen an der Rübe hat' },
    ],
    default: 'first',
  },
  // Unsichtbar: In vorher begonnenen Partien fällt ein Hase auch auf einen besetzten Zaunpfahl (siehe `savedOptions`).
  {
    id: 'fencePost',
    label: 'Besetzter Zaunpfahl',
    hidden: true,
    once: true,
    choices: [
      { value: 'free', label: 'weiter zum Pfahl davor' },
      { value: 'shared', label: 'teilen' },
    ],
    default: 'free',
  },
];

export const gameModule: GameModule<TurnipState, TurnipMove> = {
  info: meta,
  options,
  savedOptions: { fencePost: 'shared' },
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
  describeMove,
  publicMove: () => true,
  result,
  timeoutMove,
  sampleHidden,
  bots: [turnipBot, ...generalBots<TurnipState, TurnipMove, TurnipState>()],
};
