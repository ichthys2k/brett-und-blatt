import type { UnoCard, UnoCardType } from '../types';

/**
 * Erzeugt das Nur-Joker-Deck (All Wild) mit 112 Karten. Im Original ist der einfache Joker die Mehrheit
 * (#1040; die genaue Aufteilung je Kartentyp ist nicht belegt). Mit zu vielen Strafkarten wachsen die
 * Hände schneller, als sie schrumpfen, und Partien mit Handtausch enden kaum noch.
 */
export function buildAllWildDeck(): UnoCard[] {
  const cards: UnoCard[] = [];
  let idCounter = 1;
  const add = (type: UnoCardType, count: number) => {
    for (let i = 0; i < count; i++) cards.push({ id: `aw_${idCounter++}`, front: { color: 'wild', type } });
  };

  add('wild', 58);
  add('reverse', 12);
  add('skip', 12);
  add('skipAll', 6);
  add('draw2', 10);
  add('wildDraw4', 6);
  add('wildTargetDraw2', 4);
  add('wildSwap', 4);

  return cards;
}
