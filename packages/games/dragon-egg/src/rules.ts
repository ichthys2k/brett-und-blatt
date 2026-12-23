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
  createTower,
  isTower,
  isTowerMoveLegal,
  sampleTowerHidden,
  towerApplyMove,
  towerCurrentSeats,
  towerLegalMoves,
  towerPlayerView,
  type RunMove,
  type RunState,
  type RunView,
  type TowerMove,
  type TowerState,
  type TowerView,
} from '@brett-und-blatt/abenteuer';
import type { Actor, MoveResult, Options, Result, Rng, SeatId } from '@brett-und-blatt/engine';

/** Zwei Wege: der Lauf zum Drachenei oder der Turm der Eule (Mathe). */
export type DragonEggState = RunState | TowerState;
export type DragonEggView = RunView | TowerView;
export type DragonEggMove = RunMove | TowerMove;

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
  if (options.path === 'tower') return createTower(seats, seed);
  const week = new RegExp(`^${WEEK_PATTERN}$`).test(options.week ?? '') ? options.week : undefined;
  return resumedRun(options.resume, seats) ?? createRun({ players: Array.from({ length: seats }, () => ({})), week }, seed);
}

/** Alle, die gerade etwas tun können, sind gleichzeitig am Zug. */
export function currentPlayers(state: DragonEggState): Actor[] {
  return isTower(state) ? towerCurrentSeats(state) : currentSeats(state);
}

export function legalMoves(state: DragonEggState, actor: Actor): DragonEggMove[] {
  if (actor === 'system') return [];
  return isTower(state) ? towerLegalMoves(state, actor) : runLegalMoves(state, actor);
}

/** Im Turm ist jede getippte Antwort erlaubt, nicht nur der Platzhalter aus der Zugliste. */
export function isLegal(state: DragonEggState, actor: Actor, move: DragonEggMove): boolean {
  if (actor === 'system') return false;
  if (isTower(state)) return isTowerMoveLegal(state, actor, move as TowerMove);
  return runLegalMoves(state, actor).some((open) => JSON.stringify(open) === JSON.stringify(move));
}

export function applyMove(state: DragonEggState, actor: Actor, move: DragonEggMove): MoveResult<DragonEggState> {
  if (actor === 'system') throw new Error('Es gibt keine Systemzüge.');
  return isTower(state) ? towerApplyMove(state, actor, move as TowerMove) : runApplyMove(state, actor, move as RunMove);
}

export function playerView(state: DragonEggState, seat: SeatId | 'spectator'): DragonEggView {
  const own = seat === 'spectator' ? -1 : seat;
  return isTower(state) ? towerPlayerView(state, own) : runPlayerView(state, own);
}

export function result(state: DragonEggState): Result | null {
  const outcome = isTower(state) ? state.outcome : runResult(state)?.outcome;
  if (!outcome) return null;
  return outcome === 'won' ? { kind: 'win', winners: state.players.map((_, seat) => seat) } : { kind: 'loss' };
}

/** Füllt die Nachziehstapel passend zur Sicht; nur Reihenfolge und Zufall sind neu. */
export function sampleHidden(view: DragonEggView, _seat: SeatId, rng: Rng): DragonEggState {
  return isTower(view) ? sampleTowerHidden(view as TowerView, rng) : sampleRunHidden(view, rng);
}

/** Läuft die Zugzeit ab, wird die harmloseste Wahl getroffen. */
export function timeoutMove(state: DragonEggState, actor: Actor): DragonEggMove {
  if (state.phase.kind === 'fight' || state.phase.kind === 'encounter') return { type: 'ready' };
  const moves = legalMoves(state, actor);
  if (isTower(state)) return moves.find((m) => m.type === 'skip') ?? moves[0]!;
  return state.phase.kind === 'map' ? moves[0]! : (moves.find((m) => m.type === 'skip' || m.type === 'leave' || m.type === 'rest') ?? moves[moves.length - 1]!);
}
