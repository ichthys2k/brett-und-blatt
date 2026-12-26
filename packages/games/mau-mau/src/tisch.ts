/**
 * Tischbeschreibung (Tisch-Baukasten S4, #967): eigene Hand, Ablage, Nachziehstapel, die Hände der
 * anderen (verdeckt). Ausspielen = Karte antippen, beim Buben danach die Wunschfarbe; „Weiter“ und
 * „Mau vergessen“ als Knöpfe.
 */
import { SUITS, cardRank, frenchFace, suitLabel, type CardObject, type TableAction, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { HIDDEN_CARD } from './rules';
import type { MauMauMove, MauMauState } from './types';

/** Karten mit Sonderwirkung nach den gewählten Regeln: 7, 8, Bube, dazu 9 und Ass, wenn eingeschaltet. */
function isSpecial(card: string, view: MauMauState): boolean {
  const rank = cardRank(card);
  return rank === 7 || rank === 8 || rank === 11 || (rank === 9 && view.options?.nineReverse === 'on') || (rank === 1 && view.options?.aceExtraTurn === 'on');
}

export function table(view: MauMauState, moves: readonly MauMauMove[], seat: number | null): TableSpec {
  const deck = view.options?.deckStyle ?? 'four-color';
  const count = view.hands.length;
  /** Offene Karte mit Kennung (Bewegungsplan), ohne erkennbares Bild auch ohne Kennung. */
  const known = (card: string) => {
    const base = frenchFace(card, deck);
    if (!base) return { face: base };
    return { face: isSpecial(card, view) ? { ...base, special: true } : base, card };
  };
  const zones: Zone[] = [
    { kind: 'pile', id: 'ablage', at: [0.05, -0.04], count: view.discard.length },
    { kind: 'stock', id: 'stapel', at: [-0.08, -0.04], count: view.stock.length, takeLabel: 'Ziehen' },
  ];
  const objects: CardObject[] = [];
  const top = view.discard[view.discard.length - 1];
  if (top) objects.push({ kind: 'card', id: `ablage-${top}`, spot: { zone: 'ablage', at: 0 }, ...known(top) });
  const mine = seat === null ? [] : (view.hands[seat] ?? []);
  if (seat !== null) {
    zones.push({ kind: 'hand', id: 'hand', owner: seat });
    mine.forEach((card, i) => objects.push({ kind: 'card', id: card, spot: { zone: 'hand', at: i }, ...known(card) }));
  }
  for (let s = 0; s < count; s++) {
    if (s === seat) continue;
    const hand = view.hands[s] ?? [];
    zones.push({ kind: 'seat-hand', id: `hand-${s}`, seat: s, count: hand.length });
    // Nach Spielende liegen die Karten offen.
    hand.forEach((card, i) => {
      if (card !== HIDDEN_CARD) objects.push({ kind: 'card', id: `offen-${s}-${card}`, spot: { zone: `hand-${s}`, at: i }, ...known(card) });
    });
  }
  const actions: TableAction[] = [];
  if (moves.some((m) => m.type === 'play' && m.chosenSuit)) zones.push({ kind: 'buttons', id: 'wunsch', buttons: SUITS.map((suit) => ({ label: suitLabel(suit, deck) })) });
  if (moves.some((m) => m.type === 'pass')) zones.push({ kind: 'buttons', id: 'weiter', buttons: [{ label: 'Weiter' }] });
  if (moves.some((m) => m.type === 'catchMau')) zones.push({ kind: 'buttons', id: 'mau', buttons: Array.from({ length: count }, (_, s) => ({ label: s === seat ? 'Mau vergessen (ich)' : `Mau vergessen (Platz ${s + 1})` })) });
  moves.forEach((m, i) => {
    if (m.type === 'play') {
      const at = mine.indexOf(m.cardId);
      if (at < 0) return;
      actions.push({ kind: 'play-card', path: [{ zone: 'hand', at }, ...(m.chosenSuit ? [{ zone: 'wunsch', at: (SUITS as readonly string[]).indexOf(m.chosenSuit) }] : [])], move: i });
    } else if (m.type === 'draw') actions.push({ kind: 'take', path: [{ zone: 'stapel', at: 0 }], move: i });
    else if (m.type === 'pass') actions.push({ kind: 'tap', path: [{ zone: 'weiter', at: 0 }], move: i });
    else if (m.type === 'catchMau') actions.push({ kind: 'tap', path: [{ zone: 'mau', at: m.target }], move: i });
  });
  const wish = top && view.activeSuit && view.activeSuit !== top[0] ? `Wunschfarbe ${suitLabel(view.activeSuit, deck)}` : undefined;
  return { zones, objects, actions, seating: { count, me: seat }, ...(wish ? { hint: wish } : {}) };
}
