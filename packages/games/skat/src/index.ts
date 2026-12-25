import { deckStyleOption, generalBots, sameValue, type Actor, type GameModule } from '@brett-und-blatt/engine';
import { skatBot, skatFigureBots } from './bots.js';
import { meta } from './meta.js';
import {
  applyMove,
  currentPlayers,
  legalMoves,
  playerView,
  result,
  sampleHidden,
  setup,
  type SkatDeclaration,
  type SkatGameType,
  type SkatMove,
  type SkatPhase,
  type SkatState,
} from './rules.js';

export type { SkatDeclaration, SkatGameType, SkatMove, SkatPhase, SkatState };
export { skatCardDescription } from './cardDescription.js';
export { SKAT_FIGURE_STYLES, biddingStrength, type SkatFigureStyle } from './bots.js';
export {
  ALL_BID_VALUES,
  SKAT_BASE_VALUES,
  SKAT_RANKS,
  calculateGameValue,
  countSpitzen,
  createSkatDeck,
  nextPossibleBid,
} from './rules.js';
import { describeMove } from './describe';
import { premoves } from './premoves';

export const gameModule: GameModule<SkatState, SkatMove> = {
  // Regelpakete (#2358): nur vorhandene Optionen, Standardwerte bleiben.
  rulePacks: {
    rules: ['rounds', 'countEyes'],
    packs: [
      { id: 'turnier', label: 'Turnier', options: { rounds: '36' } },
      { id: 'kuechentisch', label: 'Küchentisch', options: {} },
      { id: 'einsteiger', label: 'Einsteiger', options: { rounds: '6', countEyes: 'true' } },
    ],
  },
  info: meta,
  options: [
    {
      id: 'table',
      label: 'Tischgröße',
      choices: [
        { value: '3', label: '3 Spieler' },
        { value: '4', label: '4 Spieler (Geber setzt aus)' },
      ],
      default: '3',
    },
    {
      id: 'rounds',
      label: 'Spiele pro Serie',
      choices: [
        { value: '3', label: '3 Spiele' },
        { value: '6', label: '6 Spiele' },
        { value: '12', label: '12 Spiele' },
        { value: '24', label: '24 Spiele' },
        { value: '36', label: '36 Spiele (Turnier)' },
      ],
      default: '12',
    },
    deckStyleOption(),
    {
      id: 'countEyes',
      label: 'Lernhilfe: Augen mitzählen',
      choices: [
        { value: 'false', label: 'Aus (selbst mitzählen wie am Tisch)' },
        { value: 'true', label: 'An (Augenstände live einblenden)' },
      ],
      default: 'false',
    },
    // Unsichtbar: Partien, die vorher begonnen wurden, werten verlorene Spiele am Vierertisch wie damals (siehe `savedOptions`).
    { id: 'dealerShare', label: 'Punkte für den Geber', choices: [{ value: 'on', label: 'an' }, { value: 'off', label: 'aus' }], default: 'on', hidden: true, once: true },
  ],
  savedOptions: { dealerShare: 'off' },
  timePresets: {
    relaxed: { kind: 'none' },
    normal: { kind: 'perMove', moveMs: 20_000 },
    fast: { kind: 'perMove', moveMs: 10_000 },
  },
  setup,
  currentPlayers,
  legalMoves,
  isLegal(state: SkatState, actor: Actor, move: SkatMove): boolean {
    if (actor === 'system') return false;
    const player = Number(actor);
    if (move.type === 'discard') {
      if (state.phase !== 'discard' || player !== state.declarerSeat) return false;
      const hand = state.hands[player] || [];
      if (hand.length !== 12) return false;
      if (!Array.isArray(move.cards) || move.cards.length !== 2) return false;
      const [c1, c2] = move.cards;
      if (c1 === c2) return false;
      return hand.includes(c1) && hand.includes(c2);
    }
    return legalMoves(state, actor).some((m) => sameValue(m, move));
  },
  applyMove,
  playerView,
  result,
  sampleHidden,
  // Kurzer Text je Zug für fremde Clients und den Bildschirmleser (#335).
  describeMove,
  premoves,
  publicMove: (move) => move.type !== 'discard',
  bots: [skatBot, ...skatFigureBots, ...generalBots<SkatState, SkatMove, SkatState>()],
};
