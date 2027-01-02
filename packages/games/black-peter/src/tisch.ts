/**
 * Tischbeschreibung (Tisch-Baukasten S4, #967): eigene Hand offen, die anderen verdeckt. Ziehen =
 * eine Karte aus der verdeckten Hand des nächsten Platzes antippen; „Mischen“ als Knopf.
 * Abgelegte Paare liegen offen in der Mitte (die letzten acht).
 */
import type { CardFace, CardObject, TableAction, TableSpec, Zone } from '@brett-und-blatt/engine';
import { PETER, faceOf } from './content';
import { sourceOf, type BlackPeterMove, type BlackPeterState } from './rules';

function face(view: BlackPeterState, pair: number, side: 'a' | 'b'): CardFace {
  const center = faceOf(view.set, pair, side, view.custom);
  // Gemalte Motive: der Kater auf der Peter-Karte, beim Satz „Tiere“ die Tierbilder.
  const image = pair === PETER ? 'schwarzerpeter:kater' : view.set === 'tiere' && !view.custom ? `avatar:${center.replace(/\uFE0F/g, '')}` : undefined;
  return { center, corner: '', color: '#1d1510', background: pair === PETER ? '#e9d7b0' : '#fbf5e6', ...(image ? { image } : {}) };
}

/** Kennung einer offenen Karte: Paar und Seite gibt es nur einmal. */
const cardKey = (pair: number, side: 'a' | 'b') => `${pair}${side}`;

export function table(view: BlackPeterState, moves: readonly BlackPeterMove[], seat: number | null): TableSpec {
  const count = view.hands.length;
  const zones: Zone[] = [{ kind: 'row', id: 'paare', at: [-0.25, -0.05] }];
  const objects: CardObject[] = view.discarded.slice(-8).map((d, i) => ({ kind: 'card', id: `paar-${d.seat}-${d.pair}`, spot: { zone: 'paare', at: i }, face: face(view, d.pair, 'a'), card: cardKey(d.pair, 'a') }));
  if (seat !== null) {
    zones.push({ kind: 'hand', id: 'hand', owner: seat });
    (view.hands[seat] ?? []).forEach((c, i) => {
      if (c) objects.push({ kind: 'card', id: `peter-${i}`, spot: { zone: 'hand', at: i }, face: face(view, c.pair, c.side), card: cardKey(c.pair, c.side) });
    });
  }
  for (let s = 0; s < count; s++) {
    if (s === seat) continue;
    const hand = view.hands[s] ?? [];
    zones.push({ kind: 'seat-hand', id: `hand-${s}`, seat: s, count: hand.length });
    hand.forEach((c, i) => {
      if (c) objects.push({ kind: 'card', id: `offen-${s}-${i}`, spot: { zone: `hand-${s}`, at: i }, face: face(view, c.pair, c.side), card: cardKey(c.pair, c.side) });
    });
  }
  const actions: TableAction[] = [];
  const from = sourceOf(view);
  if (moves.some((m) => m.type === 'shuffle')) zones.push({ kind: 'buttons', id: 'mischen', buttons: [{ label: '🔀 Mischen' }] });
  moves.forEach((m, i) => {
    if (m.type === 'draw' && from !== null) actions.push({ kind: 'draw-from', path: [{ zone: `hand-${from}`, at: m.index }], move: i });
    else if (m.type === 'shuffle') actions.push({ kind: 'tap', path: [{ zone: 'mischen', at: 0 }], move: i });
  });
  return { zones, objects, actions, seating: { count, me: seat } };
}
