import { learnOptionSpec, randomBot, type BotDefinition, type GameModule } from '@brett-und-blatt/engine';
import { LEARN_MIN } from './data';
import { tafelrundeBot } from './bots';
import { describeMove } from './describe';
import { meta } from './meta';
import { applyMove, currentPlayers, eventView, isLegal, legalMoves, rankedPlaces, resignMove, result, setup, systemDelayMs, systemTimerKey, timeoutMove, type TafelrundeMove, type TafelrundeState } from './rules';
import { playerView, sampleHidden, type TafelrundeView } from './view';

export * from './data';
export * from './sim';
export * from './rules';
export * from './view';
export { tafelrundeBot } from './bots';
export { describeMove, spotName } from './describe';
export { meta } from './meta';

export const gameModule: GameModule<TafelrundeState, TafelrundeMove, TafelrundeView> = {
  info: meta,
  options: [
    {
      id: 'planTime',
      label: 'Planungszeit',
      description: 'So lange dürfen alle kaufen und aufstellen. Sind alle früher fertig, geht es gleich weiter.',
      choices: [
        { value: 'none', label: 'ohne Uhr' },
        { value: '90', label: '90 Sekunden' },
        { value: '60', label: '60 Sekunden' },
        { value: '40', label: '40 Sekunden' },
      ],
      default: 'none',
    },
    {
      id: 'mode',
      label: 'Spieldauer',
      description: 'Kurzmodus: 20 statt 30 Figuren, weniger Mut, schnellere Stufen. Kurzpartien zählen nicht für die Rangliste.',
      choices: [
        { value: 'normal', label: 'normal, etwa 20 Minuten' },
        { value: 'short', label: 'Kurzmodus, etwa 10 Minuten' },
      ],
      default: 'normal',
    },
    learnOptionSpec(['choice'], LEARN_MIN),
    // Unsichtbar: halten Partien, die vor Karussell bzw. Verstärkungen begonnen wurden, ohne sie (siehe `savedOptions`).
    { id: 'augments', label: 'Verstärkungen', choices: [{ value: 'on', label: 'an' }, { value: 'off', label: 'aus' }], default: 'on', hidden: true, once: true },
    { id: 'carousel', label: 'Karussell', choices: [{ value: 'on', label: 'an' }, { value: 'off', label: 'aus' }], default: 'on', hidden: true, once: true },
  ],
  savedOptions: { carousel: 'off', augments: 'off' },
  // Die Planungszeit regelt die Option; eine Uhr je Zug passt nicht zu vielen kleinen Handlungen.
  timePresets: { relaxed: { kind: 'none' }, normal: { kind: 'none' }, fast: { kind: 'none' } },
  setup,
  currentPlayers,
  legalMoves,
  isLegal,
  applyMove,
  playerView,
  sampleHidden,
  result,
  resignMove,
  timeoutMove,
  systemDelayMs,
  systemTimerKey,
  publicSystemTimer: true,
  eventView,
  describeMove,
  rankedPlaces,
  // Kein allgemeiner Suchbot: Bei acht gleichzeitigen Plätzen und langen Partien findet er nichts.
  bots: [tafelrundeBot, randomBot as unknown as BotDefinition<TafelrundeState, TafelrundeMove, TafelrundeView>],
};
