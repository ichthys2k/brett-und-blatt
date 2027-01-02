/**
 * Tischbeschreibung (Tisch-Baukasten S6, #969). Die Karten zeigen Motiv und Werte (`CardFace.stats`).
 * Trumpf – jeder Platz hat seinen verdeckten Stapel, die zuletzt verglichenen Karten liegen groß in der Mitte, die
 * Karten aus Gleichständen daneben. Sammeln – die eigene Hand, bei den anderen die Kartenzahl, abgelegte Quartette
 * vor dem jeweiligen Platz. Eine Eigenschaft wählen oder nach einer Karte fragen sind Knöpfe mit dem Zugtext; in
 * der Web-App bedient man das Spiel über die Leiste der Spieloberfläche (`ui/hud3d.tsx`).
 */
import { moveButtons, type CardFace, type CardObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import { setOf, type QuartettMove, type QuartettState } from './rules';
import { CARD_SETS, formatWithUnit, groupOf, type CardId } from './sets';

export const GROUP_COLORS: Record<string, string> = { A: '#e03131', B: '#1971c2', C: '#2f9e44', D: '#b76e00', E: '#7048e8', F: '#0b7285', G: '#c2255c', H: '#4d7c0f' };

/** Lage vor einem Platz: `radius` von der Mitte, `side` quer dazu; der eigene Platz sitzt bei +z. */
function before(seat: number, me: number | null, count: number, radius: number, side = 0): [number, number] {
  const angle = (((seat - (me ?? 0) + count) % count) * 2 * Math.PI) / count;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [side * c + radius * s, -side * s + radius * c];
}

export function table(view: QuartettState, moves: readonly QuartettMove[], seat: number | null): TableSpec {
  const set = setOf(view);
  const face = (id: CardId, chosen?: string): CardFace => {
    const card = set.cards.find((c) => c.id === id);
    const group = groupOf(id);
    return {
      center: card?.emoji ?? '🂠',
      corner: id,
      color: GROUP_COLORS[group] ?? '#1d1510',
      background: '#fbf5e6',
      header: set.groups.find((g) => g.id === group)?.name ?? '',
      caption: card?.name ?? id,
      // Nur mitgelieferte Sets haben Bilder neben der App; eigene Sets aus Anki zeigen ihr Zeichen.
      ...(card?.image && !view.customCardSet && CARD_SETS[set.id] ? { image: `quartett:${set.id}/${card.image}` } : {}),
      stats: set.properties.map((p) => {
        const value = card?.values[p.id];
        return { label: p.higherWins ? p.label : `${p.label} ▼`, value: value === undefined ? '–' : formatWithUnit(p, value), ...(p.id === chosen ? { chosen: true } : {}) };
      }),
    };
  };
  const zones: Zone[] = [];
  const objects: CardObject[] = [];
  const count = view.mode === 'trump' ? view.stacks.length : view.hands.length;
  if (view.mode === 'trump') {
    view.stacks.forEach((stack, s) => {
      if (s === seat) {
        zones.push({ kind: 'hand', id: 'hand', owner: s });
        const top = stack[0];
        // Ohne `card`: Der Bewegungsplan würde die nächste Karte sonst aus einem fremden Stapel anfliegen lassen.
        if (top?.card) objects.push({ kind: 'card', id: `karte-${top.card}`, spot: { zone: 'hand', at: 0 }, face: face(top.card) });
      }
      zones.push({ kind: 'stock', id: `stapel-${s}`, at: before(s, seat, count, 0.31, s === seat ? -0.2 : 0), count: stack.length });
    });
    if (view.middle.length > 0) zones.push({ kind: 'stock', id: 'mitte', at: [-0.26, -0.03], count: view.middle.length });
    const trick = view.lastTrick;
    if (trick) {
      // Die zuletzt verglichenen Karten, mittig nebeneinander; der Gewinner ist markiert.
      const scale = trick.plays.length > 4 ? 1.5 : trick.plays.length > 3 ? 1.9 : 2.4;
      zones.push({ kind: 'row', id: 'vergleich', at: [-((trick.plays.length - 1) * 0.072 * scale) / 2, 0], scale });
      trick.plays.forEach((play, i) =>
        objects.push({ kind: 'card', id: `vergleich-${view.round}-${play.card}`, spot: { zone: 'vergleich', at: i }, face: face(play.card, trick.property), from: play.seat, ...(play.seat === trick.winner ? { mark: 'win' as const } : {}) }),
      );
    }
  } else {
    view.hands.forEach((hand, s) => {
      if (s === seat) {
        zones.push({ kind: 'hand', id: 'hand', owner: s });
        hand.forEach((c, i) => c && objects.push({ kind: 'card', id: `karte-${c}`, spot: { zone: 'hand', at: i }, face: face(c), card: c }));
      } else zones.push({ kind: 'seat-hand', id: `hand-${s}`, seat: s, count: hand.length });
    });
    if (view.talon.length > 0) zones.push({ kind: 'stock', id: 'talon', at: [0, 0], count: view.talon.length });
    const laid = new Array<number>(count).fill(0);
    for (const quartet of view.quartets) {
      const k = laid[quartet.seat]!++;
      const id = `quartett-${quartet.group}`;
      zones.push({ kind: 'pile', id, at: before(quartet.seat, seat, count, 0.24, (k % 4) * 0.075 - 0.11 + Math.floor(k / 4) * 0.02), count: 4 });
      objects.push({ kind: 'card', id, spot: { zone: id, at: 0 }, face: face(`${quartet.group}1`) });
    }
  }
  const { zone, actions } = seat === null ? { zone: null, actions: [] } : moveButtons(moves, (m) => describeMove(view, m));
  if (zone) zones.push(zone);
  return { zones, objects, actions, seating: { count, me: seat }, hint: view.mode === 'trump' ? `Runde ${view.round}` : `${view.quartets.length} Quartette abgelegt` };
}
