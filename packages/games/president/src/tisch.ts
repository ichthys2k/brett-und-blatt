/** Tischbeschreibung (Tisch-Baukasten S4b, #967): Hand, zuletzt gelegte Karten als Stich; mehrere Karten mit „Ausspielen“. */
import { cardGameTable, frenchFace, standardCardsOf, type CardInfo, type TableSpec } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { PresidentMove, PresidentView } from './rules';

export function table(view: PresidentView, moves: readonly PresidentMove[], seat: number | null): TableSpec {
  const v = view as unknown as { hands: string[][]; counts: number[]; trick: { seat: number; cards: string[] }[]; options?: { deckStyle?: string } };
  const deck = v.options?.deckStyle ?? 'four-color';
  const card = (id: string): CardInfo => ({ id, face: frenchFace(id, deck) });
  const last = v.trick[v.trick.length - 1];
  return cardGameTable({
    seat,
    count: v.counts.length,
    hand: seat === null ? [] : (v.hands[seat] ?? []).map(card),
    trick: last ? last.cards.map((c) => ({ seat: last.seat, card: card(c) })) : [],
    others: v.counts.map((n, s) => ({ seat: s, count: n })),
    moves,
    cardsOf: standardCardsOf,
    label: (m) => describeMove(view, m),
  });
}
