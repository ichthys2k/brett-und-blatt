import type { GameModule } from '@brett-und-blatt/engine';
import { wolvesSheepBot } from './bots';
import { meta } from './meta';
import {
  applyMove,
  currentPlayers,
  isLegal,
  legalMoves,
  playerView,
  resignMove,
  result,
  sampleHidden,
  setup,
  systemDelayMs,
  timeoutMove,
  type WolvesSheepMove,
  type WolvesSheepState,
} from './rules';
import { describeMove } from './describe';

export type { Departure, DepartureCause, ElectionRecord, Examination, PendingAction, Phase, Role, RolesInPlay, VoteRecord, WolvesSheepMove, WolvesSheepState } from './rules';
export { buildDeck, livingSeats, nightTargets, partnerOf, speakerOf, wolfCount } from './rules';

export const gameModule: GameModule<WolvesSheepState, WolvesSheepMove> = {
  info: meta,
  options: [
    {
      id: 'shepherd',
      label: 'Hirte',
      description: 'Sieht das Opfer der Nacht, kann einmal retten und einmal jemanden ausweisen.',
      choices: [
        { value: 'off', label: 'aus' },
        { value: 'on', label: 'an' },
      ],
      default: 'off',
    },
    {
      id: 'hound',
      label: 'Hütehund',
      description: 'Nimmt beim Ausscheiden noch jemanden mit.',
      choices: [
        { value: 'off', label: 'aus' },
        { value: 'on', label: 'an' },
      ],
      default: 'off',
    },
    {
      id: 'binder',
      label: 'Bandstifter',
      description: 'Verbindet in der ersten Nacht zwei Personen, die nur zusammen bleiben.',
      choices: [
        { value: 'off', label: 'aus' },
        { value: 'on', label: 'an' },
      ],
      default: 'off',
    },
    {
      id: 'lamb',
      label: 'Neugieriges Lamm',
      description: 'Darf nachts bei den Wölfen linsen und kann dabei erwischt werden.',
      choices: [
        { value: 'off', label: 'aus' },
        { value: 'on', label: 'an' },
      ],
      default: 'off',
    },
    {
      id: 'stray',
      label: 'Zugelaufenes Schaf',
      description: 'Darf zu Beginn gegen eine der zwei übrigen Karten tauschen.',
      choices: [
        { value: 'off', label: 'aus' },
        { value: 'on', label: 'an' },
      ],
      default: 'off',
    },
    {
      id: 'leader',
      label: 'Leithammel',
      description: 'Wird am ersten Morgen gewählt. Die Stimme zählt doppelt.',
      choices: [
        { value: 'off', label: 'aus' },
        { value: 'on', label: 'an' },
      ],
      default: 'off',
    },
    {
      id: 'ghosts',
      label: 'Geistertipps',
      description: 'Wer ausgeschieden ist, tippt nachts, wer ein Wolf ist. Der Tipp ändert nichts und wird erst am Ende gezeigt. Aus: Ausgeschiedene sehen alle Rollen.',
      choices: [
        { value: 'on', label: 'an' },
        { value: 'off', label: 'aus' },
      ],
      default: 'off',
    },
    {
      id: 'narrator',
      label: 'Erzähler',
      description: 'Ab 9 Plätzen: Platz 1 leitet wie im Original, spielt nicht mit und sieht alle Rollen. Sonst erzählt die App.',
      choices: [
        { value: 'off', label: 'die App' },
        { value: 'on', label: 'ein Mensch (Platz 1)' },
      ],
      default: 'off',
    },
    {
      id: 'debate',
      label: 'Beratung',
      description: '„Bis zum Knopf“: Der Leithammel oder die erste Person im Kreis eröffnet den Herdenrat, wenn alle so weit sind.',
      choices: [
        { value: '120', label: '2 Minuten' },
        { value: '180', label: '3 Minuten' },
        { value: '300', label: '5 Minuten' },
        { value: '0', label: 'bis zum Knopf' },
      ],
      default: '180',
    },
    // Unsichtbar: Partien, die vorher begonnen wurden, lassen nach einer verfallenen Wahl wie bisher nur die Wölfe neu bestätigen (siehe `savedOptions`).
    { id: 'reconfirm', label: 'Neu bestätigen', choices: [{ value: 'all', label: 'alle' }, { value: 'wolves', label: 'nur die Wölfe' }], default: 'all', hidden: true, once: true },
    // Unsichtbar: Partien, die vorher begonnen wurden, lassen das zugelaufene Schaf nach dem Tausch nicht mehr verbinden (siehe `savedOptions`).
    { id: 'strayBind', label: 'Verbinden nach dem Tausch', choices: [{ value: 'on', label: 'ja' }, { value: 'off', label: 'nein' }], default: 'on', hidden: true, once: true },
  ],
  timePresets: {
    relaxed: { kind: 'none' },
    normal: { kind: 'perMove', moveMs: 60_000 },
    fast: { kind: 'perMove', moveMs: 30_000 },
  },
  // Partien von vor den Geistertipps laufen ohne sie weiter.
  savedOptions: { ghosts: 'off', reconfirm: 'wolves', strayBind: 'off' },
  setup,
  currentPlayers,
  legalMoves,
  isLegal,
  applyMove,
  playerView,
  describeMove,
  result,
  resignMove,
  systemDelayMs,
  // Ein Geistertipp stellt keine Uhr.
  keepsClock: (move) => move.type === 'ghost',
  timeoutMove,
  sampleHidden,
  bots: [wolvesSheepBot],
};
