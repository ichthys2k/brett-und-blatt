import type { UnoCard } from '../types';
import { buildClassicDeck } from './classic';

/**
 * Erzeugt das Glücksrad-Deck (nach der Neuauflage von Uno Spin 2025, #1039): das klassische Deck mit
 * 108 Karten, davon 24 Spin-Karten – je Farbe eine 1–5 und die 4 Farbwahl-Joker. Wer eine Spin-Karte legt,
 * dreht am Rad.
 */
export function buildSpinDeck(): UnoCard[] {
  const marked = new Set<string>();
  return buildClassicDeck().map((card) => {
    const { color, type } = card.front;
    const key = `${color}:${type}`;
    const isLowNumber = color !== 'wild' && ['1', '2', '3', '4', '5'].includes(type);
    if ((isLowNumber && !marked.has(key)) || type === 'wild') {
      marked.add(key);
      return { id: card.id.replace(/^c_/, 'sp_'), front: { ...card.front, spin: true } };
    }
    return { ...card, id: card.id.replace(/^c_/, 'sp_') };
  });
}
