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
import {
  applyCharge, buildRecharge, chargeMoves, chargeView, isChargeLegal, isChargeMove, newChargeRound, sampleCharge,
  type Actor, type ChargeMove, type MoveResult, type Options, type RechargePart, type RechargeView, type Result, type Rng, type SeatId,
} from '@brett-und-blatt/engine';

/** Zwei Wege: der Lauf zum Drachenei oder der Turm der Eule (Mathe). */
export type DragonEggRun = RunState & { learn?: RechargePart };
export type DragonEggRunView = RunView & { charge?: RechargeView };
export type DragonEggState = DragonEggRun | TowerState;
export type DragonEggView = DragonEggRunView | TowerView;
export type DragonEggMove = RunMove | TowerMove | ChargeMove;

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
  const resumed = resumedRun(options.resume, seats);
  const run: DragonEggRun = resumed ?? createRun({ players: Array.from({ length: seats }, () => ({})), week }, seed);
  // Ob ein Lauf durch Aufgaben lädt, steht beim Start fest; ein gespeicherter behält seine Regel.
  if (!resumed && options.tatendrang === 'aufgaben') run.recharge = true;
  if (run.recharge === undefined) return run;
  const learn = buildRecharge(options, 'stoff', seats, seed);
  // Ohne Stoff ruht die Regel: Der Tatendrang ist dann wie immer, beim nächsten Fortsetzen geht es wieder.
  run.recharge = !!learn;
  if (run.phase.kind === 'encounter') run.phase.encounter.recharge = run.recharge;
  return learn ? { ...run, learn } : run;
}

/** Darf dieser Platz gerade laden? Nur in einer Begegnung, solange er noch zieht. */
const charging = (state: DragonEggRun, actor: SeatId): boolean =>
  !!state.learn && state.phase.kind === 'encounter' && currentSeats(state).includes(actor);

/** Alle, die gerade etwas tun können, sind gleichzeitig am Zug. */
export function currentPlayers(state: DragonEggState): Actor[] {
  return isTower(state) ? towerCurrentSeats(state) : currentSeats(state);
}

export function legalMoves(state: DragonEggState, actor: Actor): DragonEggMove[] {
  if (actor === 'system') return [];
  if (isTower(state)) return towerLegalMoves(state, actor);
  const moves: DragonEggMove[] = runLegalMoves(state, actor);
  return charging(state, actor) ? [...moves, ...chargeMoves(state.learn!, actor)] : moves;
}

/** Im Turm ist jede getippte Antwort erlaubt, nicht nur der Platzhalter aus der Zugliste. */
export function isLegal(state: DragonEggState, actor: Actor, move: DragonEggMove): boolean {
  if (actor === 'system') return false;
  if (isTower(state)) return isTowerMoveLegal(state, actor, move as TowerMove);
  if (isChargeMove(move)) return charging(state, actor) && isChargeLegal(state.learn!, actor, move);
  return runLegalMoves(state, actor).some((open) => JSON.stringify(open) === JSON.stringify(move));
}

export function applyMove(state: DragonEggState, actor: Actor, move: DragonEggMove): MoveResult<DragonEggState> {
  if (actor === 'system') throw new Error('Es gibt keine Systemzüge.');
  if (isTower(state)) return towerApplyMove(state, actor, move as TowerMove);
  if (isChargeMove(move)) {
    if (!isLegal(state, actor, move)) throw new Error(`Platz ${actor}: unerlaubter Zug ${JSON.stringify(move)}.`);
    const next = structuredClone(state);
    const { gain } = applyCharge(next.learn!, actor, move);
    if (gain && next.phase.kind === 'encounter') next.phase.encounter.players[actor]!.energy += gain;
    return { state: next, events: [] };
  }
  const step = runApplyMove(state, actor, move as RunMove);
  const learn = (step.state as DragonEggRun).learn;
  if (learn && step.events.some((e) => e.type === 'round')) {
    const next = structuredClone(learn);
    newChargeRound(next);
    return { state: { ...step.state, learn: next } as DragonEggRun, events: step.events };
  }
  return step;
}

export function playerView(state: DragonEggState, seat: SeatId | 'spectator'): DragonEggView {
  const own = seat === 'spectator' ? -1 : seat;
  if (isTower(state)) return towerPlayerView(state, own);
  const { learn, ...run } = state;
  return learn ? { ...runPlayerView(run, own), charge: chargeView(learn) } : runPlayerView(run, own);
}

export function result(state: DragonEggState): Result | null {
  const outcome = isTower(state) ? state.outcome : runResult(state)?.outcome;
  if (!outcome) return null;
  return outcome === 'won' ? { kind: 'win', winners: state.players.map((_, seat) => seat) } : { kind: 'loss' };
}

/** Füllt die Nachziehstapel passend zur Sicht; nur Reihenfolge und Zufall sind neu. */
export function sampleHidden(view: DragonEggView, _seat: SeatId, rng: Rng): DragonEggState {
  if (isTower(view)) return sampleTowerHidden(view as TowerView, rng);
  const { charge, ...run } = view as DragonEggRunView;
  const state = sampleRunHidden(run, rng);
  return charge ? { ...state, learn: sampleCharge(charge, rng) } : state;
}

/** Läuft die Zugzeit ab, wird die harmloseste Wahl getroffen. */
export function timeoutMove(state: DragonEggState, actor: Actor): DragonEggMove {
  if (state.phase.kind === 'fight' || state.phase.kind === 'encounter') return { type: 'ready' };
  const moves = legalMoves(state, actor);
  if (isTower(state)) return moves.find((m) => m.type === 'skip') ?? moves[0]!;
  return state.phase.kind === 'map' ? moves[0]! : (moves.find((m) => m.type === 'skip' || m.type === 'leave' || m.type === 'rest') ?? moves[moves.length - 1]!);
}
