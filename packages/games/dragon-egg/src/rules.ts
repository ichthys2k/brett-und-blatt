/** Die Regeln sind der Regelkern aus `packages/abenteuer`; hier wird er nur an die Spielmodul-Schnittstelle angepasst. */
import {
  applyMove as applyEncounterMove,
  createEncounter,
  legalMoves as encounterMoves,
  playerView as encounterView,
  sampleHidden as sampleEncounter,
  type EncounterState,
  type EncounterView,
  type Move,
} from '@brett-und-blatt/abenteuer';
import { type Actor, type Rng, type MoveResult, type Result, type SeatId } from '@brett-und-blatt/engine';

export type DragonEggState = EncounterState;
export type DragonEggView = EncounterView;
export type DragonEggMove = Move;

export function setup(seats: number, _options: unknown, seed: string): DragonEggState {
  return createEncounter({ players: Array.from({ length: seats }, () => ({ hero: 'bear' as const })) }, seed).state;
}

/** Alle, die noch mitmachen und nicht fertig sind, sind gleichzeitig am Zug. */
export function currentPlayers(state: DragonEggState): Actor[] {
  if (state.outcome) return [];
  return state.players.flatMap((p, seat) => (p.out || p.ready ? [] : [seat]));
}

export function legalMoves(state: DragonEggState, actor: Actor): DragonEggMove[] {
  return actor === 'system' ? [] : encounterMoves(state, actor);
}

export function applyMove(state: DragonEggState, actor: Actor, move: DragonEggMove): MoveResult<DragonEggState> {
  if (actor === 'system') throw new Error('Es gibt keine Systemzüge.');
  return applyEncounterMove(state, actor, move);
}

export function playerView(state: DragonEggState, seat: SeatId | 'spectator'): DragonEggView {
  return encounterView(state, seat === 'spectator' ? -1 : seat);
}

export function result(state: DragonEggState): Result | null {
  if (state.outcome === 'won') return { kind: 'win', winners: state.players.map((_, seat) => seat) };
  return state.outcome === 'lost' ? { kind: 'loss' } : null;
}

/** Füllt die Nachziehstapel passend zur Deckliste in der Sicht; nur die Reihenfolge wird gemischt. */
export function sampleHidden(view: DragonEggView, _seat: SeatId, rng: Rng): DragonEggState {
  return sampleEncounter(view, rng);
}
