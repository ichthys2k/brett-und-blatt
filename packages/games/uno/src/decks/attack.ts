import { LIGHT_COLORS, type CardFace, type UnoCard } from '../types';

/**
 * Erzeugt das Werfer-Deck (nach Uno Extreme/Attack von 1999, #1038) mit 112 Karten: je Farbe 1–9 doppelt
 * (keine 0), 2 × Drück 2, 2 × Richtungswechsel, 2 × Aussetzen, 1 × Alle abwerfen, 1 × Handtausch; dazu
 * 4 Farbwahl-Joker, 2 × Joker Alle drücken und 2 × Joker Dauerfeuer. Wer ziehen müsste, drückt auf den Werfer.
 */
export function buildAttackDeck(): UnoCard[] {
  const cards: UnoCard[] = [];
  let idCounter = 1;
  const add = (face: CardFace, count: number) => {
    for (let i = 0; i < count; i++) cards.push({ id: `at_${idCounter++}`, front: face });
  };

  for (const color of LIGHT_COLORS) {
    for (let num = 1; num <= 9; num++) add({ color, type: String(num) as CardFace['type'] }, 2);
    add({ color, type: 'hit2' }, 2);
    add({ color, type: 'reverse' }, 2);
    add({ color, type: 'skip' }, 2);
    add({ color, type: 'discardAll' }, 1);
    add({ color, type: 'tradeHands' }, 1);
  }

  add({ color: 'wild', type: 'wild' }, 4);
  add({ color: 'wild', type: 'wildAllHit' }, 2);
  add({ color: 'wild', type: 'wildHitFire' }, 2);

  return cards;
}
