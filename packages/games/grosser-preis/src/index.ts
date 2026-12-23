import type { GameModule, PrepareContext } from '@brett-und-blatt/engine';
import { prepare as prepareCatalog } from '@brett-und-blatt/game-knowledge-wheel';
import { prizeBot } from './bots';
import { meta } from './meta';
import { applyMove, currentPlayers, describeMove, isLegal, legalMoves, options, playerView, result, REVEAL_MS, sampleHidden, setup, type PrizeMove, type PrizeState } from './rules';

export { meta } from './meta';
export * from './actions';
export * from './boards';
export * from './media';
export * from './questions';
export * from './rules';
export { prizeBot } from './bots';

export const gameModule: GameModule<PrizeState, PrizeMove> = {
  info: meta,
  options,
  // Getippte Antworten an die Wand: nur mit Freigabe (Server, `packages/online/src/features.ts`).
  featureOptions: { freitext: 'grosser-preis-freitext' },
  timePresets: { relaxed: { kind: 'none' }, normal: { kind: 'none' }, fast: { kind: 'none' } },
  prepare: (context: PrepareContext) => prepareCatalog(context),
  setup,
  currentPlayers,
  legalMoves,
  isLegal,
  applyMove,
  systemDelayMs: (state) => {
    if (state.royale && state.phase === 'solution') return REVEAL_MS;
    return state.phase === 'collect' && currentPlayers(state).some((a) => typeof a === 'number' && a !== 0) ? state.ask!.ms : 0;
  },
  systemTimerKey: (state) => `${state.open?.column}:${state.open?.row}:${state.royale?.number}:${state.phase}`,
  publicSystemTimer: true,
  // Abwesende Leitung und Kinder vertritt kein Computer: Er sähe keine Lösung und würde blind werten oder antworten.
  waitsForHuman: () => true,
  // Sonst bräche „Aufgeben“ eines Kindes die Partie für alle ab.
  resignMove: () => null,
  playerView,
  sampleHidden,
  describeMove,
  result,
  bots: [prizeBot],
};
