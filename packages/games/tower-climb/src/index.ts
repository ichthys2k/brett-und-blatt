import { answerModeOptions, type GameModule } from '@brett-und-blatt/engine';
import { towerBot } from './bots';
import { describeMove } from './describe';
import { meta } from './meta';
import {
  applyMove,
  currentPlayers,
  eventView,
  isLegal,
  learnOption,
  legalMoves,
  playerView,
  result,
  sampleHidden,
  setup,
  systemDelayMs,
  type TowerMove,
  type TowerState,
  towerLead,
  towerReview,
} from './rules';

export * from './rules';
export { towerBot } from './bots';
export { describeMove } from './describe';

export const gameModule: GameModule<TowerState, TowerMove> = {
  info: meta,
  options: [
    {
      id: 'mode',
      label: 'Spielart',
      choices: [
        { value: 'flood', label: '🌊 Hochwasser (alle zusammen)' },
        { value: 'climb', label: '🧗 Wettklettern (jeder für sich)' },
        { value: 'lake', label: 'Stausee (rette sich, wer kann)' },
      ],
      default: 'flood',
    },
    {
      id: 'topic',
      label: 'Kopfrechnen',
      description: 'Aufgaben ohne eigenen Lernstoff.',
      choices: [
        { value: 'plus20', label: 'Plus und Minus bis 20' },
        { value: 'plus100', label: 'Plus und Minus bis 100' },
        { value: 'times', label: 'Einmaleins und Teilen' },
        { value: 'mix', label: 'Alle vier Rechenarten (ab Klasse 4)' },
      ],
      default: 'plus100',
    },
    {
      id: 'tempo',
      label: 'Wasser',
      choices: [
        { value: 'slow', label: 'Steigt langsam' },
        { value: 'normal', label: 'Normal' },
        { value: 'fast', label: 'Steigt schnell' },
      ],
      default: 'normal',
      when: { mode: ['flood', 'lake'] },
    },
    {
      id: 'goal',
      label: 'Ziel',
      choices: [
        { value: '0', label: 'So hoch wie möglich' },
        { value: '15', label: '15 Stockwerke' },
        { value: '25', label: '25 Stockwerke' },
        { value: '40', label: '40 Stockwerke' },
      ],
      default: '0',
      when: { mode: ['flood'] },
    },
    {
      id: 'time',
      label: 'Zeit',
      choices: [
        { value: '3', label: '3 Minuten' },
        { value: '5', label: '5 Minuten' },
        { value: '8', label: '8 Minuten' },
      ],
      default: '5',
      when: { mode: ['climb'] },
    },
    {
      id: 'summit',
      label: 'Gipfel',
      choices: [
        { value: '30', label: '30 Stockwerke' },
        { value: '50', label: '50 Stockwerke' },
        { value: '80', label: '80 Stockwerke' },
      ],
      default: '50',
      when: { mode: ['climb'] },
    },
    {
      id: 'host',
      label: 'Platz 1',
      description: 'Die Spielleitung kann mitspielen oder nur leiten (Tafel, Wasser).',
      choices: [
        { value: 'plays', label: 'Spielt mit' },
        { value: 'leads', label: 'Leitet nur' },
      ],
      default: 'plays',
    },
    learnOption,
    ...answerModeOptions(),
    // Unsichtbar: Partien, die vor dem Startschuss in den Regeln begonnen wurden, laufen ohne ihn weiter (siehe `savedOptions`).
    { id: 'startGate', label: 'Startschuss', choices: [{ value: 'on', label: 'an' }, { value: 'off', label: 'aus' }], default: 'on', hidden: true, once: true },
  ],
  savedOptions: { startGate: 'off' },
  // Alle spielen gleichzeitig im eigenen Tempo; die Zeit läuft über den Takt der Spielleitung.
  timePresets: {
    relaxed: { kind: 'none' },
    normal: { kind: 'none' },
    fast: { kind: 'none' },
  },
  setup,
  currentPlayers,
  legalMoves,
  isLegal,
  applyMove,
  systemDelayMs,
  playerView,
  sampleHidden,
  describeMove,
  lead: towerLead,
  review: towerReview,
  redactMove: (move) => (move.type === 'typed' ? { type: 'typed', text: '?' } : move),
  eventView,
  result,
  bots: [towerBot],
};
