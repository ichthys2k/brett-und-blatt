import { cardRank, cardSuit, SUITS, type CardId } from '@brett-und-blatt/engine';
import { MAU_MAU_RANKS } from './deck';

/** Sortiert die Hand nach Farbe (dann Wert) oder nach Wert (dann Farbe): 7, 8, 9, 10, Bube, Dame, König, Ass. */
export function sortHand(hand: readonly CardId[], mode: 'color' | 'number'): CardId[] {
  const key = (card: CardId) => {
    const suit = SUITS.indexOf(cardSuit(card));
    const rank = (MAU_MAU_RANKS as readonly number[]).indexOf(cardRank(card));
    return mode === 'color' ? [suit, rank] : [rank, suit];
  };
  return [...hand].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    return ka[0]! - kb[0]! || ka[1]! - kb[1]!;
  });
}
