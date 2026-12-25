import { generalBots, learnOptionSpec, RECHARGE_MIN_ITEMS, type GameModule, type OptionSpec } from '@brett-und-blatt/engine';
import { kraemerBot } from './bots';
import { meta } from './meta';
import { applyMove, currentPlayers, eventView, isLegal, legalMoves, playerView, result, sampleHidden, setup, timeoutMove, worth, type MarketMove, type MarketState, type MarketView } from './rules';
import { describeMove } from './describe';

export * from './rules';
export { kraemerBot } from './bots';
export { meta } from './meta';

const options: OptionSpec[] = [
  // Unsichtbar: Partien, die vorher begonnen wurden, lassen den Zug wie bisher beim ausgeschiedenen Platz (siehe `savedOptions`).
  {
    id: 'goneTurn',
    label: 'Zug nach dem Ausscheiden',
    hidden: true,
    once: true,
    choices: [
      { value: 'skip', label: 'geht weiter' },
      { value: 'keep', label: 'bleibt' },
    ],
    default: 'skip',
  },
  {
    id: 'years',
    label: 'Spieldauer',
    description: 'Ein Jahr hat vier Jahreszeiten mit je zwei Runden.',
    choices: [
      { value: 'auto', label: 'Passend (3 Jahre, ab 5 Spielern 2)' },
      { value: '2', label: '2 Jahre' },
      { value: '3', label: '3 Jahre' },
      { value: '4', label: '4 Jahre' },
    ],
    default: 'auto',
  },
  {
    id: 'start',
    label: 'Startkapital',
    description: 'Spätere Plätze bekommen je 1 Mutschel mehr als Ausgleich.',
    choices: [
      { value: '30', label: '30 Mutscheln' },
      { value: '40', label: '40 Mutscheln' },
      { value: '50', label: '50 Mutscheln' },
    ],
    default: '40',
  },
  {
    id: 'news',
    label: 'Hofnachrichten',
    description: 'Je Jahreszeit gilt eine verdeckt gezogene Nachricht für alle.',
    choices: [
      { value: 'on', label: 'An' },
      { value: 'off', label: 'Aus' },
    ],
    default: 'on',
  },
  {
    id: 'partnership',
    label: 'Zunftpartnerschaft',
    choices: [
      { value: 'on', label: 'An' },
      { value: 'off', label: 'Aus' },
    ],
    default: 'on',
  },
  {
    id: 'trade',
    label: 'Handel',
    description: 'Ohne Handel ist das Spiel für jüngere Kinder einfacher.',
    choices: [
      { value: 'on', label: 'An' },
      { value: 'off', label: 'Aus' },
    ],
    default: 'on',
  },
  {
    id: 'auction',
    label: 'Versteigerung',
    choices: [
      { value: 'open', label: 'Reihum in Schritten von 1 Mutschel' },
      { value: 'sealed', label: 'Verdecktes Einmalgebot' },
    ],
    default: 'open',
  },
  {
    id: 'aufgaben',
    label: 'Aufgaben für Mutscheln',
    description: 'Wer am Zug ist, darf bis zu zwei Aufgaben lösen: leicht bringt 1 Mutschel, knifflig oder gezeichnet 2. Wähle dazu ein Thema bei „Eigener Lernstoff“, sonst bleibt alles wie immer. Am besten ohne Zugzeit.',
    choices: [
      { value: 'aus', label: 'Aus' },
      { value: 'an', label: 'An' },
    ],
    default: 'aus',
  },
  // `customUi`: So zeigt auch die Online-Lobby die Stoffauswahl.
  { ...learnOptionSpec(['choice'], RECHARGE_MIN_ITEMS), id: 'stoff', when: { aufgaben: ['an'] }, customUi: true },
];

export const gameModule: GameModule<MarketState, MarketMove, MarketView> = {
  info: meta,
  options,
  savedOptions: { goneTurn: 'keep' },
  timePresets: {
    relaxed: { kind: 'none' },
    normal: { kind: 'perMove', moveMs: 30_000 },
    fast: { kind: 'perMove', moveMs: 15_000 },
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
  timeoutMove,
  eventView,
  resignMove: (state, seat) => (state.phase === 'finished' || state.players[seat]!.gone ? null : { type: 'resign', seat }),
  evaluate: (state, seat) => {
    const others = state.players.flatMap((_, i) => (i === seat ? [] : [worth(state, i)]));
    return worth(state, seat) - Math.max(...others);
  },
  bots: [kraemerBot, ...generalBots<MarketState, MarketMove, MarketView>()],
};
