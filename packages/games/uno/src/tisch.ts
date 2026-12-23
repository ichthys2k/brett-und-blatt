/** Tischbeschreibung (Tisch-Baukasten S4b, #967): Hand, Ablage, Nachziehstapel; Farbwahl und Ziel als Wahlknöpfe. */
import { cardGameTable, standardCardsOf, type CardFace, type TableSpec } from '@brett-und-blatt/engine';
import { describeMove, UNO_COLOR_NAMES } from './describe';
import type { UnoColor, UnoMove, UnoState } from './types';

const COLORS: Record<string, string> = { red: '#c62828', yellow: '#e0b000', green: '#2e7d32', blue: '#1e5bb8', orange: '#e06a00', teal: '#0d8478', purple: '#7b2fa8', pink: '#c2347a', wild: '#1d1510' };
const SIGNS: Record<string, string> = { skip: '⊘', reverse: '⇄', draw1: '+1', draw2: '+2', draw4: '+4', discardAll: '▤▤', hit2: '💥2', tradeHands: '⇆', wildAllHit: '💥∀', wildHitFire: '🔥', skipAll: '⊘⊘', wild: '★', wildDraw4: '★+4', wildDraw6: '★+6', wildDraw10: '★+10', wildReverseDraw4: '⇄+4', flip: '↻', flipDraw5: '↻+5', wildDrawColor: '★?', roulette: '🎲', wildSkip: '★⊘', wildSkipAll: '★⊘⊘', wildTargetDraw2: '★🎯2', wildSwap: '★⇆' };

interface Card {
  id: string;
  front: { color: string; type: string };
  back?: { color: string; type: string };
}

/** Bild einer Eins!-Karte auf der gerade gültigen Seite (Flip: helle oder dunkle Seite). */
export function unoFace(card: Card, side: string): CardFace {
  const face = side === 'dark' && card.back ? card.back : card.front;
  const sign = SIGNS[face.type] ?? face.type;
  return { center: sign, corner: sign, color: '#fbf5e6', background: COLORS[face.color] ?? '#1d1510', ...(/^\d+$/.test(face.type) ? {} : { special: true }) };
}

export function table(state: UnoState, moves: readonly UnoMove[], seat: number | null): TableSpec {
  const v = state as unknown as { hands: Card[][]; discard: Card[]; stock: unknown[]; activeSide: string; activeColor: string };
  const top = v.discard[v.discard.length - 1];
  const wild = top && (top.front.color === 'wild' || (v.activeSide === 'dark' && top.back?.color === 'wild'));
  return cardGameTable({
    seat,
    count: v.hands.length,
    hand: seat === null ? [] : (v.hands[seat] ?? []).map((c) => ({ id: c.id, face: unoFace(c, v.activeSide) })),
    piles: [{ top: top ? { id: top.id, face: unoFace(top, v.activeSide) } : null, count: v.discard.length }],
    stock: v.stock.length,
    others: v.hands.map((h, s) => ({ seat: s, count: h.length })),
    moves,
    cardsOf: standardCardsOf,
    isDraw: (m) => m.type === 'draw',
    label: (m) => describeMove(state, m),
    ...(wild ? { hint: `Farbe: ${UNO_COLOR_NAMES[v.activeColor as UnoColor]}` } : {}),
  });
}
