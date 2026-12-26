/**
 * Tischbeschreibung (Tisch-Baukasten S10, #973): die eigene Hand als Karten, Nachziehstapel und Ablage in der Mitte, die
 * ausgelegten Stufen als offene Reihen. Ziehen = Stapel bzw. Ablage antippen; Abwerfen und Merken = Karte antippen; alles
 * Übrige (Stufe wählen, Auslegen, Anlegen, Weiter) sind Knöpfe mit Zugtext (mehr als acht blättern).
 */
import { moveButtons, type CardFace, type CardObject, type TableAction, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { COLOR_SYMBOLS, cardOf } from './cards';
import { describeMove } from './describe';
import type { TenStagesMove, TenStagesView } from './rules';

const TONES = ['#b3261e', '#b8860b', '#2e7d32', '#1e5bb8'];
function face(id: number): CardFace {
  const c = cardOf(id);
  if (c.kind === 'joker') return { center: '🃏', corner: 'J', color: '#7b2fa8', background: '#fbf5e6', special: true };
  if (c.kind === 'skip') return { center: '⛔', corner: 'S', color: '#1d1510', background: '#fbf5e6', special: true };
  return { center: String(c.value), corner: COLOR_SYMBOLS[c.color], color: TONES[c.color]!, background: '#fbf5e6' };
}

export function table(view: TenStagesView, moves: readonly TenStagesMove[], seat: number | null): TableSpec {
  const zones: Zone[] = [
    { kind: 'stock', id: 'stapel', at: [-0.1, 0], count: view.deckCount, takeLabel: 'Ziehen' },
    { kind: 'pile', id: 'ablage', at: [0.05, 0], count: view.discardCount },
  ];
  const objects: CardObject[] = [];
  if (view.discardTop !== null) objects.push({ kind: 'card', id: `ablage-${view.discardTop}`, spot: { zone: 'ablage', at: 0 }, face: face(view.discardTop), card: String(view.discardTop) });
  const mine = seat === null ? null : view.players[seat]?.hand;
  const hand = mine ?? [];
  if (seat !== null) {
    zones.push({ kind: 'hand', id: 'hand', owner: seat });
    hand.forEach((c, i) => objects.push({ kind: 'card', id: `karte-${c}`, spot: { zone: 'hand', at: i }, face: face(c), card: String(c) }));
  }
  view.melds.forEach((m, i) => {
    zones.push({ kind: 'row', id: `auslage-${m.id}`, at: [-0.28, -0.3 + i * 0.1] });
    m.cards.forEach((c, k) => objects.push({ kind: 'card', id: `auslage-${m.id}-${c}`, spot: { zone: `auslage-${m.id}`, at: k }, face: face(c), card: String(c) }));
  });
  const actions: TableAction[] = [];
  const asButton = new Set<number>();
  moves.forEach((m, i) => {
    if (m.type === 'draw' && m.from === 'deck') actions.push({ kind: 'take', path: [{ zone: 'stapel', at: 0 }], move: i });
    else if (m.type === 'draw' && m.from === 'discard') actions.push({ kind: 'take', path: [{ zone: 'ablage', at: 0 }], move: i });
    else if (m.type === 'discard' && m.target === undefined && hand.includes(m.card)) actions.push({ kind: 'play-card', path: [{ zone: 'hand', at: hand.indexOf(m.card) }], move: i });
    else asButton.add(i);
  });
  const { zone, actions: buttonActions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => describeMove(view, m), { skip: (_m, i) => !asButton.has(i) });
  if (zone) zones.push(zone);
  return { zones, objects, actions: [...actions, ...buttonActions], seating: { count: view.players.length, me: seat }, hint: `Hand ${view.hand}` };
}
