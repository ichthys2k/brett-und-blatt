import type { HandSort } from '@brett-und-blatt/ui/hand-order';
import { getActiveFace } from './rules';
import { DARK_COLORS, LIGHT_COLORS, type UnoCard, type UnoCardType, type UnoColor } from './types';

// Eigene Reihenfolge und Ziehen liegen im Baukasten (auch für Mau-Mau).
export { applyManualOrder, HAND_SORTS, moveBefore, type HandSort } from '@brett-und-blatt/ui/hand-order';

/** Reihenfolge der Kartenwerte: erst Zahlen 0–9, dann Aktionskarten, Joker zuletzt. */
const TYPE_ORDER: readonly UnoCardType[] = [
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
  'skip', 'reverse', 'draw1', 'draw2', 'flip', 'skipAll', 'draw4', 'discardAll', 'flipDraw5', 'roulette',
  'wild', 'wildDraw4', 'wildDraw6', 'wildDraw10', 'wildReverseDraw4', 'wildDrawColor',
  'hit2', 'tradeHands',
  'wildSkip', 'wildSkipAll', 'wildTargetDraw2', 'wildSwap', 'wildAllHit', 'wildHitFire',
];

const typeRank = (type: UnoCardType): number => {
  const i = TYPE_ORDER.indexOf(type);
  return i === -1 ? TYPE_ORDER.length : i;
};

const colorRank = (color: UnoColor, side: 'light' | 'dark'): number => {
  if (color === 'wild') return 99;
  const order: readonly UnoColor[] = side === 'dark' ? DARK_COLORS : LIGHT_COLORS;
  const i = order.indexOf(color);
  return i === -1 ? 98 : i;
};

/**
 * Sortiert die Hand nach Farbe (dann Wert) oder nach Wert (dann Farbe). Es zählt die Seite, die gerade
 * oben liegt (Wenden). Gleiche Karten behalten ihre Reihenfolge über die Kartennummer.
 */
export function sortHand(hand: readonly UnoCard[], mode: Exclude<HandSort, 'manual'>, side: 'light' | 'dark'): UnoCard[] {
  const key = (card: UnoCard) => {
    const face = getActiveFace(card, side);
    const c = colorRank(face.color, side);
    const t = typeRank(face.type);
    return mode === 'color' ? [c, t] : [t, c];
  };
  return [...hand].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    return ka[0]! - kb[0]! || ka[1]! - kb[1]! || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
}
