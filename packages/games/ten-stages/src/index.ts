import type { GameModule } from '@brett-und-blatt/engine';
import { tenStagesBot } from './bots';
import { describeMove } from './describe';
import { LADDER_CHOICES } from './ladders';
import { meta } from './meta';
import { applyMove, currentPlayers, eventView, isLegal, legalMoves, playerView, result, sampleHidden, setup, timeoutMove, type TenStagesMove, type TenStagesState, type TenStagesView } from './rules';

export type { TenStagesMove, TenStagesState, TenStagesView } from './rules';

export const gameModule: GameModule<TenStagesState, TenStagesMove, TenStagesView> = {
  info: meta,
  options: [
    {
      id: 'ladder',
      label: 'Leiter',
      description: 'Welche Stufen gespielt werden. Die Familienleiter steigt sanft an, „Klassische Zehn“ folgt der bekannten Phasenliste, die Zufallsleiter mischt jede Partie neu.',
      choices: LADDER_CHOICES,
      default: 'family',
    },
    {
      id: 'order',
      label: 'Reihenfolge',
      description: 'Wahlstufe: Nach dem Austeilen wählt jeder eine Stufe, die er noch nicht geschafft hat.',
      choices: [
        { value: 'fixed', label: 'Der Reihe nach' },
        { value: 'choose', label: 'Wahlstufe' },
      ],
      default: 'fixed',
    },
    {
      id: 'length',
      label: 'Spieldauer',
      description: 'Feste Hände: Es gibt genau so viele Hände wie Stufen, jeder rückt jede Hand weiter. Es gewinnt, wer die meisten Stufen geschafft hat.',
      choices: [
        { value: 'finish', label: 'Bis jemand oben ist' },
        { value: 'hands', label: 'Feste Zahl von Händen' },
      ],
      default: 'finish',
      when: { order: ['fixed'] },
    },
    {
      id: 'skipTarget',
      label: 'Aussetzen',
      choices: [
        { value: 'choose', label: 'Ziel frei wählen' },
        { value: 'next', label: 'Trifft den Nächsten' },
      ],
      default: 'choose',
    },
    {
      id: 'saveSlot',
      label: 'Merkplatz',
      description: 'Einmal je Hand darfst du eine Karte zur Seite legen statt abzuwerfen und sie später statt zu ziehen zurückholen. Sie zählt am Ende mit.',
      choices: [
        { value: 'off', label: 'Aus' },
        { value: 'on', label: 'An' },
      ],
      default: 'off',
    },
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
  eventView,
  playerView,
  describeMove,
  publicMove: (move) => move.type !== 'save',
  result,
  sampleHidden,
  timeoutMove,
  bots: [tenStagesBot],
};
