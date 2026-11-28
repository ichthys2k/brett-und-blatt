/** Tischbeschreibung (Tisch-Baukasten S4b, #967): eigene Karten, Gemeinschaftskarten, die anderen verdeckt; Einsätze als Knöpfe. */
import { cardGameTable, frenchFace, type CardInfo, type TableSpec } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { PokerMove, PokerView } from './rules';

export function table(view: PokerView, moves: readonly PokerMove[], seat: number | null): TableSpec {
  const v = view as unknown as { deckStyle?: string; board: string[]; seats: { seat: number; chips: number; inHand: boolean; folded: boolean; holeCards: string[]; holeCardCount: number; totalCommitted: number }[] };
  const deck = v.deckStyle ?? 'four-color';
  const card = (id: string): CardInfo => ({ id, face: frenchFace(id, deck) });
  const mine = v.seats.find((s) => s.seat === seat);
  const pot = v.seats.reduce((sum, s) => sum + s.totalCommitted, 0);
  return cardGameTable({
    seat,
    count: Math.max(1, ...v.seats.map((s) => s.seat + 1)),
    hand: mine ? mine.holeCards.map(card) : [],
    rows: v.board.length ? [v.board.map(card)] : [],
    others: v.seats.filter((s) => s.seat !== seat && s.inHand && !s.folded).map((s) => ({ seat: s.seat, count: s.holeCards.length || s.holeCardCount, open: s.holeCards.map(card) })),
    moves,
    cardsOf: () => null,
    label: (m) => describeMove(view, m),
    hint: `Pot ${pot}${mine ? ` · Chips ${mine.chips}` : ''}`,
    // Holzmarken vor jedem Platz (Vorrat) und in der Mitte (Pot).
    chips: [...v.seats.map((s) => ({ seat: s.seat, amount: s.chips })), { seat: null, amount: pot }],
  });
}
