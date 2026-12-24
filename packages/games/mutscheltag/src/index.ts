import { generalBots, learnOptionSpec, RECHARGE_MIN_ITEMS, type GameModule } from '@brett-und-blatt/engine';
import { mutschelBot } from './bots';
import { describeMove } from './describe';
import { meta } from './meta';
import { applyMove, currentPlayers, isLegal, legalMoves, playerView, result, sampleHidden, setup, type MutschelMove, type MutschelState, type MutschelView } from './rules';

export type { MutschelMove, MutschelState, MutschelView, Phase, RoundResult, RoundSummary, Variant, WatchmanScoring } from './rules';
export {
  LUISLE_TARGETS,
  RATIO_SCALE,
  VARIANTS,
  VARIANT_NAMES,
  canMakeSum,
  hasPair,
  houseNumber,
  isEntenschiss,
  paschValue,
  watchmanScore,
  watchmanText,
} from './rules';

export const gameModule: GameModule<MutschelState, MutschelMove, MutschelView> = {
  info: meta,
  options: [
    {
      id: 'variante',
      label: 'Spiel',
      choices: [
        { value: 'duck', label: 'Langer Entenschiss' },
        { value: 'luisle', label: "Nacket's Luisle" },
        { value: 'watchman', label: 'Der Wächter bläst vom Turm' },
        { value: 'pasch', label: 'Pasch' },
        { value: 'house', label: 'Kleine Hausnummer' },
      ],
      default: 'duck',
    },
    {
      id: 'rounds',
      label: 'Runden',
      description: 'Nach so vielen Runden gewinnt, wer die wenigsten Striche hat. Beim Luisle dauert jede Runde lang.',
      choices: ['1', '2', '3', '5', '7', '10'].map((value) => ({ value, label: value })),
      default: '5',
    },
    {
      id: 'waechter',
      label: 'Wertung des Wächters',
      choices: [
        { value: 'sum', label: 'Summe aller drei' },
        { value: 'product', label: 'Verdeckte Summe mal weggeblasener' },
        { value: 'ratio', label: 'Hoch mal hoch durch nieder' },
      ],
      default: 'sum',
      when: { variante: ['watchman'] },
    },
    {
      id: 'wuerfe',
      label: 'Würfe je Spieler',
      choices: [
        { value: '1', label: 'ein Wurf' },
        { value: '2', label: 'zwei Würfe' },
        { value: '3', label: 'drei Würfe' },
      ],
      default: '3',
      when: { variante: ['duck'] },
    },
    {
      id: 'paschArt',
      label: 'Pasch',
      choices: [
        { value: 'rounds', label: 'Dreimal werfen, Summe zählt' },
        { value: 'chain', label: 'Reihum bis 21' },
      ],
      default: 'rounds',
      when: { variante: ['pasch'] },
    },
    {
      id: 'hausWuerfe',
      label: 'Hausnummer werfen',
      choices: [
        { value: '1', label: 'einmal werfen' },
        { value: '3', label: 'dreimal, Würfel liegen lassen' },
      ],
      default: '1',
      when: { variante: ['house'] },
    },
    {
      id: 'aufgaben',
      label: 'Aufgaben für einen Wurf',
      description: 'Wer am Zug ist und vor dem Würfeln eine Aufgabe löst, bekommt einen Wurf dazu (nicht beim Wächter und nicht bei der Pasch-Kette). Wähle dazu ein Thema bei „Eigener Lernstoff“, sonst bleibt alles wie immer. Am besten ohne Zugzeit.',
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
    normal: { kind: 'perMove', moveMs: 30_000 },
    fast: { kind: 'perMove', moveMs: 12_000 },
  },
  setup,
  currentPlayers,
  legalMoves,
  isLegal,
  applyMove,
  playerView,
  describeMove,
  result,
  sampleHidden,
  bots: [mutschelBot, ...generalBots<MutschelState, MutschelMove, MutschelView>()],
};
