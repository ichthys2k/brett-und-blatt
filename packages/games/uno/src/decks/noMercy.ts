import { LIGHT_COLORS, type CardFace, type UnoCard } from '../types';

/**
 * Erzeugt das Keine-Gnade-Deck (No Mercy) mit 168 Karten, nach dem Original (#1040):
 * je Farbe 0–9 doppelt, 3 × Aussetzen, 3 × Richtungswechsel, 2 × Zieh 2, 2 × Zieh 4 (farbig),
 * 3 × Alle einer Farbe abwerfen, 2 × Alle aussetzen; dazu 8 × Richtungswechsel Zieh 4, 8 × Zieh 6,
 * 4 × Zieh 10 und 8 × Farbroulette als Joker. Einen gewöhnlichen Farbwahl-Joker gibt es nicht.
 * Die Aufteilung stammt aus Zweitquellen (die Mattel-Anleitung war nicht abrufbar); die Summe 168 stimmt.
 */
export function buildNoMercyDeck(): UnoCard[] {
  const cards: UnoCard[] = [];
  let idCounter = 1;
  const add = (face: CardFace, count: number) => {
    for (let i = 0; i < count; i++) cards.push({ id: `nm_${idCounter++}`, front: face });
  };

  for (const color of LIGHT_COLORS) {
    for (let num = 0; num <= 9; num++) add({ color, type: String(num) as CardFace['type'] }, 2);
    add({ color, type: 'skip' }, 3);
    add({ color, type: 'reverse' }, 3);
    add({ color, type: 'draw2' }, 2);
    add({ color, type: 'draw4' }, 2);
    add({ color, type: 'discardAll' }, 3);
    add({ color, type: 'skipAll' }, 2);
  }

  add({ color: 'wild', type: 'wildReverseDraw4' }, 8);
  add({ color: 'wild', type: 'wildDraw6' }, 8);
  add({ color: 'wild', type: 'wildDraw10' }, 4);
  add({ color: 'wild', type: 'roulette' }, 8);

  return cards;
}
