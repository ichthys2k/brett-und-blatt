/**
 * Die Regeln sind der Regelkern aus `packages/abenteuer` (ein ganzer Lauf); hier wird er nur an die
 * Spielmodul-Schnittstelle angepasst. Ein gespeicherter Lauf kommt über die verborgene Option `resume`.
 */
import {
  createRun,
  currentSeats,
  loadRun,
  runApplyMove,
  runLegalMoves,
  runPlayerView,
  runResult,
  sampleRunHidden,
  type RunMove,
  type RunState,
  type RunView,
} from '@brett-und-blatt/abenteuer';
import type { Actor, MoveResult, Options, Result, Rng, SeatId } from '@brett-und-blatt/engine';

export type DragonEggState = RunState;
export type DragonEggView = RunView;
export type DragonEggMove = RunMove;

/** Höchstlänge eines gespeicherten Laufs (Zeichen); der Pass-Block bleibt damit unter 64 KB. */
export const MAX_SAVE_LENGTH = 40_000;

/** Kalenderwoche als Wert der Option `week`; die Oberfläche setzt sie beim Start ein. */
export const WEEK_PATTERN = '\\d{4}-w\\d{2}';

/** Der Lauf hinter der Option `resume`, falls er gültig ist, noch läuft und zur Spielerzahl passt. */
export function resumedRun(value: string | undefined, seats?: number): RunState | null {
  if (!value || value.length > MAX_SAVE_LENGTH) return null;
  const loaded = loadRun(value);
  if (!loaded.ok || loaded.state.outcome) return null;
  return seats === undefined || loaded.state.players.length === seats ? loaded.state : null;
}

export function setup(seats: number, options: Options, seed: string): DragonEggState {
  const week = new RegExp(`^${WEEK_PATTERN}$`).test(options.week ?? '') ? options.week : undefined;
  return resumedRun(options.resume, seats) ?? createRun({ players: Array.from({ length: seats }, () => ({})), week }, seed);
}

/** Alle, die gerade etwas tun können, sind gleichzeitig am Zug. */
export function currentPlayers(state: DragonEggState): Actor[] {
  return currentSeats(state);
}

export function legalMoves(state: DragonEggState, actor: Actor): DragonEggMove[] {
  return actor === 'system' ? [] : runLegalMoves(state, actor);
}

export function applyMove(state: DragonEggState, actor: Actor, move: DragonEggMove): MoveResult<DragonEggState> {
  if (actor === 'system') throw new Error('Es gibt keine Systemzüge.');
  return runApplyMove(state, actor, move);
}

export function playerView(state: DragonEggState, seat: SeatId | 'spectator'): DragonEggView {
  return runPlayerView(state, seat === 'spectator' ? -1 : seat);
}

export function result(state: DragonEggState): Result | null {
  const end = runResult(state);
  if (!end) return null;
  return end.outcome === 'won' ? { kind: 'win', winners: state.players.map((_, seat) => seat) } : { kind: 'loss' };
}

/** Füllt die Nachziehstapel passend zur Sicht; nur Reihenfolge und Zufall sind neu. */
export function sampleHidden(view: DragonEggView, _seat: SeatId, rng: Rng): DragonEggState {
  return sampleRunHidden(view, rng);
}

/** Läuft die Zugzeit ab, wird die harmloseste Wahl getroffen. */
export function timeoutMove(state: DragonEggState, actor: Actor): DragonEggMove {
  if (state.phase.kind === 'encounter') return { type: 'ready' };
  const moves = legalMoves(state, actor);
  return state.phase.kind === 'map' ? moves[0]! : (moves.find((m) => m.type === 'skip' || m.type === 'leave' || m.type === 'rest') ?? moves[moves.length - 1]!);
}
