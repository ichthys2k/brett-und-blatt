/**
 * Tischpartie: Gespielt wird am echten Tisch, hier wird nur das Ergebnis festgehalten. Ein Vorschlag (Sieger,
 * Unentschieden oder Münzwurf) gilt erst, wenn alle zugestimmt haben, die noch dabei sind. Den Sieg verschenken
 * darf jeder allein, denn damit schadet man nur sich selbst.
 */
import { Rng, hashSeed, type Actor, type GameEvent, type MoveResult, type Options, type Result, type SeatId } from '@brett-und-blatt/engine';
import { applyHelperMove, createHelpers, helperLegal, helperMoves, helperNeedsSystem, isHelperMove, type HelperMove, type HelperState } from '@brett-und-blatt/helfer';

export type Outcome = SeatId | 'draw' | 'coin';

export type TableMatchMove = { type: 'claim'; outcome: Outcome } | { type: 'agree' } | { type: 'reject' } | { type: 'give' } | HelperMove;

export interface TableMatchState {
  /** Je Platz: noch dabei (nicht „Sieg verschenkt“). */
  active: boolean[];
  /** Offener Vorschlag; `agreed` sind die Plätze, die ihm zugestimmt haben (der Vorschlagende gleich mit). */
  claim: { by: SeatId; outcome: Outcome; agreed: SeatId[] } | null;
  /** Zuletzt abgelehnt von diesem Platz (nur für die Anzeige). */
  rejectedBy: SeatId | null;
  /** Ergebnis, sobald es feststeht. */
  done: { winner: SeatId | null; coin: boolean; given: boolean } | null;
  /** Startwert für den Münzwurf; in Sichten geleert, damit niemand vorausschauen kann. */
  seed: string;
  /** Gewählte Helfer (`packages/helfer`); fehlt ohne Helfer und in älteren Spielständen. */
  helpers?: HelperState;
}

export function setup(seats: number, options: Options, seed: string): TableMatchState {
  const helpers = createHelpers(options, seats);
  return { active: Array<boolean>(seats).fill(true), claim: null, rejectedBy: null, done: null, seed, ...(helpers ? { helpers } : {}) };
}

export const activeSeats = (state: TableMatchState): SeatId[] => state.active.flatMap((on, seat) => (on ? [seat] : []));

export function currentPlayers(state: TableMatchState): Actor[] {
  if (state.done) return [];
  // Läuft die Sanduhr, wartet zusätzlich die Spielleitung auf ihr Ende.
  return helperNeedsSystem(state.helpers) ? [...activeSeats(state), 'system'] : activeSeats(state);
}

export function legalMoves(state: TableMatchState, actor: Actor): TableMatchMove[] {
  if (state.done) return [];
  if (actor === 'system') return helperNeedsSystem(state.helpers) ? [{ type: 'glassEnd' }] : [];
  if (!state.active[actor]) return [];
  const helpers = helperMoves(state.helpers, state.active.length);
  const give: TableMatchMove = { type: 'give' };
  const claim = state.claim;
  if (claim) return [...(claim.agreed.includes(actor) ? [] : [{ type: 'agree' } as const]), { type: 'reject' }, give, ...helpers];
  return [...activeSeats(state).map((seat): TableMatchMove => ({ type: 'claim', outcome: seat })), { type: 'claim', outcome: 'draw' }, { type: 'claim', outcome: 'coin' }, give, ...helpers];
}

function sameMove(a: TableMatchMove, b: TableMatchMove): boolean {
  if (a.type === 'glass') return b.type === 'glass' && a.action === b.action;
  if (a.type === 'life') return b.type === 'life' && a.seat === b.seat && a.by === b.by;
  return a.type === b.type && (a.type !== 'claim' || a.outcome === (b as { outcome: Outcome }).outcome);
}

/** Ist der Zug gerade erlaubt? Nötig, weil nicht jede Runde des Punktezettels in `legalMoves` steht. */
export function isLegal(state: TableMatchState, actor: Actor, move: TableMatchMove): boolean {
  if (move.type === 'round') return actor !== 'system' && !state.done && !!state.active[actor] && helperLegal(state.helpers, state.active.length, move);
  return legalMoves(state, actor).some((m) => sameMove(m, move));
}

/** Alle noch Dabeien haben zugestimmt: Vorschlag ausführen. */
function settle(state: TableMatchState, events: GameEvent[]): TableMatchState {
  const { claim } = state;
  const seats = activeSeats(state);
  if (!claim || !seats.every((seat) => claim.agreed.includes(seat))) return state;
  const coin = claim.outcome === 'coin';
  const winner = claim.outcome === 'coin' ? seats[new Rng(hashSeed(`${state.seed}/muenze`)).int(seats.length)]! : claim.outcome === 'draw' ? null : claim.outcome;
  if (coin) events.push({ type: 'coin', seat: winner });
  if (winner !== null) events.push({ type: 'win', seat: winner });
  return { ...state, claim: null, done: { winner, coin, given: false } };
}

export function applyMove(state: TableMatchState, actor: Actor, move: TableMatchMove): MoveResult<TableMatchState> {
  if (!isLegal(state, actor, move)) throw new Error('Das geht gerade nicht.');
  if (isHelperMove(move)) {
    const step = applyHelperMove(state.helpers!, move, state.seed, state.active);
    // Ein geänderter Zettel verwirft den offenen Vorschlag: Zugestimmt wurde dem alten Stand.
    const changed = move.type === 'round' || move.type === 'dropRound';
    return { state: { ...state, helpers: step.helpers, ...(changed ? { claim: null, rejectedBy: null } : {}) }, events: step.events };
  }
  // Alle übrigen Züge kommen von einem Platz.
  return seatMove(state, actor as SeatId, move);
}

function seatMove(state: TableMatchState, actor: SeatId, move: Exclude<TableMatchMove, HelperMove>): MoveResult<TableMatchState> {
  const events: GameEvent[] = [];
  if (move.type === 'claim') {
    events.push({ type: 'claim', seat: actor });
    return { state: settle({ ...state, rejectedBy: null, claim: { by: actor, outcome: move.outcome, agreed: [actor] } }, events), events };
  }
  if (move.type === 'agree') {
    events.push({ type: 'agreed', seat: actor });
    const claim = { ...state.claim!, agreed: [...state.claim!.agreed, actor] };
    return { state: settle({ ...state, claim }, events), events };
  }
  if (move.type === 'reject') {
    events.push({ type: 'rejected', seat: actor });
    return { state: { ...state, claim: null, rejectedBy: state.claim!.by === actor ? null : actor }, events };
  }
  // Sieg verschenken: Wer geht, ist raus; ein offener Vorschlag verfällt. Bleibt eine Person, gewinnt sie.
  const active = state.active.map((on, seat) => on && seat !== actor);
  events.push({ type: 'gave', seat: actor });
  const next: TableMatchState = { ...state, active, claim: null, rejectedBy: null };
  const left = activeSeats(next);
  if (left.length > 1) return { state: next, events };
  events.push({ type: 'win', seat: left[0]! });
  return { state: { ...next, done: { winner: left[0]!, coin: false, given: true } }, events };
}

export function result(state: TableMatchState): Result | null {
  const { done } = state;
  if (!done) return null;
  if (done.winner === null) return { kind: 'draw' };
  return { kind: 'win', winners: [done.winner], ...(done.coin ? { reason: 'Die Münze hat entschieden.' } : done.given ? { reason: 'Der Sieg wurde verschenkt.' } : {}) };
}
