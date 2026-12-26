import { Rng, type GameModule, type OptionSpec } from '@brett-und-blatt/engine';
import { unoBot } from './bots';
import { meta } from './meta';
import { applyMove, currentPlayers, defaultOptions, isLegal, legalMoves, mathCardLabel, offTurnMoves, playerView, result, sampleHidden, setup, UNO_MATH_POOL } from './rules';
import type { UnoMove, UnoOptions, UnoState } from './types';
import { describeMove } from './describe';

export { mathCardLabel, UNO_MATH_POOL };
export { unoCardDescription } from './cardDescription';

/** Optionswert „Nach Variante“: Die Spielvariante bestimmt den Standard (Keine Gnade stapelt aufsteigend und tauscht mit 7-0). */
const VARIANT_DEFAULT = 'variant';

function fromVariant(value: unknown): unknown {
  return value === undefined || value === VARIANT_DEFAULT ? undefined : value;
}

export const options: OptionSpec[] = [
  {
    id: 'variant',
    label: 'Spielvariante',
    description: 'Wähle das Regelwerk und den Kartensatz.',
    choices: [
      { value: 'classic', label: 'Klassisch' },
      { value: 'no-mercy', label: 'Keine Gnade (No Mercy)' },
      { value: 'flip', label: 'Wenden (Flip)' },
      { value: 'all-wild', label: 'Nur Joker (All Wild)' },
      { value: 'attack', label: 'Werfer (Kartenkanone)' },
      { value: 'spin', label: 'Glücksrad (Spin)' },
      { value: 'junior', label: 'Junior (Tiere)' },
    ],
    default: defaultOptions.variant,
  },
  {
    id: 'stacking',
    label: 'Strafkarten stapeln',
    description: 'Dürfen Ziehkarten (+2, +4) aufeinander gelegt und kumuliert werden?',
    choices: [
      { value: VARIANT_DEFAULT, label: 'Nach Variante (Keine Gnade: aufsteigend, sonst gleiche)' },
      { value: 'same', label: 'Gleiche (+2 auf +2)' },
      { value: 'progressive', label: 'Aufsteigend (+4 auf +2)' },
      { value: 'off', label: 'Aus' },
    ],
    default: VARIANT_DEFAULT,
  },
  {
    id: 'sevenZero',
    label: '7-0 Tauschregel',
    description: '7 tauscht die Hand mit einem Wunschspieler; 0 lässt alle Hände wandern.',
    choices: [
      { value: VARIANT_DEFAULT, label: 'Nach Variante (bei Keine Gnade an, sonst aus)' },
      { value: 'off', label: 'Aus' },
      { value: 'on', label: 'An' },
    ],
    default: VARIANT_DEFAULT,
  },
  {
    id: 'jumpIn',
    label: 'Zwischenwerfen (Jump-in)',
    description: 'Wer eine exakt identische Karte hat, darf sie sofort außerhalb der Reihe ablegen.',
    choices: [
      { value: 'off', label: 'Aus' },
      { value: 'on', label: 'An' },
    ],
    default: defaultOptions.jumpIn,
  },
  {
    id: 'doublePlay',
    label: 'Zwei gleiche Karten auf einmal',
    description: 'Zwei exakt identische Karten (Farbe und Wert) dürfen zusammen gelegt werden, auch beim Zwischenwerfen. Die Wirkung zählt doppelt.',
    choices: [
      { value: 'off', label: 'Aus' },
      { value: 'on', label: 'An' },
    ],
    default: defaultOptions.doublePlay,
  },
  {
    id: 'drawRule',
    label: 'Nachziehen',
    description: 'Nur eine Karte ziehen oder so lange ziehen, bis eine passende kommt.',
    choices: [
      { value: VARIANT_DEFAULT, label: 'Nach Variante (Keine Gnade: bis passend, sonst 1 Karte)' },
      { value: 'one', label: '1 Karte ziehen' },
      { value: 'untilMatch', label: 'Ziehen bis passend' },
    ],
    default: VARIANT_DEFAULT,
  },
  {
    id: 'callUno',
    label: '„Eins!“ rufen',
    description: 'Wer die vorletzte Karte legt, muss aktiv „Eins!“ rufen, um Strafen zu vermeiden.',
    choices: [
      { value: 'on', label: 'An' },
      { value: 'off', label: 'Aus (automatisch)' },
    ],
    default: defaultOptions.callUno,
  },
  {
    id: 'mathLabels',
    label: 'Mathe-Karten',
    description: 'Zahlenkarten (0–9) zeigen Kopfrechenaufgaben, Potenzen und Brüche (Klasse 5/6) statt der Ziffer.',
    choices: [
      { value: 'off', label: 'Aus (Ziffern 0–9)' },
      { value: 'on', label: 'An (Kopfrechnen & Brüche)' },
    ],
    default: defaultOptions.mathLabels ?? 'off',
  },
  // Unsichtbar: Partien, die vorher begonnen wurden, behalten den Richtungswechsel bei zwei Verbliebenen von damals (siehe `savedOptions`).
  { id: 'twoLeft', label: 'Richtungswechsel bei zwei Verbliebenen', choices: [{ value: 'skip', label: 'wie Aussetzen' }, { value: 'turn', label: 'nur Richtung' }], default: 'skip', hidden: true, once: true },
];

export const gameModule: GameModule<UnoState, UnoMove> = {
  // Regelpakete (#2358): nur vorhandene Optionen, Standardwerte bleiben.
  rulePacks: {
    rules: ['stacking', 'sevenZero', 'jumpIn', 'doublePlay', 'drawRule', 'callUno'],
    badgesAlso: ['variant'],
    packs: [
      { id: 'turnier', label: 'Turnier', options: { stacking: 'off', sevenZero: 'off', drawRule: 'one' } },
      { id: 'kuechentisch', label: 'Küchentisch', options: { stacking: 'progressive', sevenZero: 'on', jumpIn: 'on', doublePlay: 'on', drawRule: 'untilMatch' } },
      { id: 'einsteiger', label: 'Einsteiger', options: { stacking: 'off', sevenZero: 'off', drawRule: 'one', callUno: 'off' } },
    ],
  },
  info: meta,
  options,
  savedOptions: { twoLeft: 'turn' },
  timePresets: {
    relaxed: { kind: 'perMove', moveMs: 60_000 },
    normal: { kind: 'perMove', moveMs: 25_000 },
    fast: { kind: 'perMove', moveMs: 12_000 },
  },
  setup(seats, opts, seed) {
    const rng = Rng.fromSeed(seed);
    const parsedOptions: Partial<UnoOptions> = {
      variant: (opts?.variant as UnoOptions['variant']) ?? defaultOptions.variant,
      // „Nach Variante“ (oder nichts) lässt `setup` den Standard der Variante wählen, etwa bei Keine Gnade.
      stacking: fromVariant(opts?.stacking) as UnoOptions['stacking'] | undefined,
      sevenZero: fromVariant(opts?.sevenZero) as UnoOptions['sevenZero'] | undefined,
      jumpIn: (opts?.jumpIn as UnoOptions['jumpIn']) ?? defaultOptions.jumpIn,
      doublePlay: (opts?.doublePlay as UnoOptions['doublePlay']) ?? defaultOptions.doublePlay,
      drawRule: fromVariant(opts?.drawRule) as UnoOptions['drawRule'] | undefined,
      callUno: (opts?.callUno as UnoOptions['callUno']) ?? defaultOptions.callUno,
      mathLabels: (opts?.mathLabels as UnoOptions['mathLabels']) ?? defaultOptions.mathLabels,
      ...(opts?.twoLeft !== 'turn' ? { twoLeft: 'skip' as const } : {}),
    };
    return setup(seats, rng, parsedOptions);
  },
  currentPlayers,
  offTurnMoves,
  legalMoves,
  isLegal,
  applyMove,
  playerView,
  sampleHidden,
  result,
  // Kurzer Text je Zug für fremde Clients und den Bildschirmleser (#335).
  describeMove,
  publicMove: () => true,
  bots: [unoBot],
};
