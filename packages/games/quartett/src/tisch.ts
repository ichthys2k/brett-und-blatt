/**
 * Tischbeschreibung (Tisch-Baukasten S6, #969): Trumpf – die eigene oberste Karte liegt offen in der Hand, bei den anderen
 * Plätzen nur ihr Stapel; Sammeln – die eigene Hand als Karten, bei den anderen Plätzen die Kartenzahl. Eine Eigenschaft
 * wählen oder nach einer Karte fragen sind Knöpfe mit dem Zugtext.
 */
import { moveButtons, type CardFace, type CardObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import { setOf, type QuartettMove, type QuartettState } from './rules';

export function table(view: QuartettState, moves: readonly QuartettMove[], seat: number | null): TableSpec {
  const set = setOf(view);
  const face = (id: string): CardFace => {
    const card = set.cards.find((c) => c.id === id);
    const values = card ? set.properties.map((p) => `${p.label}: ${card.values[p.id] ?? '–'}`).join(' · ') : '';
    return { center: card?.emoji ?? '🂠', corner: id, color: '#1d1510', background: '#fbf5e6', ...(values ? {} : {}) };
  };
  const zones: Zone[] = [];
  const objects: CardObject[] = [];
  const count = view.mode === 'trump' ? view.stacks.length : view.hands.length;
  if (view.mode === 'trump') {
    // Ohne `card`: Von den Stapeln ist nur die oberste eigene Karte zu sehen; der Bewegungsplan würde die nächste
    // sonst aus einem fremden Stapel anfliegen lassen.
    view.stacks.forEach((stack, s) => {
      if (s === seat) {
        zones.push({ kind: 'hand', id: 'hand', owner: s });
        const top = stack[0];
        if (top?.card) objects.push({ kind: 'card', id: `karte-${top.card}`, spot: { zone: 'hand', at: 0 }, face: face(top.card) });
      } else zones.push({ kind: 'seat-hand', id: `stapel-${s}`, seat: s, count: stack.length });
    });
  } else {
    view.hands.forEach((hand, s) => {
      if (s === seat) {
        zones.push({ kind: 'hand', id: 'hand', owner: s });
        hand.forEach((c, i) => c && objects.push({ kind: 'card', id: `karte-${c}`, spot: { zone: 'hand', at: i }, face: face(c), card: c }));
      } else zones.push({ kind: 'seat-hand', id: `hand-${s}`, seat: s, count: hand.length });
    });
  }
  const { zone, actions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => describeMove(view, m));
  if (zone) zones.push(zone);
  return { zones, objects, actions, seating: { count, me: seat }, hint: view.mode === 'trump' ? `Runde ${view.round}` : `${view.quartets.length} Quartette abgelegt` };
}
