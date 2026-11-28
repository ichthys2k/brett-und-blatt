/** Tischbeschreibung (Tisch-Baukasten S4b, #967): zwei Ablagen, eigene Hand und Nachziehstapel; Karte → Stapel. */
import { cardGameTable, frenchFace, type CardInfo, type TableSpec } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { SpeedMove, SpeedView } from './rules';

export function table(view: SpeedView, moves: readonly SpeedMove[], seat: number | null): TableSpec {
  const v = view as unknown as { piles: string[][]; deckStyle?: string; players: { hand: string[]; drawCount: number }[] };
  const deck = v.deckStyle ?? 'four-color';
  const card = (id: string): CardInfo => ({ id, face: frenchFace(id, deck) });
  return cardGameTable({
    seat,
    count: v.players.length,
    hand: seat === null ? [] : (v.players[seat]?.hand ?? []).map(card),
    piles: v.piles.map((pile) => ({ top: pile.length ? card(pile[pile.length - 1]!) : null, count: pile.length })),
    stock: seat === null ? 0 : (v.players[seat]?.drawCount ?? 0),
    others: v.players.map((p, s) => ({ seat: s, count: p.hand.length })),
    moves,
    cardsOf: (m) => (m.type === 'play' ? [m.card] : null),
    pileOf: (m) => (m.type === 'play' ? m.pile : undefined),
    isDraw: (m) => m.type === 'draw',
    label: (m) => describeMove(view, m),
  });
}
