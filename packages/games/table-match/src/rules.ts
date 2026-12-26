/**
 * Tischpartie: Gespielt wird am echten Tisch, hier wird nur das Ergebnis festgehalten. Ein Vorschlag (Sieger,
 * Unentschieden oder Münzwurf) gilt erst, wenn alle zugestimmt haben, die noch dabei sind. Den Sieg verschenken
 * darf jeder allein, denn damit schadet man nur sich selbst.
 */
import { Rng, hashSeed, type Actor, type GameEvent, type MoveResult, type Result, type SeatId } from '@brett-und-blatt/engine';

export type Outcome = SeatId | 'draw' | 'coin';

export type TableMatchMove = { type: 'claim'; outcome: Outcome } | { type: 'agree' } | { type: 'reject' } | { type: 'give' };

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
}

export function setup(seats: number, _options: unknown, seed: string): TableMatchState {
  return { active: Array<boolean>(seats).fill(true), claim: null, rejectedBy: null, done: null, seed };
}

export const activeSeats = (state: TableMatchState): SeatId[] => state.active.flatMap((on, seat) => (on ? [seat] : []));

export function currentPlayers(state: TableMatchState): Actor[] {
  return state.done ? [] : activeSeats(state);
}

export function legalMoves(state: TableMatchState, actor: Actor): TableMatchMove[] {
  if (actor === 'system' || state.done || !state.active[actor]) return [];
  const give: TableMatchMove = { type: 'give' };
  const claim = state.claim;
  if (claim) return claim.agreed.includes(actor) ? [{ type: 'reject' }, give] : [{ type: 'agree' }, { type: 'reject' }, give];
  return [...activeSeats(state).map((seat): TableMatchMove => ({ type: 'claim', outcome: seat })), { type: 'claim', outcome: 'draw' }, { type: 'claim', outcome: 'coin' }, give];
}

function sameMove(a: TableMatchMove, b: TableMatchMove): boolean {
  return a.type === b.type && (a.type !== 'claim' || a.outcome === (b as { outcome: Outcome }).outcome);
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
  if (actor === 'system' || !legalMoves(state, actor).some((m) => sameMove(m, move))) throw new Error('Das geht gerade nicht.');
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
