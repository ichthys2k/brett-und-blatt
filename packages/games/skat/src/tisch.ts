/** Tischbeschreibung (Tisch-Baukasten S4b, #967): Hand, laufender Stich, die anderen verdeckt; Drücken mit „Ausspielen“, Reizen und Ansagen als Knöpfe. */
import { cardGameTable, frenchFace, standardCardsOf, type CardInfo, type TableSpec } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { SkatMove, SkatState } from './rules';

export function table(state: SkatState, moves: readonly SkatMove[], seat: number | null): TableSpec {
  const v = state as unknown as { hands: Record<string, string[]>; currentTrick?: { player: number; card: string }[]; completedTricks?: { cards: { player: number; card: string }[] }[]; deckStyle?: string; activeSeats?: number[]; phase?: string; declarerSeat?: number | null; declaration?: { ouvert?: boolean } | null };
  const deck = v.deckStyle ?? 'four-color';
  const card = (id: string): CardInfo => ({ id, face: frenchFace(id, deck) });
  const handSeats = Object.keys(v.hands).map(Number);
  const seats = [...new Set(v.activeSeats ?? handSeats)];
  // Ouvert: Das Blatt des Alleinspielers liegt beim Ausspielen offen.
  const openSeat = v.phase === 'play' && v.declaration?.ouvert ? v.declarerSeat : null;
  return cardGameTable({
    seat,
    count: Math.max(...seats, ...handSeats) + 1,
    hand: seat === null ? [] : (v.hands[seat] ?? []).map(card),
    trick: (v.currentTrick ?? []).map((t) => ({ seat: t.player, card: card(t.card) })),
    lastTrick: (v.completedTricks?.at(-1)?.cards ?? []).map((t) => ({ seat: t.player, card: card(t.card) })),
    others: seats.map((s) => ({ seat: s, count: v.hands[s]?.length ?? 0, ...(s === openSeat ? { open: (v.hands[s] ?? []).filter((c) => c !== 'back').map(card) } : {}) })),
    moves,
    cardsOf: standardCardsOf,
    label: (m) => describeMove(state, m),
  });
}
