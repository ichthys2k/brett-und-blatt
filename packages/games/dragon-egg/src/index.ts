import { describeRunMove } from '@brett-und-blatt/abenteuer';
import type { GameModule } from '@brett-und-blatt/engine';
import { dragonEggBot } from './bots';
import { meta } from './meta';
import {
  applyMove, currentPlayers, legalMoves, MAX_SAVE_LENGTH, playerView, result, resumedRun, sampleHidden, setup, timeoutMove, WEEK_PATTERN,
  type DragonEggMove, type DragonEggState, type DragonEggView,
} from './rules';

export type { DragonEggMove, DragonEggState, DragonEggView } from './rules';

export const gameModule: GameModule<DragonEggState, DragonEggMove, DragonEggView> = {
  info: meta,
  options: [
    {
      id: 'resume',
      label: 'Gespeicherter Lauf',
      choices: [
        { value: '', label: 'Fortsetzen, falls möglich' },
        { value: 'new', label: 'Neuer Lauf' },
      ],
      default: '',
      // Die Oberfläche setzt den gespeicherten Lauf ein; er gilt nur für diesen Start, nicht für Neustart und Revanche.
      hidden: true,
      once: true,
      pattern: '\\{[\\s\\S]*\\}',
      maxLength: MAX_SAVE_LENGTH,
      validate: (value) => resumedRun(value) !== null,
    },
    {
      id: 'week',
      label: 'Weg',
      choices: [
        { value: '', label: 'Eigener Weg' },
        { value: 'now', label: 'Wochenweg' },
      ],
      default: '',
      // Nur auf diesem Gerät: Die Oberfläche ersetzt `now` beim Start durch die laufende Kalenderwoche.
      hidden: true,
      pattern: WEEK_PATTERN,
    },
  ],
  timePresets: {
    relaxed: { kind: 'none' },
    normal: { kind: 'perMove', moveMs: 90_000 },
    fast: { kind: 'perMove', moveMs: 45_000 },
  },
  setup,
  currentPlayers,
  legalMoves,
  applyMove,
  playerView,
  result,
  describeMove: (view, move) => describeRunMove(view, view.seat, move),
  sampleHidden,
  timeoutMove,
  bots: [dragonEggBot],
};
