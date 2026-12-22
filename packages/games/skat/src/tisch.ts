/** Tischbeschreibung (Tisch-Baukasten S4b, #967): Hand, laufender Stich, die anderen verdeckt; Drücken mit „Ausspielen“, Reizen und Ansagen als Knöpfe. */
import { cardGameTable, frenchFace, standardCardsOf, type CardInfo, type TableSpec } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { SkatMove, SkatState } from './rules';

export function table(state: SkatState, moves: readonly SkatMove[], seat: number | null): TableSpec {
  const v = state as unknown as { hands: Record<string, string[]>; currentTrick?: { player: number; card: string }[]; completedTricks?: { cards: { player: number; card: string }[] }[]; deckStyle?: string; activeSeats?: number[] };
  const deck = v.deckStyle ?? 'four-color';
  const card = (id: string): CardInfo => ({ id, face: frenchFace(id, deck) });
  const handSeats = Object.keys(v.hands).map(Number);
  const seats = [...new Set(v.activeSeats ?? handSeats)];
  return cardGameTable({
    seat,
    count: Math.max(...seats, ...handSeats) + 1,
    hand: seat === null ? [] : (v.hands[seat] ?? []).map(card),
    trick: (v.currentTrick ?? []).map((t) => ({ seat: t.player, card: card(t.card) })),
    lastTrick: (v.completedTricks?.at(-1)?.cards ?? []).map((t) => ({ seat: t.player, card: card(t.card) })),
    others: seats.map((s) => ({ seat: s, count: v.hands[s]?.length ?? 0 })),
    moves,
    cardsOf: standardCardsOf,
    label: (m) => describeMove(state, m),
  });
}
