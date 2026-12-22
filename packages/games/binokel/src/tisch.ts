/** Tischbeschreibung (Tisch-Baukasten S4b, #967): Hand, Stich, Dabb beim Reizen; Drücken mit „Ausspielen“, Reizen und Trumpf als Knöpfe. */
import { cardGameTable, frenchFace, standardCardsOf, suitLabel, type CardInfo, type TableSpec } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import type { BinokelMove, BinokelState } from './rules';

export function table(state: BinokelState, moves: readonly BinokelMove[], seat: number | null): TableSpec {
  const v = state as unknown as { hands: (string | null)[][]; currentTrick?: { player: number; card: string }[]; completedTricks?: { cards: { player: number; card: string }[] }[]; deckStyle?: string; active?: number[]; trump?: string | null; dabb?: unknown[]; phase?: string };
  const deck = v.deckStyle ?? 'four-color';
  const card = (id: string): CardInfo => ({ id, face: frenchFace(id, deck) });
  const seats = v.active ?? v.hands.map((_, i) => i);
  return cardGameTable({
    seat,
    count: v.hands.length,
    hand: seat === null ? [] : (v.hands[seat] ?? []).flatMap((c) => (c ? [card(c)] : [])),
    trick: (v.currentTrick ?? []).map((t) => ({ seat: t.player, card: card(t.card) })),
    lastTrick: (v.completedTricks?.at(-1)?.cards ?? []).map((t) => ({ seat: t.player, card: card(t.card) })),
    ...(v.phase === 'bidding' ? { stock: v.dabb?.length ?? 0 } : {}),
    others: seats.map((s) => ({ seat: s, count: v.hands[s]?.length ?? 0 })),
    moves,
    cardsOf: standardCardsOf,
    label: (m) => describeMove(state, m),
    ...(v.trump ? { hint: `Trumpf ${suitLabel(v.trump, 'german')}` } : {}),
  });
}
