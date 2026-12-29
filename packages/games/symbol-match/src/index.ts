import { countingIn, startCountdownOption, type GameModule } from '@brett-und-blatt/engine';
import { symbolMatchBot } from './bots';
import { SYMBOL_SETS } from './deck';
import { meta } from './meta';
import { MODES, ROUNDS, applyMove, learnOption, learningReport, currentPlayers, isLegal, legalMoves, playerView, result, sampleHidden, setup, systemDelayMs, systemTimerKey, type SymbolMatchMove, type SymbolMatchState, type SymbolMatchView } from './rules';
import { describeMove } from './describe';

export type { LearnDeck, LearnedEntry, SymbolMatchMove, SymbolMatchState, SymbolMatchView } from './rules';
export { learningReport } from './rules';

export const gameModule: GameModule<SymbolMatchState, SymbolMatchMove, SymbolMatchView> = {
  info: meta,
  options: [
    {
      id: 'mode',
      label: 'Spielart',
      description: 'Allein gibt es Turmbau und Zeit-Duell.',
      choices: MODES,
      default: 'tower',
    },
    {
      id: 'rounds',
      label: 'Runden',
      description: 'Wie viele Runden gespielt werden.',
      when: { mode: ['hotPotato'] },
      choices: ROUNDS.map((r) => ({ value: String(r), label: `${r} Runden` })),
      default: '5',
    },
    {
      id: 'order',
      label: 'Kartengröße',
      description: 'Mehr Symbole je Karte machen das Suchen schwerer. Mit eigenem Lernstoff gilt die größte Karte, für die die Paare reichen.',
      choices: [
        { value: '3', label: 'Klein: 4 Symbole, 13 Karten' },
        { value: '5', label: 'Mittel: 6 Symbole, 31 Karten' },
        { value: '7', label: 'Groß: 8 Symbole, 57 Karten' },
      ],
      default: '5',
    },
    { id: 'symbols', label: 'Symbole', choices: SYMBOL_SETS, default: 'emoji' },
    {
      id: 'calm',
      label: 'Ruhige Karten',
      description: 'Alle Symbole gleich groß und gerade – leichter für jüngere Kinder.',
      choices: [
        { value: 'off', label: 'Aus' },
        { value: 'on', label: 'An' },
      ],
      default: 'off',
    },
    learnOption,
    startCountdownOption,
  ],
  // Echtzeit: Die Uhr misst nur, wie lange jemand gar nichts tut – dann hilft der Bot aus.
  timePresets: {
    relaxed: { kind: 'none' },
    normal: { kind: 'perMove', moveMs: 60_000 },
    fast: { kind: 'perMove', moveMs: 30_000 },
  },
  savedOptions: { countdown: 'off' },
  setup,
  currentPlayers,
  systemDelayMs,
  systemTimerKey,
  systemKeepsPace: countingIn,
  legalMoves,
  redactMove: (move) => (move.type === 'claim' ? { ...move, symbol: -1 } : move),
  isLegal,
  applyMove,
  playerView,
  describeMove,
  result,
  sampleHidden,
  bots: [symbolMatchBot],
};
