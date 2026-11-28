/**
 * Tischbeschreibung (Tisch-Baukasten S3e, #966): offenes Raster, das mit den Plättchen wächst; das eigene Bänkchen
 * als Plättchenbank vor dem Platz. Legen = erstes Plättchen des Zugs auf seinen Platz setzen; legt der Zug mehrere
 * Plättchen, folgt die Wahl als Knopf mit dem Zugtext. Tauschen und Passen sind Knöpfe.
 */
import { routeActions, type Route, type TableAction, type TableObject, type TableSpec, type Zone } from '@brett-und-blatt/engine';
import { describeMove } from './describe';
import { colorOf, shapeOf, type ColorShapeMove, type ColorShapeState, type TileId } from './rules';

const COLORS = ['#e8483b', '#f39b1f', '#f4e04d', '#2fb67a', '#3a8ee6', '#c06fd8'];
// Das Kleeblatt mit Textdarstellung (U+FE0E), sonst malt die Emoji-Schrift es grau.
const SHAPES = ['●', '■', '◆', '★', '✚', '♣\uFE0E'];
const glyph = (tile: TileId) => SHAPES[shapeOf(tile)]!;
const tone = (tile: TileId) => COLORS[colorOf(tile)]!;

export function table(view: ColorShapeState, moves: readonly ColorShapeMove[], seat: number | null): TableSpec {
  // Punkte: alle liegenden Plättchen und alle Startplätze erlaubter Züge.
  const index = new Map<string, number>();
  const cells: { x: number; y: number }[] = [];
  const point = (x: number, y: number): number => {
    const key = `${x},${y}`;
    let i = index.get(key);
    if (i === undefined) {
      i = cells.length;
      index.set(key, i);
      cells.push({ x, y });
    }
    return i;
  };
  const objects: TableObject[] = [];
  const last = new Set(view.lastPlaced.map((p) => `${p.x},${p.y}`));
  for (const b of view.board) objects.push({ kind: 'tile', id: `stein-${b.x}-${b.y}`, spot: { zone: 'raster', at: point(b.x, b.y) }, label: glyph(b.tile), background: '#1d1510', color: tone(b.tile), ...(last.has(`${b.x},${b.y}`) ? { mark: 'last' as const } : {}) });
  const hand = seat === null ? [] : (view.hands[seat] ?? []).flatMap((t) => (t === null ? [] : [t]));
  const routes: Route[] = [];
  const actions: TableAction[] = [];
  const buttons: string[] = [];
  const button = (i: number) => {
    actions.push({ kind: 'choose', path: [{ zone: 'aktionen', at: buttons.length }], move: i });
    buttons.push(describeMove(view, moves[i]!));
  };
  const starts = new Map<number, { from: number; at: number }>();
  if (seat !== null)
    moves.forEach((m, i) => {
      if (m.type === 'place' && m.tiles.length > 0) {
        const first = m.tiles[0]!;
        const from = hand.indexOf(first.tile);
        if (from >= 0) {
          const at = point(first.x, first.y);
          starts.set(i, { from, at });
          return;
        }
      }
      button(i);
    });
  const zones: Zone[] = [];
  // Platzbedarf: alle Punkte bekannt, jetzt Größe und Mitte bestimmen.
  const xs = cells.map((c) => c.x);
  const ys = cells.map((c) => c.y);
  const minX = Math.min(0, ...xs);
  const maxX = Math.max(0, ...xs);
  const minY = Math.min(0, ...ys);
  const maxY = Math.max(0, ...ys);
  const span = Math.max(maxX - minX + 1, maxY - minY + 1);
  const c = Math.min(0.04, 0.5 / span);
  zones.push({ kind: 'points', id: 'raster', points: cells.map((p): [number, number] => [(p.x - (minX + maxX) / 2) * c, (p.y - (minY + maxY) / 2) * c]), lines: [], plate: [Math.max(0.3, (maxX - minX + 2) * c), Math.max(0.3, (maxY - minY + 2) * c)], color: '#2b1b10', cell: c });
  if (seat !== null) {
    zones.push({ kind: 'bench', id: 'bank', owner: seat, count: hand.length });
    hand.forEach((t, i) => objects.push({ kind: 'tile', id: `bank-${t}`, spot: { zone: 'bank', at: i }, label: glyph(t), background: '#1d1510', color: tone(t) }));
  }
  for (const [i, st] of starts) routes.push({ path: [{ zone: 'bank', at: st.from }, { zone: 'raster', at: st.at }], move: i, label: describeMove(view, moves[i]!) });
  const { actions: moveActions, choices } = routeActions(routes);
  if (choices) zones.push(choices);
  if (buttons.length) zones.push({ kind: 'buttons', id: 'aktionen', buttons: buttons.map((label) => ({ label })) });
  return { zones, objects, actions: [...moveActions, ...actions], seating: { count: view.seats, me: seat }, hint: 'Plättchen aus dem Bänkchen auf einen Platz legen' };
}
