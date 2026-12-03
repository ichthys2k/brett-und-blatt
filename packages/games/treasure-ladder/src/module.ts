/*
 * Weiche zwischen dem Einzelspiel (`rules.ts`) und dem Spiel für viele (`group.ts`): Ein Stand mit Feld `mode` gehört zum
 * Gruppenspiel, alle älteren Spielstände (ohne `mode`) zum Einzelspiel und laufen unverändert weiter.
 */
import type { Actor, MoveResult, Options, Result, Rng, SeatId } from '@brett-und-blatt/engine';
import {
  groupApply,
  groupCurrentPlayers,
  groupIsLegal,
  groupLegalMoves,
  groupModeOf,
  groupResult,
  groupSample,
  groupSetup,
  groupTimeoutMove,
  groupView,
  type LadderGroupState,
  type LadderGroupView,
} from './group';
import * as solo from './rules';
import type { LadderMove, LadderState } from './rules';

/** Jeder Spielstand der Schatzleiter. */
export type LadderAny = LadderState | LadderGroupState;
/** Jede Sicht der Schatzleiter. */
export type LadderView = LadderState | LadderGroupView;

export function isGroup(state: LadderAny | LadderView): state is LadderGroupState {
  return 'mode' in state;
}

export function ladderSetup(seats: number, options: Options, seed: string): LadderAny {
  const mode = groupModeOf(seats, options);
  return mode ? groupSetup(seats, options, seed, mode) : solo.setup(seats, options, seed);
}

export function ladderCurrentPlayers(state: LadderAny): Actor[] {
  return isGroup(state) ? groupCurrentPlayers(state) : solo.currentPlayers(state);
}

export function ladderLegalMoves(state: LadderAny | LadderView, actor: Actor): LadderMove[] {
  return isGroup(state) ? groupLegalMoves(state, actor) : solo.legalMoves(state, actor);
}

export function ladderIsLegal(state: LadderAny | LadderView, actor: Actor, move: LadderMove): boolean {
  return isGroup(state) ? groupIsLegal(state, actor, move) : solo.isLegal(state, actor, move);
}

export function ladderApplyMove(state: LadderAny, actor: Actor, move: LadderMove): MoveResult<LadderAny> {
  return isGroup(state) ? groupApply(state, actor, move) : solo.applyMove(state, actor, move);
}

export function ladderPlayerView(state: LadderAny, viewer: SeatId | 'spectator'): LadderView {
  return isGroup(state) ? groupView(state, viewer) : solo.playerView(state, viewer);
}

export function ladderSampleHidden(view: LadderView, seat: SeatId, rng: Rng): LadderAny {
  return isGroup(view) ? groupSample(view as LadderGroupView, seat, rng) : solo.sampleHidden(view, seat, rng);
}

export function ladderTimeoutMove(state: LadderAny, seat: SeatId): LadderMove {
  return isGroup(state) ? groupTimeoutMove(state, seat) : solo.timeoutMove(state, seat);
}

export function ladderResult(state: LadderAny): Result | null {
  return isGroup(state) ? groupResult(state) : solo.result(state);
}
