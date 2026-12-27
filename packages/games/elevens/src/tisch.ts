/**
 * Tischbeschreibung (Tisch-Baukasten S4, #967): vier Farbreihen in der Mitte (tiefste und höchste
 * Karte), eigene Hand, Nachziehstapel; „Zug beenden“ als Knopf.
 */
import type { CardFace, CardObject, TableAction, TableSpec, Zone } from '@brett-und-blatt/engine';
import { COLORS, type ElevensMove, type ElevensState } from './rules';

const ROW_COLORS: Record<string, string> = { r: '#c62828', y: '#d9a400', g: '#2e7d32', b: '#1e5bb8' };

/** Bild einer Karte „r11“ (Farbe, Zahl 1–20); verdeckte Karten haben kein Bild. */
export function elevensFace(card: string): CardFace | null {
  const color = ROW_COLORS[card[0] ?? ''];
  if (!color || !/^\d+$/.test(card.slice(1))) return null;
  return { center: card.slice(1), corner: card.slice(1), color: '#fbf5e6', background: color };
}

/** Offene Karte mit Kennung (Bewegungsplan), ohne Bild auch ohne Kennung. */
function known(card: string): { face: CardFace | null; card?: string } {
  const face = elevensFace(card);
  return face ? { face, card } : { face };
}

export function table(view: ElevensState, moves: readonly ElevensMove[], seat: number | null): TableSpec {
  const count = view.hands.length;
  const zones: Zone[] = [{ kind: 'stock', id: 'stapel', at: [-0.3, 0.05], count: view.stock.length, takeLabel: 'Ziehen' }];
  const objects: CardObject[] = [];
  COLORS.forEach((color, k) => {
    const id = `reihe-${color}`;
    zones.push({ kind: 'row', id, at: [-0.15, -0.2 + k * 0.105] });
    const row = view.rows[color];
    if (!row) return;
    const cards = row.low === row.high ? [row.low] : [row.low, row.high];
    cards.forEach((n, i) => objects.push({ kind: 'card', id: `${id}-${i}-${color}${n}`, spot: { zone: id, at: i }, ...known(`${color}${n}`) }));
  });
  const mine = seat === null ? [] : (view.hands[seat] ?? []);
  if (seat !== null) {
    zones.push({ kind: 'hand', id: 'hand', owner: seat });
    mine.forEach((card, i) => objects.push({ kind: 'card', id: card, spot: { zone: 'hand', at: i }, ...known(card) }));
  }
  for (let s = 0; s < count; s++) {
    if (s !== seat) zones.push({ kind: 'seat-hand', id: `hand-${s}`, seat: s, count: view.hands[s]?.length ?? 0 });
  }
  const actions: TableAction[] = [];
  if (moves.some((m) => m.type === 'end')) zones.push({ kind: 'buttons', id: 'ende', buttons: [{ label: 'Zug beenden' }] });
  moves.forEach((m, i) => {
    if (m.type === 'play') {
      const at = mine.indexOf(m.card);
      if (at >= 0) actions.push({ kind: 'play-card', path: [{ zone: 'hand', at }], move: i });
    } else if (m.type === 'draw') actions.push({ kind: 'take', path: [{ zone: 'stapel', at: 0 }], move: i });
    else actions.push({ kind: 'tap', path: [{ zone: 'ende', at: 0 }], move: i });
  });
  return { zones, objects, actions, seating: { count, me: seat } };
}
