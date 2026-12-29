import { countingIn, startCountdownOption, type GameModule } from '@brett-und-blatt/engine';
import { fruitBellBot } from './bots';
import { describeMove } from './describe';
import { meta } from './meta';
import {
  applyMove,
  currentPlayers,
  isLegal,
  legalMoves,
  playerView,
  result,
  sampleHidden,
  setup,
  systemDelayMs,
  systemTimerKey,
  type FruitBellMove,
  type FruitBellState,
  type FruitBellView,
} from './rules';

export type { FruitBellMove, FruitBellState, FruitBellView } from './rules';

export const gameModule: GameModule<FruitBellState, FruitBellMove, FruitBellView> = {
  info: meta,
  options: [
    {
      id: 'rule',
      label: 'Wann läuten?',
      choices: [
        { value: 'five', label: 'Genau fünf einer Sorte' },
        { value: 'sign', label: 'Marktschild: wechselnde Zielzahl' },
        { value: 'pair', label: 'Paarglocke: zwei gleiche Karten' },
      ],
      default: 'five',
    },
    {
      id: 'penalty',
      label: 'Falsch geläutet',
      choices: [
        { value: 'each', label: 'Jedem eine Karte geben' },
        { value: 'pot', label: 'Eine Karte in die Mitte' },
        { value: 'lock', label: 'Bis zur nächsten Karte aussetzen' },
      ],
      default: 'each',
    },
    {
      id: 'tempo',
      label: 'Tempo',
      description: 'Wie schnell die Karten aufgedeckt werden.',
      choices: [
        { value: 'relaxed', label: 'Gemütlich (2,5 s)' },
        { value: 'normal', label: 'Normal (1,6 s)' },
        { value: 'fast', label: 'Flott (1 s)' },
      ],
      default: 'normal',
    },
    {
      id: 'length',
      label: 'Spieldauer',
      choices: [
        { value: '100', label: '100 Karten aufdecken' },
        { value: '200', label: '200 Karten aufdecken' },
        { value: '0', label: 'Bis nur noch einer Karten hat' },
      ],
      default: '100',
    },
    startCountdownOption,
  ],
  // Die Karten kommen im Takt der Spielleitung – eine Uhr je Spieler gibt es nicht.
  timePresets: {
    relaxed: { kind: 'none' },
    normal: { kind: 'none' },
    fast: { kind: 'none' },
  },
  savedOptions: { countdown: 'off' },
  setup,
  currentPlayers,
  systemDelayMs,
  systemTimerKey,
  systemKeepsPace: countingIn,
  legalMoves,
  isLegal,
  applyMove,
  playerView,
  describeMove,
  result,
  sampleHidden,
  bots: [fruitBellBot],
};
