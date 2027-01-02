/**
 * Tischbeschreibung (Tisch-Baukasten S10, #973): die Marktstände als offene Reihen (Ware, Sterne), die eigene Hand als Karten;
 * Karte wählen = antippen, an einen Stand legen ist ein Knopf mit dem Zugtext. Fremde Hände bleiben verdeckt (die Sicht zeigt
 * sie nicht).
 */
import { moveButtons, type CardFace, type CardObject, type TableAction, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import { HIDDEN, starsOf, wareOf, type MarketStallsMove, type MarketStallsState } from './rules';

const EMOJI = ['🍞', '🧀', '🍎', '🐟'];
const WARE_IDS = ['bread', 'cheese', 'apples', 'fish'];
const face = (card: number): CardFace => ({ image: `marktstaende:${WARE_IDS[wareOf(card)]}`, center: EMOJI[wareOf(card)] ?? '?', badge: '★'.repeat(starsOf(card)), corner: '★'.repeat(starsOf(card)) || String(card), color: '#1d1510', background: '#fbf5e6' });

export function table(view: MarketStallsState, moves: readonly MarketStallsMove[], seat: number | null): TableSpec {
  const zones: Zone[] = [];
  const objects: CardObject[] = [];
  view.stands.forEach((stand, s) => {
    zones.push({ kind: 'row', id: `stand-${s}`, at: [-0.2, -0.3 + s * 0.11] });
    stand.forEach((card, i) => card !== HIDDEN && objects.push({ kind: 'card', id: `stand-${s}-${card}`, spot: { zone: `stand-${s}`, at: i }, face: face(card), card: String(card) }));
  });
  const hand = seat === null ? [] : (view.hands[seat] ?? []).filter((c) => c !== HIDDEN);
  if (seat !== null) {
    zones.push({ kind: 'hand', id: 'hand', owner: seat });
    hand.forEach((c, i) => objects.push({ kind: 'card', id: `karte-${c}`, spot: { zone: 'hand', at: i }, face: face(c), card: String(c) }));
  }
  // Variante Logik: die offene Auslage zum Aussuchen.
  if (view.phase === 'draft') {
    zones.push({ kind: 'row', id: 'draft', at: [0.25, 0] });
    view.stock.forEach((card, i) => objects.push({ kind: 'card', id: `draft-${card}`, spot: { zone: 'draft', at: i }, face: face(card), card: String(card) }));
  }
  const actions: TableAction[] = [];
  if (seat !== null) moves.forEach((m, i) => m.type === 'choose' && hand.includes(m.card) && actions.push({ kind: 'play-card', path: [{ zone: 'hand', at: hand.indexOf(m.card) }], move: i }));
  const { zone, actions: buttonActions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => describeMove(view, m), { skip: (m) => m.type === 'choose' && hand.includes(m.card) });
  if (zone) zones.push(zone);
  return { zones, objects, actions: [...actions, ...buttonActions], seating: { count: view.seats, me: seat }, hint: `Tag ${view.day} von ${view.days}` };
}
